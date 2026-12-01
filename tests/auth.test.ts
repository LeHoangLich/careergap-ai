import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import {
  createSessionToken,
  hashPassword,
  isValidAnonSessionId,
  SESSION_MAX_AGE_SECONDS,
  verifyPassword,
  verifySessionToken,
} from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ANON_SESSION_COOKIE, AUTH_COOKIE } from "@/lib/i18n";
import { POST as registerPost } from "@/app/api/auth/register/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { GET as demoAuthGet } from "@/app/api/auth/demo/route";
import { isDemoAuthEnabled, requireRecruiter } from "@/lib/auth-cookie";

const TEST_EMAIL_DOMAIN = "@auth-test.careergapai.local";
const createdEmails: string[] = [];
const createdCompanyIds: string[] = [];
const createdAnalysisIds: string[] = [];

afterAll(async () => {
  try {
    if (createdAnalysisIds.length > 0) {
      await prisma.careerGapAnalysis.deleteMany({
        where: { id: { in: createdAnalysisIds } },
      });
    }
    await prisma.user.deleteMany({
      where: {
        OR: [
          { email: { in: createdEmails } },
          { email: { endsWith: TEST_EMAIL_DOMAIN } },
        ],
      },
    });
    if (createdCompanyIds.length > 0) {
      await prisma.company.deleteMany({
        where: { id: { in: createdCompanyIds } },
      });
    }
  } finally {
    await prisma.$disconnect();
  }
});

describe("auth crypto and signed session tokens", () => {
  it("hashes and verifies passwords with scrypt and rejects wrong or malformed hashes", () => {
    const hash = hashPassword("StrongPass123!");
    expect(hash).toContain(":");
    expect(hash).not.toContain("StrongPass123!");

    expect(verifyPassword("StrongPass123!", hash)).toBe(true);
    expect(verifyPassword("WrongPass123!", hash)).toBe(false);
    expect(verifyPassword("StrongPass123!", null)).toBe(false);
    expect(verifyPassword("StrongPass123!", "malformed-hash")).toBe(false);
  });

  it("creates and verifies signed session tokens and rejects tampered, unsigned, or expired tokens", () => {
    const now = 1_700_000_000;
    const token = createSessionToken(
      { userId: "user_123", email: "Candidate@Example.com" },
      now,
    );

    expect(verifySessionToken(token, now + 60)).toEqual({
      userId: "user_123",
      email: "candidate@example.com",
    });

    const [encoded, sig] = token.split(".");
    const tamperedSig = `${encoded}.${sig?.slice(0, -1)}${sig?.endsWith("a") ? "b" : "a"}`;
    expect(verifySessionToken(tamperedSig, now + 60)).toBeNull();

    const fakePayload = Buffer.from(
      JSON.stringify({
        userId: "admin_999",
        email: "admin@example.com",
        iat: now,
        exp: now + 3600,
      }),
      "utf8",
    ).toString("base64url");
    expect(verifySessionToken(`${fakePayload}.${sig}`, now + 60)).toBeNull();

    expect(verifySessionToken("demo@careergapai.vn", now + 60)).toBeNull();

    expect(
      verifySessionToken(token, now + SESSION_MAX_AGE_SECONDS + 1),
    ).toBeNull();
  });

  it("validates anonymous session UUID v4 identifiers strictly", () => {
    expect(isValidAnonSessionId(randomUUID())).toBe(true);
    expect(isValidAnonSessionId("not-a-uuid")).toBe(false);
    expect(isValidAnonSessionId("")).toBe(false);
    expect(isValidAnonSessionId(null)).toBe(false);
  });
});

