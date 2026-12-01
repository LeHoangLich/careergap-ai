import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createSessionToken } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AUTH_COOKIE } from "@/lib/i18n";
import { POST as applyPost } from "@/app/api/applications/route";
import { GET as mineGet } from "@/app/api/applications/mine/route";

const TEST_EMAIL_DOMAIN = "@applications-test.careergapai.local";
const VALID_CV_TEXT =
  "Senior Frontend Engineer with 5+ years of experience building React, Next.js, and TypeScript web applications.";

const createdCompanyIds: string[] = [];
const createdUserIds: string[] = [];
const createdJobIds: string[] = [];
const createdAnalysisIds: string[] = [];
const createdApplicationIds: string[] = [];

let companyId = "";
let candidateId = "";
let candidateEmail = "";
let otherCandidateId = "";
let otherCandidateEmail = "";
let recruiterId = "";
let recruiterEmail = "";
let activeJobId = "";
let activeJobSlug = "";
let inactiveJobId = "";
let ownAnalysisId = "";
let otherAnalysisId = "";

function authHeadersFor(userId: string, email: string): HeadersInit {
  const token = createSessionToken({ userId, email });
  return {
    "Content-Type": "application/json",
    cookie: `${AUTH_COOKIE}=${encodeURIComponent(token)}`,
  };
}

beforeAll(async () => {
  const suffix = randomUUID().slice(0, 8);

  const company = await prisma.company.create({
    data: {
      slug: `test-co-${suffix}`,
      name: `Test Company ${suffix}`,
      logoText: "TC",
      city: "Ho Chi Minh",
      industry: "Software",
      companySize: "50-100",
      description: "Test company for application tests.",
    },
  });
  companyId = company.id;
  createdCompanyIds.push(company.id);

  candidateEmail = `candidate-${suffix}${TEST_EMAIL_DOMAIN}`;
  const candidate = await prisma.user.create({
    data: {
      email: candidateEmail,
      name: "Candidate One",
      role: "candidate",
    },
  });
  candidateId = candidate.id;
  createdUserIds.push(candidate.id);

  otherCandidateEmail = `other-candidate-${suffix}${TEST_EMAIL_DOMAIN}`;
  const otherCandidate = await prisma.user.create({
    data: {
      email: otherCandidateEmail,
      name: "Candidate Two",
      role: "candidate",
    },
  });
  otherCandidateId = otherCandidate.id;
  createdUserIds.push(otherCandidate.id);

  recruiterEmail = `recruiter-${suffix}${TEST_EMAIL_DOMAIN}`;
  const recruiter = await prisma.user.create({
    data: {
      email: recruiterEmail,
      name: "Recruiter One",
      role: "recruiter",
      companyId: company.id,
    },
  });
  recruiterId = recruiter.id;
  createdUserIds.push(recruiter.id);

  const activeJob = await prisma.job.create({
    data: {
      slug: `frontend-dev-${suffix}`,
      title: "Senior Frontend Engineer",
      companyId: company.id,
      city: "Ho Chi Minh",
      citySlug: "ho-chi-minh",
      salaryMin: 2000,
      salaryMax: 3500,
      level: "Senior",
      summary: "Build modern React and TypeScript applications.",
      description: "Full job description for Senior Frontend Engineer.",
      isActive: true,
    },
  });
  activeJobId = activeJob.id;
  activeJobSlug = activeJob.slug;
  createdJobIds.push(activeJob.id);

  const inactiveJob = await prisma.job.create({
    data: {
      slug: `closed-role-${suffix}`,
      title: "Closed Backend Engineer",
      companyId: company.id,
      city: "Ha Noi",
      citySlug: "ha-noi",
      salaryMin: 1800,
      salaryMax: 3000,
      level: "Mid-Senior",
      summary: "Closed position.",
      description: "This position is no longer active.",
      isActive: false,
    },
  });
  inactiveJobId = inactiveJob.id;
  createdJobIds.push(inactiveJob.id);

  const ownAnalysis = await prisma.careerGapAnalysis.create({
    data: {
      userId: candidate.id,
      jobId: activeJob.id,
      targetRole: "Senior Frontend Engineer",
      cvText: VALID_CV_TEXT,
      matchScore: 84,
      matchedSkills: JSON.stringify(["React", "TypeScript"]),
      missingSkills: JSON.stringify(["GraphQL"]),
      weakSkills: JSON.stringify(["Testing"]),
      summary: "Strong frontend match.",
    },
  });
  ownAnalysisId = ownAnalysis.id;
  createdAnalysisIds.push(ownAnalysis.id);

  const otherAnalysis = await prisma.careerGapAnalysis.create({
    data: {
      userId: otherCandidate.id,
      jobId: activeJob.id,
      targetRole: "Senior Frontend Engineer",
      matchScore: 71,
      summary: "Other candidate analysis.",
    },
  });
  otherAnalysisId = otherAnalysis.id;
  createdAnalysisIds.push(otherAnalysis.id);
});

