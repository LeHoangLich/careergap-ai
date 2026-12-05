import { afterAll, describe, expect, it } from "vitest";
import nextConfig from "../next.config";
import { createSessionToken, hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AUTH_COOKIE } from "@/lib/i18n";
import { hashIp } from "@/lib/rate-limit";
import { GET as verificationDocumentGet } from "@/app/api/admin/verifications/[id]/document/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as parsePdfPost } from "@/app/api/cv/parse-pdf/route";
import { POST as feedbackPost } from "@/app/api/feedback/route";
import { GET as jobsGet } from "@/app/api/jobs/route";
import { POST as companyOnboardingPost } from "@/app/api/recruiter/onboarding/company/route";

const TEST_DOMAIN = "@phase4-test.careergapai.local";
const createdUserIds: string[] = [];
const createdCompanyIds: string[] = [];
const createdFeedbackIds: string[] = [];
const createdRateKeys: string[] = [];

function cookieHeader(token: string) {
  return { cookie: `${AUTH_COOKIE}=${encodeURIComponent(token)}` };
}

function makeUniqueIp() {
  return `198.51.100.${Math.floor(Math.random() * 200) + 10}`;
}

afterAll(async () => {
  try {
    if (createdFeedbackIds.length > 0) {
      await prisma.feedback.deleteMany({
        where: { id: { in: createdFeedbackIds } },
      });
    }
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

describe("Phase 4 Security Headers, Rate Limits & Pagination", () => {
  it("configures global HTTP security headers in next.config.ts", async () => {
    expect(typeof nextConfig.headers).toBe("function");
    const rules = await nextConfig.headers!();
    expect(rules.length).toBeGreaterThan(0);
    const headerKeys = rules[0].headers.map((h) => h.key.toLowerCase());
    expect(headerKeys).toEqual(
      expect.arrayContaining([
        "x-content-type-options",
        "x-frame-options",
        "referrer-policy",
        "permissions-policy",
        "strict-transport-security",
      ]),
    );
  });

  it("rejects non-HTTP(S) website URLs on company onboarding", async () => {
    const suffix = Date.now();
    const recruiter = await prisma.user.create({
      data: {
        email: `p4-rec-${suffix}${TEST_DOMAIN}`,
        name: "Recruiter P4",
        passwordHash: hashPassword("Password123!"),
        role: "recruiter",
        accountStatus: "email_verified",
      },
    });
    createdUserIds.push(recruiter.id);
    const token = createSessionToken({
      userId: recruiter.id,
      email: recruiter.email,
    });

    const res = await companyOnboardingPost(
      new Request("http://localhost:3000/api/recruiter/onboarding/company", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...cookieHeader(token),
        },
        body: JSON.stringify({
          name: "Test Co",
          taxCode: "0123456789",
          address: "123 Nguyen Hue, Q1",
          city: "Ho Chi Minh",
          companySize: "10-50",
          website: "javascript:alert(1)",
          representativeName: "Nguyen Van A",
        }),
      }),
    );
    expect(res.status).toBe(400);
  });

  it("enforces password max length and rate limit (429) on /api/auth/login", async () => {
    const testIp = makeUniqueIp();
    createdRateKeys.push(`auth:ip:${hashIp(testIp)}`);

    const longPassRes = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": testIp,
        },
        body: JSON.stringify({
          email: "nobody@careergapai.vn",
          password: "a".repeat(129),
        }),
      }),
    );
    expect(longPassRes.status).toBe(400);

    const prevLimit = process.env.RATE_LIMIT_AUTH_DAILY;
    process.env.RATE_LIMIT_AUTH_DAILY = "1";
    try {
      const firstRes = await loginPost(
        new Request("http://localhost:3000/api/auth/login", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": testIp,
          },
          body: JSON.stringify({
            email: "nobody@careergapai.vn",
            password: "wrong-password",
          }),
        }),
      );
      expect(firstRes.status).toBe(401);

      const secondRes = await loginPost(
        new Request("http://localhost:3000/api/auth/login", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": testIp,
          },
          body: JSON.stringify({
            email: "nobody@careergapai.vn",
            password: "wrong-password",
          }),
        }),
      );
      expect(secondRes.status).toBe(429);
      expect(secondRes.headers.get("retry-after")).toBeTruthy();
    } finally {
      if (prevLimit === undefined) delete process.env.RATE_LIMIT_AUTH_DAILY;
      else process.env.RATE_LIMIT_AUTH_DAILY = prevLimit;
    }
  });

  it("enforces rate limit (429) on /api/cv/parse-pdf and /api/feedback", async () => {
    const pdfIp = makeUniqueIp();
    const fbIp = makeUniqueIp();
    createdRateKeys.push(
      `pdf-parse:ip:${hashIp(pdfIp)}`,
      `feedback:ip:${hashIp(fbIp)}`,
    );

    const prevPdfLimit = process.env.RATE_LIMIT_PDF_ANON_DAILY;
    process.env.RATE_LIMIT_PDF_ANON_DAILY = "1";
    try {
      const r1 = await parsePdfPost(
        new Request("http://localhost:3000/api/cv/parse-pdf", {
          method: "POST",
          headers: { "x-forwarded-for": pdfIp },
        }),
      );
      expect(r1.status).toBe(400);

      const r2 = await parsePdfPost(
        new Request("http://localhost:3000/api/cv/parse-pdf", {
          method: "POST",
          headers: { "x-forwarded-for": pdfIp },
        }),
      );
      expect(r2.status).toBe(429);
    } finally {
      if (prevPdfLimit === undefined) delete process.env.RATE_LIMIT_PDF_ANON_DAILY;
      else process.env.RATE_LIMIT_PDF_ANON_DAILY = prevPdfLimit;
    }

    const longTopicRes = await feedbackPost(
      new Request("http://localhost:3000/api/feedback", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": fbIp,
        },
        body: JSON.stringify({
          topic: "t".repeat(121),
          email: "user@example.com",
          rating: 5,
          detail: "Valid feedback detail",
        }),
      }),
    );
    expect(longTopicRes.status).toBe(400);

    const prevFbLimit = process.env.RATE_LIMIT_FEEDBACK_DAILY;
    process.env.RATE_LIMIT_FEEDBACK_DAILY = "1";
    try {
      const f1 = await feedbackPost(
        new Request("http://localhost:3000/api/feedback", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": fbIp,
          },
          body: JSON.stringify({
            topic: "Bug Report",
            email: "user@example.com",
            rating: 5,
            detail: "Phase 4 rate limit test",
          }),
        }),
      );
      expect(f1.status).toBe(201);
      const f1Data = (await f1.json()) as { feedbackId: string };
      createdFeedbackIds.push(f1Data.feedbackId);

      const f2 = await feedbackPost(
        new Request("http://localhost:3000/api/feedback", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": fbIp,
          },
          body: JSON.stringify({
            topic: "Bug Report",
            email: "user@example.com",
            rating: 5,
            detail: "Phase 4 rate limit test 2",
          }),
        }),
      );
      expect(f2.status).toBe(429);
    } finally {
      if (prevFbLimit === undefined) delete process.env.RATE_LIMIT_FEEDBACK_DAILY;
      else process.env.RATE_LIMIT_FEEDBACK_DAILY = prevFbLimit;
    }
  });

  it("supports optional pagination on GET /api/jobs and adds nosniff/sandbox headers on document route", async () => {
    const jobsRes = await jobsGet(
      new Request("http://localhost:3000/api/jobs?page=1&limit=2"),
    );
    expect(jobsRes.status).toBe(200);
    const jobsData = (await jobsRes.json()) as {
      total: number;
      page: number;
      limit: number;
      jobs: unknown[];
    };
    expect(jobsData.page).toBe(1);
    expect(jobsData.limit).toBe(2);
    expect(jobsData.jobs.length).toBeLessThanOrEqual(2);
    expect(jobsData.total).toBeGreaterThanOrEqual(jobsData.jobs.length);

    const suffix = Date.now();
    const owner = await prisma.user.create({
      data: {
        email: `p4-doc-owner-${suffix}${TEST_DOMAIN}`,
        name: "Doc Owner",
        role: "recruiter",
        accountStatus: "active",
      },
    });
    createdUserIds.push(owner.id);

    const company = await prisma.company.create({
      data: {
        slug: `p4-doc-co-${suffix}`,
        name: "P4 Doc Co",
        logoText: "PD",
        city: "Ho Chi Minh",
        industry: "Software",
        companySize: "10-50",
        description: "Test",
        ownerId: owner.id,
        verificationStatus: "pending_review",
      },
    });
    createdCompanyIds.push(company.id);

    const ver = await prisma.companyVerificationRequest.create({
      data: {
        companyId: company.id,
        submittedById: owner.id,
        documentName: "license.pdf",
        documentMime: "application/pdf",
        documentData: Buffer.from("%PDF-1.4 test"),
      },
    });

    const token = createSessionToken({ userId: owner.id, email: owner.email });
    const docRes = await verificationDocumentGet(
      new Request(
        `http://localhost:3000/api/admin/verifications/${ver.id}/document`,
        { headers: cookieHeader(token) },
      ),
      { params: Promise.resolve({ id: ver.id }) },
    );
    expect(docRes.status).toBe(200);
    expect(docRes.headers.get("x-content-type-options")).toBe("nosniff");
    expect(docRes.headers.get("content-security-policy")).toBe(
      "default-src 'none'; sandbox",
    );
  });
});