describe("/api/auth/register & /api/auth/login", () => {
  it("registers a new user with HttpOnly signed cookie, rejects duplicates (409) and short passwords (400)", async () => {
    const email = `candidate-${Date.now()}${TEST_EMAIL_DOMAIN}`;
    createdEmails.push(email);

    const badPassRes = await registerPost(
      new Request("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Test User",
          email,
          password: "short",
        }),
      }),
    );
    expect(badPassRes.status).toBe(400);

    const okRes = await registerPost(
      new Request("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Le Hoang Lich",
          email: email.toUpperCase(),
          password: "SecurePassword123!",
        }),
      }),
    );
    expect(okRes.status).toBe(201);

    const okBody = (await okRes.json()) as {
      user: { id: string; email: string; name: string; passwordHash?: string };
    };
    expect(okBody.user.email).toBe(email);
    expect(okBody.user.name).toBe("Le Hoang Lich");
    expect(okBody.user.passwordHash).toBeUndefined();

    const setCookie = okRes.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain(`${AUTH_COOKIE}=`);
    expect(setCookie.toLowerCase()).toContain("httponly");

    const dupRes = await registerPost(
      new Request("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Duplicate User",
          email,
          password: "SecurePassword123!",
        }),
      }),
    );
    expect(dupRes.status).toBe(409);
  });

  it("logs in with valid credentials, rejects wrong password or unknown email with 401, and authenticates GET /api/auth/demo", async () => {
    const email = `login-${Date.now()}${TEST_EMAIL_DOMAIN}`;
    createdEmails.push(email);

    await registerPost(
      new Request("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Login Tester",
          email,
          password: "MySecretPassword99",
        }),
      }),
    );

    const wrongPassRes = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password: "WrongPassword" }),
      }),
    );
    expect(wrongPassRes.status).toBe(401);

    const unknownRes = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: `missing${TEST_EMAIL_DOMAIN}`,
          password: "MySecretPassword99",
        }),
      }),
    );
    expect(unknownRes.status).toBe(401);

    const okRes = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password: "MySecretPassword99" }),
      }),
    );
    expect(okRes.status).toBe(200);
    const okBody = (await okRes.json()) as {
      user: { email: string; passwordHash?: string };
    };
    expect(okBody.user.email).toBe(email);
    expect(okBody.user.passwordHash).toBeUndefined();

    const cookiePair = (okRes.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    const sessionRes = await demoAuthGet(
      new Request("http://localhost:3000/api/auth/demo", {
        headers: { Cookie: cookiePair },
      }),
    );
    expect(sessionRes.status).toBe(200);
    const sessionBody = (await sessionRes.json()) as {
      user: { email: string } | null;
    };
    expect(sessionBody.user?.email).toBe(email);
  });

  it("registers recruiter with valid companyId, rejects missing/unknown companyId, and merges anon history on register & login", async () => {
    const suffix = `${Date.now()}-${randomUUID().slice(0, 8)}`;
    const company = await prisma.company.create({
      data: {
        slug: `register-test-co-${suffix}`,
        name: "Register Test Co",
        logoText: "RT",
        city: "Ha Noi",
        industry: "Software",
        companySize: "50-100",
        description: "Test company for recruiter registration",
      },
    });
    createdCompanyIds.push(company.id);

    const missingCompanyRes = await registerPost(
      new Request("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Recruiter Missing Co",
          email: `rec-missing-${suffix}${TEST_EMAIL_DOMAIN}`,
          password: "SecurePassword123!",
          role: "recruiter",
        }),
      }),
    );
    expect(missingCompanyRes.status).toBe(400);

    const unknownCompanyRes = await registerPost(
      new Request("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Recruiter Unknown Co",
          email: `rec-unknown-${suffix}${TEST_EMAIL_DOMAIN}`,
          password: "SecurePassword123!",
          role: "recruiter",
          companyId: "non-existent-company-id",
        }),
      }),
    );
    expect(unknownCompanyRes.status).toBe(400);

    const otherUserEmail = `other-owner-${suffix}${TEST_EMAIL_DOMAIN}`;
    createdEmails.push(otherUserEmail);
    const otherUser = await prisma.user.create({
      data: {
        email: otherUserEmail,
        name: "Other Owner",
        role: "candidate",
      },
    });

    const anonSessionForRegister = randomUUID();
    const anonAnalysisForRegister = await prisma.careerGapAnalysis.create({
      data: {
        userId: null,
        sessionId: anonSessionForRegister,
        targetRole: "Frontend Engineer",
        matchScore: 72,
        summary: "Anonymous register merge test",
      },
    });
    const otherUserAnalysis = await prisma.careerGapAnalysis.create({
      data: {
        userId: otherUser.id,
        sessionId: anonSessionForRegister,
        targetRole: "Backend Engineer",
        matchScore: 65,
        summary: "Should remain owned by otherUser",
      },
    });
    createdAnalysisIds.push(anonAnalysisForRegister.id, otherUserAnalysis.id);

    const recruiterEmail = `rec-valid-${suffix}${TEST_EMAIL_DOMAIN}`;
    createdEmails.push(recruiterEmail);
    const registerRes = await registerPost(
      new Request("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `${ANON_SESSION_COOKIE}=${anonSessionForRegister}`,
        },
        body: JSON.stringify({
          name: "Valid Recruiter",
          email: recruiterEmail,
          password: "SecurePassword123!",
          role: "recruiter",
          companyId: company.id,
        }),
      }),
    );
    expect(registerRes.status).toBe(201);
    const registerBody = (await registerRes.json()) as {
      user: { id: string; role: string; companyId: string | null };
    };
    expect(registerBody.user.role).toBe("recruiter");
    expect(registerBody.user.companyId).toBe(company.id);

    const mergedAfterRegister = await prisma.careerGapAnalysis.findUnique({
      where: { id: anonAnalysisForRegister.id },
      select: { userId: true },
    });
    expect(mergedAfterRegister?.userId).toBe(registerBody.user.id);

    const untouchedOther = await prisma.careerGapAnalysis.findUnique({
      where: { id: otherUserAnalysis.id },
      select: { userId: true },
    });
    expect(untouchedOther?.userId).toBe(otherUser.id);

    const anonSessionForLogin = randomUUID();
    const anonAnalysisForLogin = await prisma.careerGapAnalysis.create({
      data: {
        userId: null,
        sessionId: anonSessionForLogin,
        targetRole: "Fullstack Engineer",
        matchScore: 80,
        summary: "Anonymous login merge test",
      },
    });
    createdAnalysisIds.push(anonAnalysisForLogin.id);

    const loginRes = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `${ANON_SESSION_COOKIE}=${anonSessionForLogin}`,
        },
        body: JSON.stringify({
          email: recruiterEmail,
          password: "SecurePassword123!",
        }),
      }),
    );
    expect(loginRes.status).toBe(200);
    const loginBody = (await loginRes.json()) as {
      user: { id: string; role: string; companyId: string | null };
    };
    expect(loginBody.user.role).toBe("recruiter");
    expect(loginBody.user.companyId).toBe(company.id);

    const mergedAfterLogin = await prisma.careerGapAnalysis.findUnique({
      where: { id: anonAnalysisForLogin.id },
      select: { userId: true },
    });
    expect(mergedAfterLogin?.userId).toBe(loginBody.user.id);
  });
});

