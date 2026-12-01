import { afterAll, describe, expect, it } from "vitest";
import { createSessionToken, hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AUTH_COOKIE } from "@/lib/i18n";
import { GET as jobApplicationsGet } from "@/app/api/recruiter/jobs/[id]/applications/route";
import { PATCH as applicationStatusPatch } from "@/app/api/recruiter/applications/[id]/route";

const TEST_DOMAIN = "@recruiter-apps-test.careergapai.local";
const createdJobIds: string[] = [];
const createdUserIds: string[] = [];
const createdAnalysisIds: string[] = [];

function cookieHeader(token: string) {
  return { cookie: `${AUTH_COOKIE}=${encodeURIComponent(token)}` };
}

afterAll(async () => {
  try {
    if (createdJobIds.length > 0) {
      await prisma.job.deleteMany({ where: { id: { in: createdJobIds } } });
    }
    if (createdAnalysisIds.length > 0) {
      await prisma.careerGapAnalysis.deleteMany({
        where: { id: { in: createdAnalysisIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
  } finally {
    await prisma.$disconnect();
  }
});

describe("Recruiter Applications API", () => {
  it("lists applications sorted by AI matchScore descending (nulls last), enforces company ownership, and updates status", async () => {
    const companies = await prisma.company.findMany({ take: 2 });
    const [companyA, companyB] = companies;

    const recruiterA = await prisma.user.create({
      data: {
        email: `rec-a-${Date.now()}${TEST_DOMAIN}`,
        name: "Recruiter A",
        passwordHash: hashPassword("Password123!"),
        role: "recruiter",
        companyId: companyA.id,
      },
    });
    const recruiterB = await prisma.user.create({
      data: {
        email: `rec-b-${Date.now()}${TEST_DOMAIN}`,
        name: "Recruiter B",
        passwordHash: hashPassword("Password123!"),
        role: "recruiter",
        companyId: companyB.id,
      },
    });
    const cand1 = await prisma.user.create({
      data: {
        email: `cand1-${Date.now()}${TEST_DOMAIN}`,
        name: "Candidate Low",
        passwordHash: hashPassword("Password123!"),
        role: "candidate",
      },
    });
    const cand2 = await prisma.user.create({
      data: {
        email: `cand2-${Date.now()}${TEST_DOMAIN}`,
        name: "Candidate High",
        passwordHash: hashPassword("Password123!"),
        role: "candidate",
      },
    });
    const cand3 = await prisma.user.create({
      data: {
        email: `cand3-${Date.now()}${TEST_DOMAIN}`,
        name: "Candidate NoScore",
        passwordHash: hashPassword("Password123!"),
        role: "candidate",
      },
    });
    createdUserIds.push(recruiterA.id, recruiterB.id, cand1.id, cand2.id, cand3.id);

    const job = await prisma.job.create({
      data: {
        slug: `rec-app-test-${Date.now()}`,
        title: "Backend Engineer",
        companyId: companyA.id,
        city: "Ho Chi Minh",
        citySlug: "ho-chi-minh",
        salaryMin: 1500,
        salaryMax: 2500,
        level: "Mid-Senior",
        skills: JSON.stringify(["TypeScript", "PostgreSQL"]),
        skillSlugs: JSON.stringify(["typescript", "postgresql"]),
        summary: "Build scalable backend APIs.",
        description: "Build scalable backend APIs with TypeScript and PostgreSQL.",
      },
    });
    createdJobIds.push(job.id);

    const analysisHigh = await prisma.careerGapAnalysis.create({
      data: {
        userId: cand2.id,
        jobId: job.id,
        targetRole: job.title,
        matchScore: 91,
        matchedSkills: JSON.stringify(["TypeScript", "PostgreSQL"]),
        missingSkills: JSON.stringify([]),
        weakSkills: JSON.stringify([]),
        summary: "Strong backend fit.",
      },
    });
    createdAnalysisIds.push(analysisHigh.id);

    const appLow = await prisma.jobApplication.create({
      data: {
        jobId: job.id,
        candidateId: cand1.id,
        candidateName: cand1.name,
        candidateEmail: cand1.email,
        cvText: "Junior developer with JavaScript basics and Git experience.",
        matchScore: 55,
      },
    });
    const appHigh = await prisma.jobApplication.create({
      data: {
        jobId: job.id,
        candidateId: cand2.id,
        analysisId: analysisHigh.id,
        candidateName: cand2.name,
        candidateEmail: cand2.email,
        cvText: "Senior TypeScript and PostgreSQL engineer with 5 years experience.",
        coverNote: "Excited to join!",
        matchScore: 91,
      },
    });
    await prisma.jobApplication.create({
      data: {
        jobId: job.id,
        candidateId: cand3.id,
        candidateName: cand3.name,
        candidateEmail: cand3.email,
        cvText: "Full-stack developer looking for backend growth opportunities.",
      },
    });

    const tokenA = createSessionToken({ userId: recruiterA.id, email: recruiterA.email });
    const tokenB = createSessionToken({ userId: recruiterB.id, email: recruiterB.email });
    const tokenCand = createSessionToken({ userId: cand1.id, email: cand1.email });

    // Unauthenticated & candidate blocked
    const guestRes = await jobApplicationsGet(
      new Request(`http://localhost:3000/api/recruiter/jobs/${job.id}/applications`),
      { params: Promise.resolve({ id: job.id }) },
    );
    expect(guestRes.status).toBe(401);

    const candRes = await jobApplicationsGet(
      new Request(`http://localhost:3000/api/recruiter/jobs/${job.id}/applications`, {
        headers: cookieHeader(tokenCand),
      }),
      { params: Promise.resolve({ id: job.id }) },
    );
    expect(candRes.status).toBe(403);

    // Cross-company recruiter blocked
    const crossGetRes = await jobApplicationsGet(
      new Request(`http://localhost:3000/api/recruiter/jobs/${job.id}/applications`, {
        headers: cookieHeader(tokenB),
      }),
      { params: Promise.resolve({ id: job.id }) },
    );
    expect(crossGetRes.status).toBe(403);

    // Own-company GET returns sorted applications: 91 -> 55 -> null
    const listRes = await jobApplicationsGet(
      new Request(`http://localhost:3000/api/recruiter/jobs/${job.id}/applications`, {
        headers: cookieHeader(tokenA),
      }),
      { params: Promise.resolve({ id: job.id }) },
    );
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      applications: Array<{
        id: string;
        effectiveMatchScore: number | null;
        analysis: { matchedSkills: string[] } | null;
      }>;
    };
    expect(listBody.applications.map((a) => a.effectiveMatchScore)).toEqual([
      91,
      55,
      null,
    ]);
    expect(listBody.applications[0]?.analysis?.matchedSkills).toEqual([
      "TypeScript",
      "PostgreSQL",
    ]);

    // Cross-company PATCH blocked
    const crossPatchRes = await applicationStatusPatch(
      new Request(`http://localhost:3000/api/recruiter/applications/${appLow.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...cookieHeader(tokenB),
        },
        body: JSON.stringify({ status: "shortlisted" }),
      }),
      { params: Promise.resolve({ id: appLow.id }) },
    );
    expect(crossPatchRes.status).toBe(403);

    // Invalid status returns 400
    const badStatusRes = await applicationStatusPatch(
      new Request(`http://localhost:3000/api/recruiter/applications/${appHigh.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...cookieHeader(tokenA),
        },
        body: JSON.stringify({ status: "hired" }),
      }),
      { params: Promise.resolve({ id: appHigh.id }) },
    );
    expect(badStatusRes.status).toBe(400);

    // Valid status update returns 200
    const okPatchRes = await applicationStatusPatch(
      new Request(`http://localhost:3000/api/recruiter/applications/${appHigh.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...cookieHeader(tokenA),
        },
        body: JSON.stringify({ status: "shortlisted" }),
      }),
      { params: Promise.resolve({ id: appHigh.id }) },
    );
    expect(okPatchRes.status).toBe(200);
    const okPatchBody = (await okPatchRes.json()) as {
      application: { id: string; status: string };
    };
    expect(okPatchBody.application.status).toBe("shortlisted");
  });
});
