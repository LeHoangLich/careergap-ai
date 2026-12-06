import { afterAll, describe, expect, it } from "vitest";
import { createSessionToken, hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AUTH_COOKIE } from "@/lib/i18n";
import { hashIp } from "@/lib/rate-limit";
import { POST as applyPost } from "@/app/api/applications/route";
import { POST as resendVerificationPost } from "@/app/api/auth/resend-verification/route";
import { POST as recruiterJobsPost } from "@/app/api/recruiter/jobs/route";
import { POST as onboardingDocumentPost } from "@/app/api/recruiter/onboarding/document/route";
import GlobalAppError from "@/app/error";

const TEST_DOMAIN = "@phase2-stability.careergapai.local";
const createdUserIds: string[] = [];
const createdCompanyIds: string[] = [];
const createdRateKeys: string[] = [];

function cookieHeader(token: string) {
  return { cookie: `${AUTH_COOKIE}=${encodeURIComponent(token)}` };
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

describe("Phase 2 Stability, Moderation & Rate Limits", () => {
  it("SEC-05: POST /api/recruiter/jobs scans requirements and benefits for scam keywords", async () => {
    const recruiter = await prisma.user.create({
      data: {
        email: `mod-rec-${Date.now()}${TEST_DOMAIN}`,
        name: "Moderation Recruiter",
        role: "recruiter",
        accountStatus: "active",
        passwordHash: hashPassword("Password123!"),
        skills: JSON.stringify([]),
      },
    });
    createdUserIds.push(recruiter.id);
    createdRateKeys.push(`recruiter-job:user:${recruiter.id}`);

    const company = await prisma.company.create({
      data: {
        slug: `p2-mod-co-${Date.now()}`,
        name: "Phase 2 Mod Co",
        logoText: "P2",
        city: "Ho Chi Minh",
        industry: "Software",
        companySize: "10-50",
        description: "Test company",
        ownerId: recruiter.id,
        verificationStatus: "verified",
      },
    });
    createdCompanyIds.push(company.id);

    await prisma.user.update({
      where: { id: recruiter.id },
      data: { companyId: company.id },
    });

    const token = createSessionToken({ userId: recruiter.id, email: recruiter.email });
    const ip = "203.0.113.161";
    createdRateKeys.push(`recruiter-job:ip:${hashIp(ip)}`);

    const res = await recruiterJobsPost(
      new Request("http://localhost:3000/api/recruiter/jobs", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": ip,
          ...cookieHeader(token),
        },
        body: JSON.stringify({
          title: "Backend Node.js Engineer",
          city: "Ho Chi Minh",
          workMode: "Hybrid",
          salaryMin: 1500,
          salaryMax: 2500,
          currency: "USD",
          level: "Mid-Senior",
          skills: ["Node.js", "TypeScript"],
          summary: "Build clean backend services for our fintech platform.",
          description: "Standard engineering role building APIs and microservices.",
          requirements: ["3+ years TypeScript", "Deposit required before onboarding"],
          benefits: ["Competitive salary"],
        }),
      }),
    );

    expect(res.status).toBe(201);
    const body = (await res.json()) as {
      job: { moderationStatus: string; flaggedKeywords: string[] };
    };
    expect(body.job.moderationStatus).toBe("pending_moderation");
    expect(body.job.flaggedKeywords).toContain("deposit required");
  });

  it("SEC-05: enforces rate limits on POST /api/auth/resend-verification and POST /api/recruiter/onboarding/document", async () => {
    const prevResendLimit = process.env.RATE_LIMIT_RESEND_VERIFY_DAILY;
    const prevDocLimit = process.env.RATE_LIMIT_DOC_UPLOAD_DAILY;
    process.env.RATE_LIMIT_RESEND_VERIFY_DAILY = "1";
    process.env.RATE_LIMIT_DOC_UPLOAD_DAILY = "1";

    const regRecruiter = await prisma.user.create({
      data: {
        email: `resend-rl-${Date.now()}${TEST_DOMAIN}`,
        name: "Resend RL",
        role: "recruiter",
        accountStatus: "registered",
        passwordHash: hashPassword("Password123!"),
        skills: JSON.stringify([]),
      },
    });
    createdUserIds.push(regRecruiter.id);
    createdRateKeys.push(`resend-verify:user:${regRecruiter.id}`);

    const regToken = createSessionToken({
      userId: regRecruiter.id,
      email: regRecruiter.email,
    });
    const ip1 = "203.0.113.162";
    createdRateKeys.push(`resend-verify:ip:${hashIp(ip1)}`);

    try {
      const r1 = await resendVerificationPost(
        new Request("http://localhost:3000/api/auth/resend-verification", {
          method: "POST",
          headers: { "x-forwarded-for": ip1, ...cookieHeader(regToken) },
        }),
      );
      expect(r1.status).toBe(200);

      const r2 = await resendVerificationPost(
        new Request("http://localhost:3000/api/auth/resend-verification", {
          method: "POST",
          headers: { "x-forwarded-for": ip1, ...cookieHeader(regToken) },
        }),
      );
      expect(r2.status).toBe(429);
      expect(r2.headers.get("Retry-After")).toBeTruthy();

      // Document upload rate limit
      const docRecruiter = await prisma.user.create({
        data: {
          email: `doc-rl-${Date.now()}${TEST_DOMAIN}`,
          name: "Doc RL",
          role: "recruiter",
          accountStatus: "email_verified",
          passwordHash: hashPassword("Password123!"),
          skills: JSON.stringify([]),
        },
      });
      createdUserIds.push(docRecruiter.id);
      createdRateKeys.push(`doc-upload:user:${docRecruiter.id}`);

      const unverifiedCo = await prisma.company.create({
        data: {
          slug: `p2-doc-co-${Date.now()}`,
          name: "Doc RL Co",
          logoText: "DR",
          city: "Da Nang",
          industry: "Software",
          companySize: "10-50",
          description: "Doc upload test",
          ownerId: docRecruiter.id,
          verificationStatus: "unverified",
        },
      });
      createdCompanyIds.push(unverifiedCo.id);

      await prisma.user.update({
        where: { id: docRecruiter.id },
        data: { companyId: unverifiedCo.id },
      });

      const docToken = createSessionToken({
        userId: docRecruiter.id,
        email: docRecruiter.email,
      });
      const ip2 = "203.0.113.163";
      createdRateKeys.push(`doc-upload:ip:${hashIp(ip2)}`);

      const makePdfForm = () => {
        const fd = new FormData();
        fd.append(
          "file",
          new File([Buffer.from("%PDF-1.4\n%test\n")], "license.pdf", {
            type: "application/pdf",
          }),
        );
        return fd;
      };

      const d1 = await onboardingDocumentPost(
        new Request("http://localhost:3000/api/recruiter/onboarding/document", {
          method: "POST",
          headers: { "x-forwarded-for": ip2, ...cookieHeader(docToken) },
          body: makePdfForm(),
        }),
      );
      expect(d1.status).toBe(201);

      // Reset company status to rejected so second attempt reaches rate limiter
      await prisma.company.update({
        where: { id: unverifiedCo.id },
        data: { verificationStatus: "rejected" },
      });

      const d2 = await onboardingDocumentPost(
        new Request("http://localhost:3000/api/recruiter/onboarding/document", {
          method: "POST",
          headers: { "x-forwarded-for": ip2, ...cookieHeader(docToken) },
          body: makePdfForm(),
        }),
      );
      expect(d2.status).toBe(429);
      expect(d2.headers.get("Retry-After")).toBeTruthy();
    } finally {
      if (prevResendLimit === undefined) {
        delete process.env.RATE_LIMIT_RESEND_VERIFY_DAILY;
      } else {
        process.env.RATE_LIMIT_RESEND_VERIFY_DAILY = prevResendLimit;
      }
      if (prevDocLimit === undefined) {
        delete process.env.RATE_LIMIT_DOC_UPLOAD_DAILY;
      } else {
        process.env.RATE_LIMIT_DOC_UPLOAD_DAILY = prevDocLimit;
      }
    }
  });

  it("clears stale screeningJson and interviewQuestionsJson when candidate re-applies with changed cvText", async () => {
    const candidate = await prisma.user.create({
      data: {
        email: `reapply-${Date.now()}${TEST_DOMAIN}`,
        name: "Reapply Candidate",
        role: "candidate",
        accountStatus: "active",
        passwordHash: hashPassword("Password123!"),
        skills: JSON.stringify([]),
      },
    });
    createdUserIds.push(candidate.id);

    const company = await prisma.company.create({
      data: {
        slug: `p2-apply-co-${Date.now()}`,
        name: "Apply Co",
        logoText: "AC",
        city: "Ha Noi",
        industry: "Software",
        companySize: "10-50",
        description: "Test",
        verificationStatus: "verified",
      },
    });
    createdCompanyIds.push(company.id);

    const job = await prisma.job.create({
      data: {
        slug: `p2-apply-job-${Date.now()}`,
        title: "Fullstack Engineer",
        companyId: company.id,
        city: "Ha Noi",
        citySlug: "ha-noi",
        salaryMin: 1200,
        salaryMax: 2000,
        level: "Mid-Senior",
        skills: JSON.stringify(["TypeScript"]),
        skillSlugs: JSON.stringify(["typescript"]),
        summary: "Fullstack role",
        description: "Build web apps with TypeScript and React.",
        isActive: true,
        moderationStatus: "approved",
      },
    });

    await prisma.jobApplication.create({
      data: {
        jobId: job.id,
        candidateId: candidate.id,
        candidateName: candidate.name,
        candidateEmail: candidate.email,
        cvText: "Original CV with 2 years React and TypeScript experience.",
        screeningJson: JSON.stringify({ matchScore: 70 }),
        interviewQuestionsJson: JSON.stringify([{ question: "Old question" }]),
      },
    });

    const token = createSessionToken({ userId: candidate.id, email: candidate.email });
    const res = await applyPost(
      new Request("http://localhost:3000/api/applications", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...cookieHeader(token),
        },
        body: JSON.stringify({
          jobId: job.id,
          cvText: "Updated CV with 5 years TypeScript, Node.js, and PostgreSQL experience.",
          coverNote: "Updated CV",
        }),
      }),
    );

    expect(res.status).toBe(200);
    const updatedApp = await prisma.jobApplication.findUnique({
      where: { jobId_candidateId: { jobId: job.id, candidateId: candidate.id } },
      select: { screeningJson: true, interviewQuestionsJson: true },
    });
    expect(updatedApp?.screeningJson).toBeNull();
    expect(updatedApp?.interviewQuestionsJson).toBeNull();
  });

  it("UX-01: exports App Router GlobalAppError boundary component", () => {
    expect(typeof GlobalAppError).toBe("function");
  });
});