describe("requireRecruiter and isDemoAuthEnabled", () => {
  it("enforces authentication (401), recruiter role (403), and company ownership (403/ok)", async () => {
    const unauthenticatedRequest = new Request("http://localhost:3000/api/recruiter/jobs");
    const unauthResult = await requireRecruiter(unauthenticatedRequest);
    expect("response" in unauthResult).toBe(true);
    if ("response" in unauthResult) {
      expect(unauthResult.response.status).toBe(401);
    }

    const suffix = `${Date.now()}-${randomUUID().slice(0, 8)}`;
    const candidateEmail = `candidate-guard-${suffix}${TEST_EMAIL_DOMAIN}`;
    const recruiterEmail = `recruiter-guard-${suffix}${TEST_EMAIL_DOMAIN}`;
    createdEmails.push(candidateEmail, recruiterEmail);

    const company = await prisma.company.create({
      data: {
        slug: `auth-test-company-${suffix}`,
        name: "Auth Test Company",
        logoText: "AT",
        city: "Ho Chi Minh",
        industry: "Software",
        companySize: "50-100",
        description: "Test company for recruiter auth guard",
      },
    });
    createdCompanyIds.push(company.id);

    const candidate = await prisma.user.create({
      data: {
        email: candidateEmail,
        name: "Candidate Guard",
        role: "candidate",
      },
    });
    const recruiter = await prisma.user.create({
      data: {
        email: recruiterEmail,
        name: "Recruiter Guard",
        role: "recruiter",
        companyId: company.id,
      },
    });

    const candidateToken = createSessionToken({
      userId: candidate.id,
      email: candidate.email,
    });
    const candidateRequest = new Request("http://localhost:3000/api/recruiter/jobs", {
      headers: { Cookie: `${AUTH_COOKIE}=${candidateToken}` },
    });
    const candidateResult = await requireRecruiter(candidateRequest);
    expect("response" in candidateResult).toBe(true);
    if ("response" in candidateResult) {
      expect(candidateResult.response.status).toBe(403);
    }

    const recruiterToken = createSessionToken({
      userId: recruiter.id,
      email: recruiter.email,
    });
    const recruiterRequest = new Request("http://localhost:3000/api/recruiter/jobs", {
      headers: { Cookie: `${AUTH_COOKIE}=${recruiterToken}` },
    });

    const wrongCompanyResult = await requireRecruiter(
      recruiterRequest,
      "other_company_id",
    );
    expect("response" in wrongCompanyResult).toBe(true);
    if ("response" in wrongCompanyResult) {
      expect(wrongCompanyResult.response.status).toBe(403);
    }

    const okResult = await requireRecruiter(recruiterRequest, company.id);
    expect("user" in okResult).toBe(true);
    if ("user" in okResult) {
      expect(okResult.user.role).toBe("recruiter");
      expect(okResult.user.companyId).toBe(company.id);
    }
  });

  it("checks ENABLE_DEMO_AUTH flag correctly", () => {
    const previous = process.env.ENABLE_DEMO_AUTH;
    try {
      delete process.env.ENABLE_DEMO_AUTH;
      expect(isDemoAuthEnabled()).toBe(true);

      process.env.ENABLE_DEMO_AUTH = "true";
      expect(isDemoAuthEnabled()).toBe(true);

      process.env.ENABLE_DEMO_AUTH = "false";
      expect(isDemoAuthEnabled()).toBe(false);
    } finally {
      if (previous === undefined) {
        delete process.env.ENABLE_DEMO_AUTH;
      } else {
        process.env.ENABLE_DEMO_AUTH = previous;
      }
    }
  });
});