afterAll(async () => {
  try {
    if (createdApplicationIds.length > 0) {
      await prisma.jobApplication.deleteMany({
        where: { id: { in: createdApplicationIds } },
      });
    }
    if (createdJobIds.length > 0) {
      await prisma.jobApplication.deleteMany({
        where: { jobId: { in: createdJobIds } },
      });
    }
    if (createdAnalysisIds.length > 0) {
      await prisma.careerGapAnalysis.deleteMany({
        where: { id: { in: createdAnalysisIds } },
      });
    }
    if (createdJobIds.length > 0) {
      await prisma.job.deleteMany({
        where: { id: { in: createdJobIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    if (createdCompanyIds.length > 0) {
      await prisma.company.deleteMany({
        where: { id: { in: createdCompanyIds } },
      });
    }
  } finally {
    await prisma.$disconnect();
  }
});

describe("POST /api/applications", () => {
  const validCvText = VALID_CV_TEXT;

  it("returns 401 when unauthenticated", async () => {
    const res = await applyPost(
      new Request("http://localhost:3000/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId: activeJobId,
          cvText: validCvText,
        }),
      }),
    );
    expect(res.status).toBe(401);
  });

  it("returns 403 when authenticated as recruiter", async () => {
    const res = await applyPost(
      new Request("http://localhost:3000/api/applications", {
        method: "POST",
        headers: authHeadersFor(recruiterId, recruiterEmail),
        body: JSON.stringify({
          jobId: activeJobId,
          cvText: validCvText,
        }),
      }),
    );
    expect(res.status).toBe(403);
  });

  it("returns 404 when jobId does not exist and 400 when job.isActive is false", async () => {
    const notFoundRes = await applyPost(
      new Request("http://localhost:3000/api/applications", {
        method: "POST",
        headers: authHeadersFor(candidateId, candidateEmail),
        body: JSON.stringify({
          jobId: "non-existent-job-id",
          cvText: validCvText,
        }),
      }),
    );
    expect(notFoundRes.status).toBe(404);

    const inactiveRes = await applyPost(
      new Request("http://localhost:3000/api/applications", {
        method: "POST",
        headers: authHeadersFor(candidateId, candidateEmail),
        body: JSON.stringify({
          jobId: inactiveJobId,
          cvText: validCvText,
        }),
      }),
    );
    expect(inactiveRes.status).toBe(400);
  });

  it("returns 403 when analysisId belongs to a different user and 404 when analysisId does not exist", async () => {
    const forbiddenRes = await applyPost(
      new Request("http://localhost:3000/api/applications", {
        method: "POST",
        headers: authHeadersFor(candidateId, candidateEmail),
        body: JSON.stringify({
          jobId: activeJobId,
          cvText: validCvText,
          analysisId: otherAnalysisId,
        }),
      }),
    );
    expect(forbiddenRes.status).toBe(403);

    const notFoundRes = await applyPost(
      new Request("http://localhost:3000/api/applications", {
        method: "POST",
        headers: authHeadersFor(candidateId, candidateEmail),
        body: JSON.stringify({
          jobId: activeJobId,
          cvText: validCvText,
          analysisId: "non-existent-analysis-id",
        }),
      }),
    );
    expect(notFoundRes.status).toBe(404);
  });

  it("creates JobApplication (201, updated: false) with matchScore from own analysis and upserts (200, updated: true) preserving status", async () => {
    const createRes = await applyPost(
      new Request("http://localhost:3000/api/applications", {
        method: "POST",
        headers: authHeadersFor(candidateId, candidateEmail),
        body: JSON.stringify({
          jobId: activeJobId,
          cvText: validCvText,
          coverNote: "Excited to join the frontend team.",
          analysisId: ownAnalysisId,
        }),
      }),
    );
    expect(createRes.status).toBe(201);

    const createBody = (await createRes.json()) as {
      updated: boolean;
      application: {
        id: string;
        jobId: string;
        candidateId: string;
        analysisId: string | null;
        cvText: string;
        coverNote: string;
        source: string;
        status: string;
        matchScore: number | null;
      };
    };
    createdApplicationIds.push(createBody.application.id);

    expect(createBody.updated).toBe(false);
    expect(createBody.application.jobId).toBe(activeJobId);
    expect(createBody.application.candidateId).toBe(candidateId);
    expect(createBody.application.analysisId).toBe(ownAnalysisId);
    expect(createBody.application.matchScore).toBe(84);
    expect(createBody.application.source).toBe("candidate_apply");
    expect(createBody.application.status).toBe("pending");

    // Simulate recruiter moving application to "reviewing"
    await prisma.jobApplication.update({
      where: { id: createBody.application.id },
      data: { status: "reviewing" },
    });

    const updatedCv =
      "Updated CV: Senior Frontend Engineer with 6+ years of React, Next.js, TypeScript, and GraphQL experience.";
    const updatedCover = "Updated cover note after portfolio refresh.";

    const upsertRes = await applyPost(
      new Request("http://localhost:3000/api/applications", {
        method: "POST",
        headers: authHeadersFor(candidateId, candidateEmail),
        body: JSON.stringify({
          jobId: activeJobId,
          cvText: updatedCv,
          coverNote: updatedCover,
        }),
      }),
    );
    expect(upsertRes.status).toBe(200);

    const upsertBody = (await upsertRes.json()) as {
      updated: boolean;
      application: {
        id: string;
        cvText: string;
        coverNote: string;
        status: string;
      };
    };
    expect(upsertBody.updated).toBe(true);
    expect(upsertBody.application.id).toBe(createBody.application.id);
    expect(upsertBody.application.cvText).toBe(updatedCv);
    expect(upsertBody.application.coverNote).toBe(updatedCover);
    expect(upsertBody.application.status).toBe("reviewing");

    const rowCount = await prisma.jobApplication.count({
      where: { jobId: activeJobId, candidateId },
    });
    expect(rowCount).toBe(1);
  });

  it("returns 400 when analysis.jobId does not match the target jobId", async () => {
    const mismatchedAnalysis = await prisma.careerGapAnalysis.create({
      data: {
        userId: candidateId,
        jobId: inactiveJobId,
        targetRole: "Closed Backend Engineer",
        cvText: validCvText,
        matchScore: 76,
        summary: "Analysis for a different job.",
      },
    });
    createdAnalysisIds.push(mismatchedAnalysis.id);

    const res = await applyPost(
      new Request("http://localhost:3000/api/applications", {
        method: "POST",
        headers: authHeadersFor(candidateId, candidateEmail),
        body: JSON.stringify({
          jobId: activeJobId,
          cvText: validCvText,
          analysisId: mismatchedAnalysis.id,
        }),
      }),
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error?: string };
    expect(body.error).toBe("Analysis does not match this job.");
  });

  it("detaches analysisId and sets matchScore to null when submitted cvText differs from analysis.cvText", async () => {
    // First link the matching analysis so the existing application has analysisId and matchScore
    const linkedRes = await applyPost(
      new Request("http://localhost:3000/api/applications", {
        method: "POST",
        headers: authHeadersFor(candidateId, candidateEmail),
        body: JSON.stringify({
          jobId: activeJobId,
          cvText: validCvText,
          analysisId: ownAnalysisId,
        }),
      }),
    );
    expect(linkedRes.status).toBe(200);
    const linkedBody = (await linkedRes.json()) as {
      application: { analysisId: string | null; matchScore: number | null };
    };
    expect(linkedBody.application.analysisId).toBe(ownAnalysisId);
    expect(linkedBody.application.matchScore).toBe(84);

    // Now submit a modified CV while still passing the old analysisId
    const modifiedCv =
      "Completely rewritten CV for Backend Systems Engineer with Go, PostgreSQL, and Kubernetes experience.";
    const detachedRes = await applyPost(
      new Request("http://localhost:3000/api/applications", {
        method: "POST",
        headers: authHeadersFor(candidateId, candidateEmail),
        body: JSON.stringify({
          jobId: activeJobId,
          cvText: modifiedCv,
          analysisId: ownAnalysisId,
        }),
      }),
    );
    expect(detachedRes.status).toBe(200);
    const detachedBody = (await detachedRes.json()) as {
      application: {
        analysisId: string | null;
        matchScore: number | null;
        cvText: string;
      };
    };
    expect(detachedBody.application.cvText).toBe(modifiedCv);
    expect(detachedBody.application.analysisId).toBeNull();
    expect(detachedBody.application.matchScore).toBeNull();
  });
});

describe("GET /api/applications/mine", () => {
  it("returns 401 when unauthenticated", async () => {
    const res = await mineGet(
      new Request("http://localhost:3000/api/applications/mine"),
    );
    expect(res.status).toBe(401);
  });

  it("returns 200 with only the authenticated candidate's applications including job, company, and analysis details", async () => {
    // Ensure candidate's application has analysisId linked so analysis.matchScore is verified
    await applyPost(
      new Request("http://localhost:3000/api/applications", {
        method: "POST",
        headers: authHeadersFor(candidateId, candidateEmail),
        body: JSON.stringify({
          jobId: activeJobId,
          cvText: VALID_CV_TEXT,
          coverNote: "Updated cover note with analysis linked.",
          analysisId: ownAnalysisId,
        }),
      }),
    );

    // Create an application for otherCandidate to verify isolation
    const otherAppRes = await applyPost(
      new Request("http://localhost:3000/api/applications", {
        method: "POST",
        headers: authHeadersFor(otherCandidateId, otherCandidateEmail),
        body: JSON.stringify({
          jobId: activeJobId,
          cvText:
            "Other candidate CV with sufficient length for validation testing.",
          analysisId: otherAnalysisId,
        }),
      }),
    );
    expect(otherAppRes.status).toBe(201);
    const otherAppBody = (await otherAppRes.json()) as {
      application: { id: string };
    };
    createdApplicationIds.push(otherAppBody.application.id);

    const res = await mineGet(
      new Request("http://localhost:3000/api/applications/mine", {
        headers: authHeadersFor(candidateId, candidateEmail),
      }),
    );
    expect(res.status).toBe(200);

    const body = (await res.json()) as {
      applications: Array<{
        id: string;
        candidateId: string;
        job: {
          title: string;
          slug: string;
          company: { name: string };
        };
        analysis: { matchScore: number } | null;
      }>;
    };

    expect(body.applications.length).toBe(1);
    const app = body.applications[0];
    expect(app.candidateId).toBe(candidateId);
    expect(app.job.title).toBe("Senior Frontend Engineer");
    expect(app.job.slug).toBe(activeJobSlug);
    expect(app.job.company.name).toContain("Test Company");
    expect(app.analysis?.matchScore).toBe(84);
  });
});
