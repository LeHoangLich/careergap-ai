import { afterAll, describe, expect, it } from "vitest";
import { createSessionToken, hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AUTH_COOKIE } from "@/lib/i18n";
import {
  generateInterviewQuestions,
  MAX_SCREENING_BATCH_SIZE,
  screenCandidateForJob,
} from "@/lib/recruiter-screener";
import { POST as screenBatchPost } from "@/app/api/recruiter/jobs/[id]/screen/route";
import { POST as interviewQuestionsPost } from "@/app/api/recruiter/applications/[id]/interview-questions/route";
import { withAiEnv } from "./helpers/env";

const TEST_DOMAIN = "@recruiter-ai-test.careergapai.local";
const createdUserIds: string[] = [];
const createdCompanyIds: string[] = [];
const createdJobIds: string[] = [];

function cookieHeader(token: string) {
  return { cookie: `${AUTH_COOKIE}=${encodeURIComponent(token)}` };
}

afterAll(async () => {
  try {
    if (createdJobIds.length > 0) {
      await prisma.job.deleteMany({ where: { id: { in: createdJobIds } } });
    }
    if (createdCompanyIds.length > 0) {
      await prisma.company.deleteMany({
        where: { id: { in: createdCompanyIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await prisma.apiRateLimit.deleteMany({
      where: {
        OR: [
          { key: { startsWith: "recruiter-screen:" } },
          { key: { startsWith: "interview-q:" } },
        ],
      },
    });
  } finally {
    await prisma.$disconnect();
  }
});

describe("Recruiter AI Screener & Interview Questions", () => {
  it("screens candidate CV deterministically and generates bilingual interview questions", async () =>
    withAiEnv({}, async () => {
      const screenRes = await screenCandidateForJob({
      cvText:
        "Senior Backend Engineer with 5 years experience in TypeScript, Node.js, PostgreSQL, and Docker.",
      targetRole: "Senior Backend Engineer",
      jobLevel: "Senior",
      requiredSkills: ["TypeScript", "Node.js", "PostgreSQL", "Kubernetes"],
      locale: "en",
    });

    expect(screenRes.matchScore).toBeGreaterThanOrEqual(50);
    expect(["strong_fit", "potential", "weak_fit"]).toContain(
      screenRes.recommendation,
    );
    expect(screenRes.matchedSkills.length).toBeGreaterThan(0);
    expect(screenRes.summary.toLowerCase()).not.toContain("roadmap");

    const screenViRes = await screenCandidateForJob({
      cvText:
        "Kỹ sư Backend với 3 năm kinh nghiệm TypeScript và PostgreSQL.",
      targetRole: "Backend Engineer",
      jobLevel: "Middle",
      requiredSkills: ["TypeScript", "PostgreSQL", "Kubernetes"],
      locale: "vi",
    });
    expect(screenViRes.summary.toLowerCase()).not.toContain("roadmap");
    expect(screenViRes.summary.toLowerCase()).not.toContain("lộ trình");

    const qVi = await generateInterviewQuestions({
      targetRole: "Senior Backend Engineer",
      jobLevel: "Senior",
      weakSkills: ["Docker"],
      missingSkills: ["Kubernetes"],
      matchedSkills: ["TypeScript"],
      locale: "vi",
    });
    expect(qVi.questions.length).toBeGreaterThanOrEqual(3);
    expect(qVi.questions.length).toBeLessThanOrEqual(5);
    expect(qVi.questions[0]?.question.length).toBeGreaterThan(10);
    }));

  it("screens batch CV uploads, enforces batch limit (<= 5), RBAC (401/403), and rate limit (429)", async () =>
    withAiEnv({}, async () => {
      const suffix = Date.now();
    const companyA = await prisma.company.create({
      data: {
        name: `AI Screen Co A ${suffix}`,
        slug: `ai-screen-a-${suffix}`,
        city: "Ho Chi Minh",
        logoText: "AA",
        industry: "Software",
        companySize: "50-100",
        description: "Test company A",
        verificationStatus: "verified",
      },
    });
    const companyB = await prisma.company.create({
      data: {
        name: `AI Screen Co B ${suffix}`,
        slug: `ai-screen-b-${suffix}`,
        city: "Ha Noi",
        logoText: "BB",
        industry: "Software",
        companySize: "50-100",
        description: "Test company B",
        verificationStatus: "verified",
      },
    });
    const recA = await prisma.user.create({
      data: {
        email: `rec-a-${suffix}${TEST_DOMAIN}`,
        name: "Rec A",
        passwordHash: hashPassword("Password123!"),
        role: "recruiter",
        companyId: companyA.id,
        accountStatus: "active",
      },
    });
    const recB = await prisma.user.create({
      data: {
        email: `rec-b-${suffix}${TEST_DOMAIN}`,
        name: "Rec B",
        passwordHash: hashPassword("Password123!"),
        role: "recruiter",
        companyId: companyB.id,
        accountStatus: "active",
      },
    });
    const job = await prisma.job.create({
      data: {
        slug: `ai-screen-job-${suffix}`,
        title: "Full-Stack TypeScript Engineer",
        companyId: companyA.id,
        level: "Mid-Senior",
        city: "Ho Chi Minh",
        citySlug: "ho-chi-minh",
        workMode: "Hybrid",
        salaryMin: 1800,
        salaryMax: 3000,
        skills: JSON.stringify(["TypeScript", "React", "PostgreSQL", "Docker"]),
        skillSlugs: JSON.stringify([
          "typescript",
          "react",
          "postgresql",
          "docker",
        ]),
        summary: "Build modern full-stack web apps.",
        description:
          "Build and scale TypeScript, React, PostgreSQL, and Docker applications.",
        isActive: true,
        moderationStatus: "approved",
      },
    });
    createdCompanyIds.push(companyA.id, companyB.id);
    createdUserIds.push(recA.id, recB.id);
    createdJobIds.push(job.id);

    const tokenA = createSessionToken({ userId: recA.id, email: recA.email });
    const tokenB = createSessionToken({ userId: recB.id, email: recB.email });

    // 401 guest
    const guestRes = await screenBatchPost(
      new Request(`http://localhost/api/recruiter/jobs/${job.id}/screen`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ id: job.id }) },
    );
    expect(guestRes.status).toBe(401);

    // 403 cross-company
    const crossRes = await screenBatchPost(
      new Request(`http://localhost/api/recruiter/jobs/${job.id}/screen`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...cookieHeader(tokenB) },
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ id: job.id }) },
    );
    expect(crossRes.status).toBe(403);

    // 400 batch > MAX_SCREENING_BATCH_SIZE
    const tooManyUploads = Array.from(
      { length: MAX_SCREENING_BATCH_SIZE + 1 },
      (_, idx) => ({
        candidateName: `Cand ${idx}`,
        cvText: "TypeScript and React software engineer with 3 years experience.",
      }),
    );
    const tooManyRes = await screenBatchPost(
      new Request(`http://localhost/api/recruiter/jobs/${job.id}/screen`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...cookieHeader(tokenA) },
        body: JSON.stringify({ uploads: tooManyUploads }),
      }),
      { params: Promise.resolve({ id: job.id }) },
    );
    expect(tooManyRes.status).toBe(400);

    // 200 batch upload screens & ranks descending
    const okRes = await screenBatchPost(
      new Request(`http://localhost/api/recruiter/jobs/${job.id}/screen`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...cookieHeader(tokenA) },
        body: JSON.stringify({
          uploads: [
            {
              candidateName: "Weak Candidate",
              cvText: "Manual QA tester with Jira and Excel experience.",
            },
            {
              candidateName: "Strong Candidate",
              cvText:
                "Senior Full-Stack Engineer with 5 years experience in TypeScript, React, PostgreSQL, and Docker.",
            },
          ],
          locale: "en",
        }),
      }),
      { params: Promise.resolve({ id: job.id }) },
    );
    expect(okRes.status).toBe(200);
    const okData = (await okRes.json()) as {
      screened: Array<{ id: string; candidateName: string; matchScore: number }>;
    };
    expect(okData.screened.length).toBe(2);
    expect(okData.screened[0]?.candidateName).toBe("Strong Candidate");
    expect(okData.screened[0]!.matchScore).toBeGreaterThan(
      okData.screened[1]!.matchScore,
    );

    // Interview questions: 403 cross-company, 200 first call (cached: false), 200 second call (cached: true)
    const targetAppId = okData.screened[0]!.id;
    const crossQRes = await interviewQuestionsPost(
      new Request(
        `http://localhost/api/recruiter/applications/${targetAppId}/interview-questions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", ...cookieHeader(tokenB) },
          body: JSON.stringify({}),
        },
      ),
      { params: Promise.resolve({ id: targetAppId }) },
    );
    expect(crossQRes.status).toBe(403);

    const q1Res = await interviewQuestionsPost(
      new Request(
        `http://localhost/api/recruiter/applications/${targetAppId}/interview-questions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", ...cookieHeader(tokenA) },
          body: JSON.stringify({ locale: "vi" }),
        },
      ),
      { params: Promise.resolve({ id: targetAppId }) },
    );
    expect(q1Res.status).toBe(200);
    const q1Data = (await q1Res.json()) as {
      questions: unknown[];
      cached: boolean;
    };
    expect(q1Data.cached).toBe(false);
    expect(q1Data.questions.length).toBeGreaterThanOrEqual(3);

    const q2Res = await interviewQuestionsPost(
      new Request(
        `http://localhost/api/recruiter/applications/${targetAppId}/interview-questions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", ...cookieHeader(tokenA) },
          body: JSON.stringify({ locale: "vi" }),
        },
      ),
      { params: Promise.resolve({ id: targetAppId }) },
    );
    expect(q2Res.status).toBe(200);
    const q2Data = (await q2Res.json()) as {
      cached: boolean;
      locale?: string;
      localeMismatch?: boolean;
    };
    expect(q2Data.cached).toBe(true);
    expect(q2Data.locale).toBe("vi");
    expect(q2Data.localeMismatch).toBe(false);

    // Opposite locale without force reports localeMismatch: true
    const qMismatchRes = await interviewQuestionsPost(
      new Request(
        `http://localhost/api/recruiter/applications/${targetAppId}/interview-questions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", ...cookieHeader(tokenA) },
          body: JSON.stringify({ locale: "en" }),
        },
      ),
      { params: Promise.resolve({ id: targetAppId }) },
    );
    expect(qMismatchRes.status).toBe(200);
    const qMismatchData = (await qMismatchRes.json()) as {
      cached: boolean;
      locale?: string;
      localeMismatch?: boolean;
    };
    expect(qMismatchData.cached).toBe(true);
    expect(qMismatchData.locale).toBe("vi");
    expect(qMismatchData.localeMismatch).toBe(true);

    // Uploading duplicate candidateEmail updates existing row instead of creating duplicate
    const dupUploadRes = await screenBatchPost(
      new Request(`http://localhost/api/recruiter/jobs/${job.id}/screen`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...cookieHeader(tokenA) },
        body: JSON.stringify({
          locale: "vi",
          uploads: [
            {
              candidateName: "Alice Sample Updated",
              candidateEmail: "ALICE.SAMPLE@test.local",
              cvText:
                "Senior Engineer with 5 years experience in TypeScript, Node.js, PostgreSQL, and Docker.",
            },
          ],
        }),
      }),
      { params: Promise.resolve({ id: job.id }) },
    );
    expect(dupUploadRes.status).toBe(200);
    const dupApps = await prisma.jobApplication.findMany({
      where: {
        jobId: job.id,
        candidateEmail: { equals: "alice.sample@test.local", mode: "insensitive" },
      },
      select: { id: true, candidateName: true, screeningJson: true },
    });
    expect(dupApps).toHaveLength(1);
    expect(dupApps[0]?.candidateName).toBe("Alice Sample Updated");
    expect(dupApps[0]?.screeningJson).toContain('"locale":"vi"');

    // 0 unscored applications: returns 200 { screened: [], skipped: true } without consuming rate limit
    const prevLimit = process.env.RATE_LIMIT_RECRUITER_SCREEN_DAILY;
    process.env.RATE_LIMIT_RECRUITER_SCREEN_DAILY = "1";
    try {
      const skippedRes = await screenBatchPost(
        new Request(`http://localhost/api/recruiter/jobs/${job.id}/screen`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...cookieHeader(tokenA) },
          body: JSON.stringify({}),
        }),
        { params: Promise.resolve({ id: job.id }) },
      );
      expect(skippedRes.status).toBe(200);
      const skippedData = (await skippedRes.json()) as {
        screened: unknown[];
        skipped?: boolean;
      };
      expect(skippedData.screened).toEqual([]);
      expect(skippedData.skipped).toBe(true);

      // 429 rate limit check when RATE_LIMIT_RECRUITER_SCREEN_DAILY=1 and targets/uploads exist
      const rateLimitedRes = await screenBatchPost(
        new Request(`http://localhost/api/recruiter/jobs/${job.id}/screen`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...cookieHeader(tokenA) },
          body: JSON.stringify({
            uploads: [
              {
                candidateName: "Extra Candidate",
                cvText:
                  "Software engineer with 3 years experience in TypeScript, React, and PostgreSQL.",
              },
            ],
          }),
        }),
        { params: Promise.resolve({ id: job.id }) },
      );
      expect(rateLimitedRes.status).toBe(429);
    } finally {
      if (prevLimit === undefined) {
        delete process.env.RATE_LIMIT_RECRUITER_SCREEN_DAILY;
      } else {
        process.env.RATE_LIMIT_RECRUITER_SCREEN_DAILY = prevLimit;
      }
    }
    }), 15000);
});
