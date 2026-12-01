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
import { POST as verifyEmailPost } from "@/app/api/auth/verify-email/route";
import { GET as demoAuthGet } from "@/app/api/auth/demo/route";
import { isDemoAuthEnabled, requireAdmin, requireRecruiter } from "@/lib/auth-cookie";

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

  it("preserves role='admin' and adminTier in POST /api/auth/login response", async () => {
    const email = `admin-login-${Date.now()}${TEST_EMAIL_DOMAIN}`;
    createdEmails.push(email);

    await prisma.user.create({
      data: {
        email,
        name: "Admin Login Tester",
        role: "admin",
        adminTier: "moderator",
        accountStatus: "active",
        passwordHash: hashPassword("AdminSecret99!"),
        skills: "[]",
      },
    });

    const loginRes = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password: "AdminSecret99!" }),
      }),
    );
    expect(loginRes.status).toBe(200);
    const loginBody = (await loginRes.json()) as {
      user: { role: string; adminTier: string | null };
    };
    expect(loginBody.user.role).toBe("admin");
    expect(loginBody.user.adminTier).toBe("moderator");
  });

  it("registers recruiter with phone + strong password, rejects weak password or invalid phone, verifies email token, and blocks suspended login", async () => {
    const suffix = `${Date.now()}-${randomUUID().slice(0, 8)}`;

    // Weak password (missing uppercase and digit)
    const weakPassRes = await registerPost(
      new Request("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Weak Pass Recruiter",
          email: `rec-weak-${suffix}${TEST_EMAIL_DOMAIN}`,
          password: "weakpassword",
          role: "recruiter",
          phone: "+84 912 345 678",
        }),
      }),
    );
    expect(weakPassRes.status).toBe(400);

    // Missing phone
    const missingPhoneRes = await registerPost(
      new Request("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Missing Phone Recruiter",
          email: `rec-nophone-${suffix}${TEST_EMAIL_DOMAIN}`,
          password: "SecurePassword123!",
          role: "recruiter",
        }),
      }),
    );
    expect(missingPhoneRes.status).toBe(400);

    // Invalid phone
    const invalidPhoneRes = await registerPost(
      new Request("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Bad Phone Recruiter",
          email: `rec-badphone-${suffix}${TEST_EMAIL_DOMAIN}`,
          password: "SecurePassword123!",
          role: "recruiter",
          phone: "abc",
        }),
      }),
    );
    expect(invalidPhoneRes.status).toBe(400);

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
          phone: "+84 912 345 678",
          companyId: "ignored-client-company-id",
        }),
      }),
    );
    expect(registerRes.status).toBe(201);
    const registerBody = (await registerRes.json()) as {
      user: {
        id: string;
        role: string;
        companyId: string | null;
        accountStatus: string;
        phone: string | null;
      };
      requiresEmailVerification?: boolean;
      devVerificationUrl?: string;
    };
    expect(registerBody.user.role).toBe("recruiter");
    expect(registerBody.user.companyId).toBeNull();
    expect(registerBody.user.accountStatus).toBe("registered");
    expect(registerBody.user.phone).toBe("+84 912 345 678");
    expect(registerBody.requiresEmailVerification).toBe(true);
    expect(registerBody.devVerificationUrl).toContain("/verify-email?token=");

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

    // Invalid verification token -> 400
    const badVerifyRes = await verifyEmailPost(
      new Request("http://localhost:3000/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "invalid-token-123" }),
      }),
    );
    expect(badVerifyRes.status).toBe(400);

    // Valid verification token -> 200 & transitions to email_verified
    const rawToken = new URL(registerBody.devVerificationUrl!).searchParams.get("token")!;
    const okVerifyRes = await verifyEmailPost(
      new Request("http://localhost:3000/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: rawToken }),
      }),
    );
    expect(okVerifyRes.status).toBe(200);
    const okVerifyBody = (await okVerifyRes.json()) as {
      ok: boolean;
      email: string;
      accountStatus: string;
    };
    expect(okVerifyBody.ok).toBe(true);
    expect(okVerifyBody.email).toBe(recruiterEmail);
    expect(okVerifyBody.accountStatus).toBe("email_verified");

    const verifiedUser = await prisma.user.findUnique({
      where: { id: registerBody.user.id },
      select: { accountStatus: true, emailVerifyTokenHash: true },
    });
    expect(verifiedUser?.accountStatus).toBe("email_verified");
    expect(verifiedUser?.emailVerifyTokenHash).toBeNull();

    // Reusing consumed token -> 400
    const reuseVerifyRes = await verifyEmailPost(
      new Request("http://localhost:3000/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: rawToken }),
      }),
    );
    expect(reuseVerifyRes.status).toBe(400);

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
      user: {
        id: string;
        role: string;
        companyId: string | null;
        accountStatus: string;
        phone: string | null;
      };
    };
    expect(loginBody.user.role).toBe("recruiter");
    expect(loginBody.user.companyId).toBeNull();
    expect(loginBody.user.accountStatus).toBe("email_verified");
    expect(loginBody.user.phone).toBe("+84 912 345 678");

    const mergedAfterLogin = await prisma.careerGapAnalysis.findUnique({
      where: { id: anonAnalysisForLogin.id },
      select: { userId: true },
    });
    expect(mergedAfterLogin?.userId).toBe(loginBody.user.id);

    // Suspended user login -> 403
    const suspendedEmail = `suspended-${suffix}${TEST_EMAIL_DOMAIN}`;
    createdEmails.push(suspendedEmail);
    await prisma.user.create({
      data: {
        email: suspendedEmail,
        name: "Suspended User",
        passwordHash: hashPassword("SecurePassword123!"),
        role: "recruiter",
        accountStatus: "suspended",
      },
    });
    const suspendedLoginRes = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: suspendedEmail,
          password: "SecurePassword123!",
        }),
      }),
    );
    expect(suspendedLoginRes.status).toBe(403);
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

  it("rejects suspended and registered recruiters in requireRecruiter with 403", async () => {
    const suffix = `${Date.now()}-${randomUUID().slice(0, 8)}`;
    const company = await prisma.company.create({
      data: {
        slug: `status-test-company-${suffix}`,
        name: "Status Test Company",
        logoText: "ST",
        city: "Ho Chi Minh",
        industry: "Software",
        companySize: "50-100",
        description: "Test company for recruiter status guard",
      },
    });
    createdCompanyIds.push(company.id);

    const suspendedEmail = `rec-suspended-${suffix}${TEST_EMAIL_DOMAIN}`;
    const registeredEmail = `rec-registered-${suffix}${TEST_EMAIL_DOMAIN}`;
    createdEmails.push(suspendedEmail, registeredEmail);

    const suspendedRecruiter = await prisma.user.create({
      data: {
        email: suspendedEmail,
        name: "Suspended Recruiter",
        role: "recruiter",
        accountStatus: "suspended",
        companyId: company.id,
      },
    });
    const registeredRecruiter = await prisma.user.create({
      data: {
        email: registeredEmail,
        name: "Registered Recruiter",
        role: "recruiter",
        accountStatus: "registered",
        companyId: company.id,
      },
    });

    const suspendedToken = createSessionToken({
      userId: suspendedRecruiter.id,
      email: suspendedRecruiter.email,
    });
    const suspendedResult = await requireRecruiter(
      new Request("http://localhost:3000/api/recruiter/jobs", {
        headers: { Cookie: `${AUTH_COOKIE}=${suspendedToken}` },
      }),
    );
    expect("response" in suspendedResult).toBe(true);
    if ("response" in suspendedResult) {
      expect(suspendedResult.response.status).toBe(403);
    }

    const registeredToken = createSessionToken({
      userId: registeredRecruiter.id,
      email: registeredRecruiter.email,
    });
    const registeredResult = await requireRecruiter(
      new Request("http://localhost:3000/api/recruiter/jobs", {
        headers: { Cookie: `${AUTH_COOKIE}=${registeredToken}` },
      }),
    );
    expect("response" in registeredResult).toBe(true);
    if ("response" in registeredResult) {
      expect(registeredResult.response.status).toBe(403);
    }
  });

  it("enforces requireAdmin (401 unauthenticated, 403 candidate/recruiter, ok for admin)", async () => {
    const unauthResult = await requireAdmin(
      new Request("http://localhost:3000/api/admin/companies"),
    );
    expect("response" in unauthResult).toBe(true);
    if ("response" in unauthResult) {
      expect(unauthResult.response.status).toBe(401);
    }

    const suffix = `${Date.now()}-${randomUUID().slice(0, 8)}`;
    const candidateEmail = `admin-cand-${suffix}${TEST_EMAIL_DOMAIN}`;
    const recruiterEmail = `admin-rec-${suffix}${TEST_EMAIL_DOMAIN}`;
    const adminEmail = `admin-user-${suffix}${TEST_EMAIL_DOMAIN}`;
    createdEmails.push(candidateEmail, recruiterEmail, adminEmail);

    const [candidate, recruiter, admin] = await Promise.all([
      prisma.user.create({
        data: { email: candidateEmail, name: "Cand", role: "candidate" },
      }),
      prisma.user.create({
        data: { email: recruiterEmail, name: "Rec", role: "recruiter" },
      }),
      prisma.user.create({
        data: { email: adminEmail, name: "Admin", role: "admin" },
      }),
    ]);

    for (const nonAdmin of [candidate, recruiter]) {
      const token = createSessionToken({
        userId: nonAdmin.id,
        email: nonAdmin.email,
      });
      const res = await requireAdmin(
        new Request("http://localhost:3000/api/admin/companies", {
          headers: { Cookie: `${AUTH_COOKIE}=${token}` },
        }),
      );
      expect("response" in res).toBe(true);
      if ("response" in res) {
        expect(res.response.status).toBe(403);
      }
    }

    const adminToken = createSessionToken({
      userId: admin.id,
      email: admin.email,
    });
    const adminResult = await requireAdmin(
      new Request("http://localhost:3000/api/admin/companies", {
        headers: { Cookie: `${AUTH_COOKIE}=${adminToken}` },
      }),
    );
    expect("user" in adminResult).toBe(true);
    if ("user" in adminResult) {
      expect(adminResult.user.role).toBe("admin");
      expect(adminResult.user.id).toBe(admin.id);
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
