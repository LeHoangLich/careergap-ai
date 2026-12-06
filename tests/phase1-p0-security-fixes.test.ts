import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { createSessionToken, hashPassword } from "@/lib/auth";
import { getAuthenticatedUser, requireSuperAdmin } from "@/lib/auth-cookie";
import { prisma } from "@/lib/db";
import { AUTH_COOKIE } from "@/lib/i18n";
import { extractClientIp, hashIp } from "@/lib/rate-limit";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { PATCH as joinRequestPatch } from "@/app/api/recruiter/join-requests/[id]/route";
import { PATCH as verificationPatch } from "@/app/api/admin/verifications/[id]/route";

const TEST_DOMAIN = "@phase1-p0-fixes.careergapai.local";
const createdUserIds: string[] = [];
const createdCompanyIds: string[] = [];
const createdRateKeys: string[] = [];

function cookieHeader(token: string) {
  return { cookie: `${AUTH_COOKIE}=${encodeURIComponent(token)}` };
}

function makeTaxCode(): string {
  const digits = String(Math.floor(1000000000 + Math.random() * 8999999999));
  return digits.slice(0, 10);
}

afterAll(async () => {
  try {
    if (createdCompanyIds.length > 0) {
      await prisma.company.deleteMany({
        where: { id: { in: createdCompanyIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    if (createdRateKeys.length > 0) {
      await prisma.apiRateLimit.deleteMany({
        where: { key: { in: createdRateKeys } },
      });
    }
  } finally {
    await prisma.$disconnect();
  }
});

describe("Phase 1 P0 Security Fixes (SEC-01 -> SEC-04)", () => {
  it("SEC-01: extractClientIp ignores spoofed headers on Render and picks rightmost x-forwarded-for", () => {
    const prevVercel = process.env.VERCEL;
    const prevRender = process.env.RENDER;
    const prevCf = process.env.TRUST_CLOUDFLARE_HEADERS;

    try {
      delete process.env.VERCEL;
      delete process.env.TRUST_CLOUDFLARE_HEADERS;
      process.env.RENDER = "true";

      const req = new Request("http://localhost:3000/api/auth/login", {
        headers: {
          "x-vercel-forwarded-for": "1.2.3.4",
          "cf-connecting-ip": "5.6.7.8",
          "x-forwarded-for": "9.9.9.9, 198.51.100.42",
        },
      });
      expect(extractClientIp(req)).toBe("198.51.100.42");

      process.env.VERCEL = "1";
      delete process.env.RENDER;
      expect(extractClientIp(req)).toBe("1.2.3.4");
    } finally {
      if (prevVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevVercel;
      if (prevRender === undefined) delete process.env.RENDER;
      else process.env.RENDER = prevRender;
      if (prevCf === undefined) delete process.env.TRUST_CLOUDFLARE_HEADERS;
      else process.env.TRUST_CLOUDFLARE_HEADERS = prevCf;
    }
  });

  it("SEC-01: POST /api/auth/login enforces per-email rate limit even when rotating IPs", async () => {
    const prevEmailLimit = process.env.RATE_LIMIT_AUTH_EMAIL_DAILY;
    process.env.RATE_LIMIT_AUTH_EMAIL_DAILY = "2";
    const email = `lockout-${Date.now()}${TEST_DOMAIN}`;
    createdRateKeys.push(`auth:email:${hashIp(email)}`);

    try {
      for (let i = 0; i < 2; i += 1) {
        const ip = `203.0.113.${10 + i}`;
        createdRateKeys.push(`auth:ip:${hashIp(ip)}`);
        const res = await loginPost(
          new Request("http://localhost:3000/api/auth/login", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-forwarded-for": ip,
            },
            body: JSON.stringify({ email, password: "WrongPassword123!" }),
          }),
        );
        expect(res.status).toBe(401);
      }

      const thirdIp = "203.0.113.99";
      createdRateKeys.push(`auth:ip:${hashIp(thirdIp)}`);
      const blocked = await loginPost(
        new Request("http://localhost:3000/api/auth/login", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-forwarded-for": thirdIp,
          },
          body: JSON.stringify({ email, password: "WrongPassword123!" }),
        }),
      );
      expect(blocked.status).toBe(429);
    } finally {
      if (prevEmailLimit === undefined) delete process.env.RATE_LIMIT_AUTH_EMAIL_DAILY;
      else process.env.RATE_LIMIT_AUTH_EMAIL_DAILY = prevEmailLimit;
    }
  });

  it("SEC-02: defaults null adminTier to moderator (fail-closed) and blocks requireSuperAdmin", async () => {
    const email = `null-tier-admin-${Date.now()}${TEST_DOMAIN}`;
    const adminUser = await prisma.user.create({
      data: {
        email,
        name: "Null Tier Admin",
        role: "admin",
        adminTier: null,
        accountStatus: "active",
        passwordHash: hashPassword("AdminPass123!"),
        skills: JSON.stringify([]),
      },
    });
    createdUserIds.push(adminUser.id);

    const sec02Ip = "203.0.113.150";
    createdRateKeys.push(`auth:ip:${hashIp(sec02Ip)}`, `auth:email:${hashIp(email)}`);

    const loginRes = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": sec02Ip,
        },
        body: JSON.stringify({ email, password: "AdminPass123!" }),
      }),
    );
    expect(loginRes.status).toBe(200);
    const loginBody = (await loginRes.json()) as {
      user: { role: string; adminTier: string | null };
    };
    expect(loginBody.user.role).toBe("admin");
    expect(loginBody.user.adminTier).toBe("moderator");

    const token = createSessionToken({ userId: adminUser.id, email });
    const req = new Request("http://localhost:3000/api/admin/users", {
      headers: cookieHeader(token),
    });
    const authed = await getAuthenticatedUser(req);
    expect(authed?.adminTier).toBe("moderator");

    const superAuth = await requireSuperAdmin(req);
    expect("response" in superAuth).toBe(true);
    if ("response" in superAuth) {
      expect(superAuth.response.status).toBe(403);
    }
  });

  it("SEC-03: blocks re-reviewing join requests and prevents approving suspended requesters or unsuspending owners", async () => {
    const owner = await prisma.user.create({
      data: {
        email: `owner-${Date.now()}${TEST_DOMAIN}`,
        name: "Company Owner",
        role: "recruiter",
        accountStatus: "active",
        passwordHash: hashPassword("Password123!"),
        skills: JSON.stringify([]),
      },
    });
    createdUserIds.push(owner.id);

    const company = await prisma.company.create({
      data: {
        slug: `p0-sec-co-${Date.now()}`,
        name: "P0 Security Co",
        logoText: "P0",
        city: "Ho Chi Minh",
        industry: "Software",
        companySize: "10-50",
        description: "Test company",
        taxCode: makeTaxCode(),
        ownerId: owner.id,
        verificationStatus: "verified",
      },
    });
    createdCompanyIds.push(company.id);

    await prisma.user.update({
      where: { id: owner.id },
      data: { companyId: company.id },
    });

    const suspendedRequester = await prisma.user.create({
      data: {
        email: `susp-req-${Date.now()}${TEST_DOMAIN}`,
        name: "Suspended Requester",
        role: "recruiter",
        accountStatus: "suspended",
        suspendedReason: "Spam",
        passwordHash: hashPassword("Password123!"),
        skills: JSON.stringify([]),
      },
    });
    createdUserIds.push(suspendedRequester.id);

    const joinReq = await prisma.companyJoinRequest.create({
      data: {
        companyId: company.id,
        requesterId: suspendedRequester.id,
        status: "pending",
      },
    });

    const ownerToken = createSessionToken({ userId: owner.id, email: owner.email });

    // Approving suspended requester must fail with 409 and keep accountStatus suspended
    const approveSuspendedRes = await joinRequestPatch(
      new Request(`http://localhost:3000/api/recruiter/join-requests/${joinReq.id}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          ...cookieHeader(ownerToken),
        },
        body: JSON.stringify({ decision: "approve" }),
      }),
      { params: Promise.resolve({ id: joinReq.id }) },
    );
    expect(approveSuspendedRes.status).toBe(409);

    const afterSuspendedCheck = await prisma.user.findUnique({
      where: { id: suspendedRequester.id },
      select: { accountStatus: true, companyId: true },
    });
    expect(afterSuspendedCheck?.accountStatus).toBe("suspended");
    expect(afterSuspendedCheck?.companyId).toBeNull();

    // Rejecting the pending join request works once, then second review returns 409
    const rejectRes = await joinRequestPatch(
      new Request(`http://localhost:3000/api/recruiter/join-requests/${joinReq.id}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          ...cookieHeader(ownerToken),
        },
        body: JSON.stringify({ decision: "reject" }),
      }),
      { params: Promise.resolve({ id: joinReq.id }) },
    );
    expect(rejectRes.status).toBe(200);

    const replayRes = await joinRequestPatch(
      new Request(`http://localhost:3000/api/recruiter/join-requests/${joinReq.id}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          ...cookieHeader(ownerToken),
        },
        body: JSON.stringify({ decision: "approve" }),
      }),
      { params: Promise.resolve({ id: joinReq.id }) },
    );
    expect(replayRes.status).toBe(409);

    // Company verification approval must NOT unsuspend a suspended owner
    const admin = await prisma.user.create({
      data: {
        email: `admin-ver-${Date.now()}${TEST_DOMAIN}`,
        name: "Verifier Admin",
        role: "admin",
        adminTier: "super_admin",
        accountStatus: "active",
        passwordHash: hashPassword("AdminPass123!"),
        skills: JSON.stringify([]),
      },
    });
    createdUserIds.push(admin.id);

    const suspendedOwner = await prisma.user.create({
      data: {
        email: `susp-owner-${Date.now()}${TEST_DOMAIN}`,
        name: "Suspended Owner",
        role: "recruiter",
        accountStatus: "suspended",
        suspendedReason: "Fraud",
        passwordHash: hashPassword("Password123!"),
        skills: JSON.stringify([]),
      },
    });
    createdUserIds.push(suspendedOwner.id);

    const pendingCompany = await prisma.company.create({
      data: {
        slug: `p0-ver-co-${Date.now()}`,
        name: "P0 Verification Co",
        logoText: "PV",
        city: "Ha Noi",
        industry: "Software",
        companySize: "10-50",
        description: "Test verification company",
        taxCode: makeTaxCode(),
        ownerId: suspendedOwner.id,
        verificationStatus: "pending_review",
      },
    });
    createdCompanyIds.push(pendingCompany.id);

    const verification = await prisma.companyVerificationRequest.create({
      data: {
        companyId: pendingCompany.id,
        submittedById: suspendedOwner.id,
        documentName: "license.pdf",
        documentMime: "application/pdf",
        documentData: Buffer.from("%PDF-1.4\n"),
        status: "pending_review",
      },
    });

    const adminToken = createSessionToken({ userId: admin.id, email: admin.email });
    const verifyRes = await verificationPatch(
      new Request(`http://localhost:3000/api/admin/verifications/${verification.id}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          ...cookieHeader(adminToken),
        },
        body: JSON.stringify({ decision: "approve" }),
      }),
      { params: Promise.resolve({ id: verification.id }) },
    );
    expect(verifyRes.status).toBe(200);

    const ownerAfterVerify = await prisma.user.findUnique({
      where: { id: suspendedOwner.id },
      select: { accountStatus: true },
    });
    expect(ownerAfterVerify?.accountStatus).toBe("suspended");
  });

  it("SEC-04: seed.ts does not overwrite admin passwords on update and .env.example defaults ENABLE_DEMO_AUTH=false", () => {
    const seedSrc = readFileSync(path.join(process.cwd(), "prisma", "seed.ts"), "utf8");
    const adminUpsertMatch = seedSrc.match(
      /email:\s*"admin@careergapai\.vn"[\s\S]*?update:\s*\{([\s\S]*?)\},\s*create:/,
    );
    const modUpsertMatch = seedSrc.match(
      /email:\s*"moderator@careergapai\.vn"[\s\S]*?update:\s*\{([\s\S]*?)\},\s*create:/,
    );

    expect(adminUpsertMatch).not.toBeNull();
    expect(modUpsertMatch).not.toBeNull();
    expect(adminUpsertMatch?.[1]).not.toContain("passwordHash");
    expect(modUpsertMatch?.[1]).not.toContain("passwordHash");

    const envExample = readFileSync(path.join(process.cwd(), ".env.example"), "utf8");
    expect(envExample).toMatch(/ENABLE_DEMO_AUTH="false"/);
  });
});
