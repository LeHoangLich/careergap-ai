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
import { AUTH_COOKIE } from "@/lib/i18n";
import { POST as registerPost } from "@/app/api/auth/register/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { GET as demoAuthGet } from "@/app/api/auth/demo/route";

const TEST_EMAIL_DOMAIN = "@auth-test.careergapai.local";
const createdEmails: string[] = [];

afterAll(async () => {
  try {
    await prisma.user.deleteMany({
      where: {
        OR: [
          { email: { in: createdEmails } },
          { email: { endsWith: TEST_EMAIL_DOMAIN } },
        ],
      },
    });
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
});
