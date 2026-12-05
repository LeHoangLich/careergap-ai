import { afterAll, describe, expect, it } from "vitest";
import { createSessionToken, hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AUTH_COOKIE } from "@/lib/i18n";
import { GET as publicJobsGet } from "@/app/api/jobs/route";
import {
  GET as recruiterJobsGet,
  POST as recruiterJobsPost,
} from "@/app/api/recruiter/jobs/route";
import { PATCH as recruiterJobPatch } from "@/app/api/recruiter/jobs/[id]/route";
import { detectFlaggedKeywords } from "@/lib/job-moderation";

const TEST_DOMAIN = "@recruiter-jobs-test.careergapai.local";
const createdJobIds: string[] = [];
const createdUserIds: string[] = [];
const createdCompanyIds: string[] = [];

function cookieHeader(token: string) {
  return { cookie: `${AUTH_COOKIE}=${encodeURIComponent(token)}` };
}

afterAll(async () => {
  try {
    if (createdJobIds.length > 0) {
      await prisma.job.deleteMany({ where: { id: { in: createdJobIds } } });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    if (createdCompanyIds.length > 0) {
      await prisma.company.deleteMany({ where: { id: { in: createdCompanyIds } } });
    }
  } finally {
    await prisma.$disconnect();
  }
});

describe("Recruiter Jobs API (/api/recruiter/jobs & /api/recruiter/jobs/[id])", () => {
  it("enforces 401 unauthenticated and 403 for candidate accounts", async () => {
    const guestRes = await recruiterJobsGet(
      new Request("http://localhost:3000/api/recruiter/jobs"),
    );
    expect(guestRes.status).toBe(401);

    const candidate = await prisma.user.create({
      data: {
        email: `cand-${Date.now()}${TEST_DOMAIN}`,
        name: "Candidate User",
        passwordHash: hashPassword("Password123!"),
        role: "candidate",
      },
    });
    createdUserIds.push(candidate.id);
    const candToken = createSessionToken({
      userId: candidate.id,
      email: candidate.email,
    });

    const candRes = await recruiterJobsGet(
      new Request("http://localhost:3000/api/recruiter/jobs", {
        headers: cookieHeader(candToken),
      }),
    );
    expect(candRes.status).toBe(403);
  });

  it("creates, edits, closes a job for own company, blocks cross-company edits, and hides closed jobs from GET /api/jobs", async () => {
    const companies = await prisma.company.findMany({ take: 2 });
    expect(companies.length).toBeGreaterThanOrEqual(2);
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
    createdUserIds.push(recruiterA.id, recruiterB.id);

    const tokenA = createSessionToken({
      userId: recruiterA.id,
      email: recruiterA.email,
    });
    const tokenB = createSessionToken({
      userId: recruiterB.id,
      email: recruiterB.email,
    });

    const createRes = await recruiterJobsPost(
      new Request("http://localhost:3000/api/recruiter/jobs", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...cookieHeader(tokenA),
        },
        body: JSON.stringify({
          title: "Senior Platform Engineer Test",
          city: "Ho Chi Minh",
          workMode: "Hybrid",
          salaryMin: 2500,
          salaryMax: 4000,
          level: "Senior",
          skills: ["TypeScript", "C#", "Docker"],
          summary: "Lead backend and platform services for high-scale APIs.",
          description:
            "Design, build, and operate resilient distributed services using TypeScript and Docker.",
          requirements: ["4+ years backend experience"],
          benefits: ["13th month salary"],
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    const createdBody = (await createRes.json()) as {
      job: {
        id: string;
        companyId: string;
        isActive: boolean;
        skills: string[];
        skillSlugs: string[];
      };
    };
    createdJobIds.push(createdBody.job.id);
    expect(createdBody.job.companyId).toBe(companyA.id);
    expect(createdBody.job.isActive).toBe(true);
    expect(createdBody.job.skillSlugs).toContain("csharp");

    // Cross-company PATCH must be rejected with 403
    const crossPatchRes = await recruiterJobPatch(
      new Request(
        `http://localhost:3000/api/recruiter/jobs/${createdBody.job.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            ...cookieHeader(tokenB),
          },
          body: JSON.stringify({ title: "Hijacked Title" }),
        },
      ),
      { params: Promise.resolve({ id: createdBody.job.id }) },
    );
    expect(crossPatchRes.status).toBe(403);

    // Own-company PATCH updates title and closes job
    const closeRes = await recruiterJobPatch(
      new Request(
        `http://localhost:3000/api/recruiter/jobs/${createdBody.job.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            ...cookieHeader(tokenA),
          },
          body: JSON.stringify({
            title: "Staff Platform Engineer Test",
            isActive: false,
          }),
        },
      ),
      { params: Promise.resolve({ id: createdBody.job.id }) },
    );
    expect(closeRes.status).toBe(200);
    const closedBody = (await closeRes.json()) as {
      job: { title: string; isActive: boolean };
    };
    expect(closedBody.job.title).toBe("Staff Platform Engineer Test");
    expect(closedBody.job.isActive).toBe(false);

    // Closed job is still visible in recruiter list, but excluded from public GET /api/jobs
    const listRes = await recruiterJobsGet(
      new Request("http://localhost:3000/api/recruiter/jobs", {
        headers: cookieHeader(tokenA),
      }),
    );
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      jobs: Array<{ id: string; isActive: boolean }>;
    };
    expect(listBody.jobs.some((j) => j.id === createdBody.job.id)).toBe(true);

    const publicRes = await publicJobsGet(
      new Request("http://localhost:3000/api/jobs?q=Staff%20Platform%20Engineer%20Test"),
    );
    const publicBody = (await publicRes.json()) as {
      jobs: Array<{ id: string }>;
    };
    expect(publicBody.jobs.some((j) => j.id === createdBody.job.id)).toBe(false);
  });

  it("saves jobs as draft (isActive=false, isDraft=true) for unverified company and blocks publishing with 403", async () => {
    const suffix = Date.now();
    const unverifiedCompany = await prisma.company.create({
      data: {
        slug: `unverified-co-${suffix}`,
        name: `Unverified Co ${suffix}`,
        logoText: "UC",
        city: "Ho Chi Minh",
        industry: "Software",
        companySize: "10-50",
        description: "Test unverified company",
        verificationStatus: "unverified",
      },
    });
    createdCompanyIds.push(unverifiedCompany.id);

    const recruiter = await prisma.user.create({
      data: {
        email: `rec-unverified-${suffix}${TEST_DOMAIN}`,
        name: "Unverified Recruiter",
        passwordHash: hashPassword("Password123!"),
        role: "recruiter",
        accountStatus: "email_verified",
        companyId: unverifiedCompany.id,
      },
    });
    createdUserIds.push(recruiter.id);

    const token = createSessionToken({
      userId: recruiter.id,
      email: recruiter.email,
    });

    const createRes = await recruiterJobsPost(
      new Request("http://localhost:3000/api/recruiter/jobs", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...cookieHeader(token),
        },
        body: JSON.stringify({
          title: "Backend Engineer Draft Test",
          city: "Ho Chi Minh",
          workMode: "Hybrid",
          salaryMin: 1500,
          salaryMax: 2500,
          level: "Mid-Senior",
          skills: ["TypeScript", "Node.js"],
          summary: "Build backend APIs and services for our platform.",
          description:
            "Develop and maintain reliable Node.js and TypeScript backend services.",
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    const createdBody = (await createRes.json()) as {
      job: { id: string; isActive: boolean };
      isDraft: boolean;
    };
    createdJobIds.push(createdBody.job.id);
    expect(createdBody.job.isActive).toBe(false);
    expect(createdBody.isDraft).toBe(true);

    const publishRes = await recruiterJobPatch(
      new Request(
        `http://localhost:3000/api/recruiter/jobs/${createdBody.job.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            ...cookieHeader(token),
          },
          body: JSON.stringify({ isActive: true }),
        },
      ),
      { params: Promise.resolve({ id: createdBody.job.id }) },
    );
    expect(publishRes.status).toBe(403);
    const publishBody = (await publishRes.json()) as { error: string };
    expect(publishBody.error).toBe(
      "Company must be verified before publishing jobs.",
    );
  });

  it("detects obfuscated scam phrases such as dot/hyphen-separated keywords", () => {
    const flagged = detectFlaggedKeywords(
      "Tuyển gấp, yêu cầu đ.ặt c.ọc giữ chỗ và thu-phí hồ sơ.",
    );
    expect(flagged).toContain("đặt cọc");
    expect(flagged).toContain("thu phí");
  });
});
