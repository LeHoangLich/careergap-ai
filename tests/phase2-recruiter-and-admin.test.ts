import { afterAll, describe, expect, it } from "vitest";
import { createSessionToken, hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AUTH_COOKIE } from "@/lib/i18n";
import { POST as resendVerificationPost } from "@/app/api/auth/resend-verification/route";
import { POST as verifyEmailPost } from "@/app/api/auth/verify-email/route";
import { PATCH as recruiterJobPatch } from "@/app/api/recruiter/jobs/[id]/route";

const TEST_DOMAIN = "@phase2-test.careergapai.local";
const createdUserIds: string[] = [];
const createdCompanyIds: string[] = [];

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
  } finally {
    await prisma.$disconnect();
  }
});

describe("Phase 2 Recruiter Verification & Job Edit Moderation", () => {
  it("POST /api/auth/resend-verification enforces auth/role/status and rotates verification token", async () => {
    const guestRes = await resendVerificationPost(
      new Request("http://localhost:3000/api/auth/resend-verification", {
        method: "POST",
      }),
    );
    expect(guestRes.status).toBe(401);

    const suffix = Date.now();
    const candidate = await prisma.user.create({
      data: {
        email: `p2-cand-${suffix}${TEST_DOMAIN}`,
        name: "Active Candidate",
        passwordHash: hashPassword("Password123!"),
        role: "candidate",
        accountStatus: "active",
      },
    });
    const recruiter = await prisma.user.create({
      data: {
        email: `p2-rec-${suffix}${TEST_DOMAIN}`,
        name: "Unverified Recruiter",
        passwordHash: hashPassword("Password123!"),
        role: "recruiter",
        accountStatus: "registered",
      },
    });
    createdUserIds.push(candidate.id, recruiter.id);

    const candToken = createSessionToken({
      userId: candidate.id,
      email: candidate.email,
    });
    const candRes = await resendVerificationPost(
      new Request("http://localhost:3000/api/auth/resend-verification", {
        method: "POST",
        headers: cookieHeader(candToken),
      }),
    );
    expect(candRes.status).toBe(400);

    const recToken = createSessionToken({
      userId: recruiter.id,
      email: recruiter.email,
    });
    const resendRes = await resendVerificationPost(
      new Request("http://localhost:3000/api/auth/resend-verification", {
        method: "POST",
        headers: cookieHeader(recToken),
      }),
    );
    expect(resendRes.status).toBe(200);
    const resendData = (await resendRes.json()) as {
      ok: boolean;
      devVerificationUrl?: string;
    };
    expect(resendData.ok).toBe(true);
    expect(resendData.devVerificationUrl).toContain("/verify-email?token=");

    const verifyToken = new URL(resendData.devVerificationUrl!).searchParams.get(
      "token",
    );
    expect(verifyToken).toBeTruthy();

    const verifyRes = await verifyEmailPost(
      new Request("http://localhost:3000/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: verifyToken }),
      }),
    );
    expect(verifyRes.status).toBe(200);

    const updatedRecruiter = await prisma.user.findUnique({
      where: { id: recruiter.id },
      select: { accountStatus: true },
    });
    expect(updatedRecruiter?.accountStatus).toBe("email_verified");
  });

  it("PATCH /api/recruiter/jobs/[id] blocks activating pending_moderation jobs and deactivates newly flagged jobs", async () => {
    const suffix = Date.now();
    const company = await prisma.company.create({
      data: {
        slug: `p2-mod-co-${suffix}`,
        name: `P2 Mod Co ${suffix}`,
        logoText: "PM",
        city: "Ho Chi Minh",
        industry: "Software",
        companySize: "10-50",
        description: "Moderation test company",
        verificationStatus: "verified",
      },
    });
    createdCompanyIds.push(company.id);

    const recruiter = await prisma.user.create({
      data: {
        email: `p2-mod-rec-${suffix}${TEST_DOMAIN}`,
        name: "Verified Recruiter",
        passwordHash: hashPassword("Password123!"),
        role: "recruiter",
        accountStatus: "active",
        companyId: company.id,
      },
    });
    createdUserIds.push(recruiter.id);

    const pendingJob = await prisma.job.create({
      data: {
        slug: `p2-pending-job-${suffix}`,
        title: "Pending Moderation Job",
        companyId: company.id,
        city: "Ho Chi Minh",
        citySlug: "ho-chi-minh",
        salaryMin: 1000,
        salaryMax: 2000,
        level: "Junior",
        skills: JSON.stringify(["TypeScript"]),
        skillSlugs: JSON.stringify(["typescript"]),
        summary: "Pending job summary for testing",
        description: "Pending job description for testing purposes",
        isActive: false,
        moderationStatus: "pending_moderation",
      },
    });

    const approvedJob = await prisma.job.create({
      data: {
        slug: `p2-approved-job-${suffix}`,
        title: "Approved Backend Job",
        companyId: company.id,
        city: "Ho Chi Minh",
        citySlug: "ho-chi-minh",
        salaryMin: 1500,
        salaryMax: 2500,
        level: "Senior",
        skills: JSON.stringify(["Node.js"]),
        skillSlugs: JSON.stringify(["node-js"]),
        summary: "Approved job summary for testing",
        description: "Approved job description for testing purposes",
        isActive: true,
        moderationStatus: "approved",
      },
    });

    const recToken = createSessionToken({
      userId: recruiter.id,
      email: recruiter.email,
    });

    const activatePendingRes = await recruiterJobPatch(
      new Request(`http://localhost:3000/api/recruiter/jobs/${pendingJob.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...cookieHeader(recToken),
        },
        body: JSON.stringify({ isActive: true }),
      }),
      { params: Promise.resolve({ id: pendingJob.id }) },
    );
    expect(activatePendingRes.status).toBe(403);

    const flagViaRequirementsRes = await recruiterJobPatch(
      new Request(`http://localhost:3000/api/recruiter/jobs/${approvedJob.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...cookieHeader(recToken),
        },
        body: JSON.stringify({
          requirements: ["Ứng viên cần đặt cọc trước khi nhận việc"],
        }),
      }),
      { params: Promise.resolve({ id: approvedJob.id }) },
    );
    expect(flagViaRequirementsRes.status).toBe(200);
    const flaggedData = (await flagViaRequirementsRes.json()) as {
      job: {
        isActive: boolean;
        moderationStatus: string;
        flaggedKeywords: string;
      };
    };
    expect(flaggedData.job.isActive).toBe(false);
    expect(flaggedData.job.moderationStatus).toBe("pending_moderation");
    expect(flaggedData.job.flaggedKeywords).toContain("đặt cọc");
  });
});
