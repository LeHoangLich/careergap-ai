import { afterAll, describe, expect, it } from "vitest";
import { createSessionToken, hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AUTH_COOKIE } from "@/lib/i18n";
import { detectFlaggedKeywords } from "@/lib/job-moderation";
import { PATCH as adminUserPatch } from "@/app/api/admin/users/[id]/route";
import { PATCH as adminCompanyPatch } from "@/app/api/admin/companies/[id]/route";
import { PATCH as adminJobPatch } from "@/app/api/admin/jobs/[id]/route";
import { POST as recruiterJobsPost } from "@/app/api/recruiter/jobs/route";
import { PATCH as recruiterJobPatch } from "@/app/api/recruiter/jobs/[id]/route";
import { POST as applicationsPost } from "@/app/api/applications/route";
import { POST as companyOnboardingPost } from "@/app/api/recruiter/onboarding/company/route";
import { GET as publicJobsGet } from "@/app/api/jobs/route";
import { POST as reportJobPost } from "@/app/api/jobs/[slug]/report/route";
import { PATCH as adminReportPatch } from "@/app/api/admin/reports/[id]/route";

const TEST_DOMAIN = "@admin-management-test.careergapai.local";
const createdUserIds: string[] = [];
const createdCompanyIds: string[] = [];
const createdJobIds: string[] = [];
const createdReportIds: string[] = [];

function cookieHeader(token: string) {
  return { cookie: `${AUTH_COOKIE}=${encodeURIComponent(token)}` };
}

afterAll(async () => {
  try {
    if (createdReportIds.length > 0) {
      await prisma.jobReport.deleteMany({
        where: { id: { in: createdReportIds } },
      });
    }
    if (createdJobIds.length > 0) {
      await prisma.job.deleteMany({
        where: { id: { in: createdJobIds } },
      });
    }
    if (createdCompanyIds.length > 0) {
      await prisma.company.deleteMany({
        where: { id: { in: createdCompanyIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.adminAuditLog.deleteMany({
        where: { adminId: { in: createdUserIds } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
  } finally {
    await prisma.$disconnect();
  }
});

describe("Admin Management, RBAC, Job Moderation & Reports", () => {
  it("enforces 2-tier RBAC between moderator and super_admin", async () => {
    const suffix = Date.now();
    const moderator = await prisma.user.create({
      data: {
        email: `mod-${suffix}${TEST_DOMAIN}`,
        name: "Moderator User",
        passwordHash: hashPassword("Password123!"),
        role: "admin",
        adminTier: "moderator",
        accountStatus: "active",
      },
    });
    const superAdmin = await prisma.user.create({
      data: {
        email: `super-${suffix}${TEST_DOMAIN}`,
        name: "Super Admin User",
        passwordHash: hashPassword("Password123!"),
        role: "admin",
        adminTier: "super_admin",
        accountStatus: "active",
      },
    });
    const targetUser = await prisma.user.create({
      data: {
        email: `target-${suffix}${TEST_DOMAIN}`,
        name: "Target Candidate",
        passwordHash: hashPassword("Password123!"),
        role: "candidate",
        accountStatus: "active",
      },
    });
    const company = await prisma.company.create({
      data: {
        name: `RBAC Co ${suffix}`,
        slug: `rbac-co-${suffix}`,
        city: "Ho Chi Minh",
        logoText: "RC",
        industry: "Software",
        companySize: "50-100",
        description: "Test company",
        verificationStatus: "unverified",
      },
    });
    createdUserIds.push(moderator.id, superAdmin.id, targetUser.id);
    createdCompanyIds.push(company.id);

    const modToken = createSessionToken({
      userId: moderator.id,
      email: moderator.email,
    });
    const superToken = createSessionToken({
      userId: superAdmin.id,
      email: superAdmin.email,
    });

    // Moderator can suspend a user (200)
    const suspendRes = await adminUserPatch(
      new Request(`http://localhost/api/admin/users/${targetUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...cookieHeader(modToken) },
        body: JSON.stringify({ action: "suspend", reason: "Spamming" }),
      }),
      { params: Promise.resolve({ id: targetUser.id }) },
    );
    expect(suspendRes.status).toBe(200);

    // Moderator is blocked (403) from soft_delete, set_admin_tier, and PATCH /api/admin/companies/[id]
    const modDeleteRes = await adminUserPatch(
      new Request(`http://localhost/api/admin/users/${targetUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...cookieHeader(modToken) },
        body: JSON.stringify({ action: "soft_delete", reason: "Delete" }),
      }),
      { params: Promise.resolve({ id: targetUser.id }) },
    );
    expect(modDeleteRes.status).toBe(403);

    const modTierRes = await adminUserPatch(
      new Request(`http://localhost/api/admin/users/${moderator.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...cookieHeader(modToken) },
        body: JSON.stringify({ action: "set_admin_tier", adminTier: "super_admin" }),
      }),
      { params: Promise.resolve({ id: moderator.id }) },
    );
    expect(modTierRes.status).toBe(403);

    const modCompanyRes = await adminCompanyPatch(
      new Request(`http://localhost/api/admin/companies/${company.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...cookieHeader(modToken) },
        body: JSON.stringify({ verificationStatus: "verified", reason: "Check" }),
      }),
      { params: Promise.resolve({ id: company.id }) },
    );
    expect(modCompanyRes.status).toBe(403);

    // Super admin succeeds (200) and writes AdminAuditLog
    const superCompanyRes = await adminCompanyPatch(
      new Request(`http://localhost/api/admin/companies/${company.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...cookieHeader(superToken) },
        body: JSON.stringify({ verificationStatus: "verified", reason: "Verified by super admin" }),
      }),
      { params: Promise.resolve({ id: company.id }) },
    );
    expect(superCompanyRes.status).toBe(200);

    const audit = await prisma.adminAuditLog.findFirst({
      where: { adminId: superAdmin.id, targetId: company.id },
    });
    expect(audit).not.toBeNull();
  });

  it("auto-flags suspicious keywords on recruiter job creation and allows admin approval", async () => {
    expect(detectFlaggedKeywords("Tuyển dev, cần đặt cọc 500k")).toContain("đặt cọc");

    const suffix = Date.now();
    const recruiter = await prisma.user.create({
      data: {
        email: `rec-${suffix}${TEST_DOMAIN}`,
        name: "Recruiter User",
        passwordHash: hashPassword("Password123!"),
        role: "recruiter",
        accountStatus: "active",
      },
    });
    const admin = await prisma.user.create({
      data: {
        email: `adm-${suffix}${TEST_DOMAIN}`,
        name: "Admin User",
        passwordHash: hashPassword("Password123!"),
        role: "admin",
        adminTier: "moderator",
        accountStatus: "active",
      },
    });
    const company = await prisma.company.create({
      data: {
        name: `Flagged Co ${suffix}`,
        slug: `flagged-co-${suffix}`,
        city: "Ha Noi",
        logoText: "FC",
        industry: "Software",
        companySize: "50-100",
        description: "Test company",
        verificationStatus: "verified",
        ownerId: recruiter.id,
      },
    });
    await prisma.user.update({
      where: { id: recruiter.id },
      data: { companyId: company.id },
    });
    createdUserIds.push(recruiter.id, admin.id);
    createdCompanyIds.push(company.id);

    const recToken = createSessionToken({
      userId: recruiter.id,
      email: recruiter.email,
    });
    const admToken = createSessionToken({
      userId: admin.id,
      email: admin.email,
    });

    const createRes = await recruiterJobsPost(
      new Request("http://localhost/api/recruiter/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...cookieHeader(recToken) },
        body: JSON.stringify({
          title: `Junior Dev ${suffix}`,
          level: "Junior",
          city: "Ha Noi",
          workMode: "At Office",
          salaryMin: 10,
          salaryMax: 20,
          summary: "Yêu cầu đặt cọc trước khi nhận việc.",
          description: "Mô tả công việc chi tiết, yêu cầu đặt cọc trước khi nhận việc.",
          skills: ["TypeScript"],
          requirements: ["1 year experience"],
          benefits: ["Lunch"],
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    const createdData = (await createRes.json()) as {
      job: { id: string; slug: string; moderationStatus: string };
    };
    createdJobIds.push(createdData.job.id);
    expect(createdData.job.moderationStatus).toBe("pending_moderation");

    // Hidden from public GET /api/jobs
    const publicRes = await publicJobsGet(
      new Request(`http://localhost/api/jobs?q=${encodeURIComponent(`Junior Dev ${suffix}`)}`),
    );
    const publicData = (await publicRes.json()) as { jobs: Array<{ id: string }> };
    expect(publicData.jobs.some((j) => j.id === createdData.job.id)).toBe(false);

    // Moderator approves it (200)
    const approveRes = await adminJobPatch(
      new Request(`http://localhost/api/admin/jobs/${createdData.job.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...cookieHeader(admToken) },
        body: JSON.stringify({ decision: "approve" }),
      }),
      { params: Promise.resolve({ id: createdData.job.id }) },
    );
    expect(approveRes.status).toBe(200);
  });

  it("creates a job report (201) and resolves it with remove_job (200)", async () => {
    const suffix = Date.now();
    const reporter = await prisma.user.create({
      data: {
        email: `rep-${suffix}${TEST_DOMAIN}`,
        name: "Reporter",
        passwordHash: hashPassword("Password123!"),
        role: "candidate",
        accountStatus: "active",
      },
    });
    const admin = await prisma.user.create({
      data: {
        email: `modrep-${suffix}${TEST_DOMAIN}`,
        name: "Mod Reporter",
        passwordHash: hashPassword("Password123!"),
        role: "admin",
        adminTier: "moderator",
        accountStatus: "active",
      },
    });
    const company = await prisma.company.create({
      data: {
        name: `Report Co ${suffix}`,
        slug: `report-co-${suffix}`,
        city: "Da Nang",
        logoText: "RP",
        industry: "Software",
        companySize: "50-100",
        description: "Test company",
        verificationStatus: "verified",
      },
    });
    const job = await prisma.job.create({
      data: {
        slug: `reported-job-${suffix}`,
        title: "Reported Job",
        companyId: company.id,
        level: "Junior",
        city: "Da Nang",
        citySlug: "da-nang",
        workMode: "Remote",
        salaryMin: 10,
        salaryMax: 15,
        summary: "Test summary",
        description: "Test description",
        skills: JSON.stringify(["React"]),
        requirements: JSON.stringify(["Req"]),
        benefits: JSON.stringify(["Ben"]),
        isActive: true,
        moderationStatus: "approved",
      },
    });
    createdUserIds.push(reporter.id, admin.id);
    createdCompanyIds.push(company.id);
    createdJobIds.push(job.id);

    const repToken = createSessionToken({
      userId: reporter.id,
      email: reporter.email,
    });
    const admToken = createSessionToken({
      userId: admin.id,
      email: admin.email,
    });

    const reportRes = await reportJobPost(
      new Request(`http://localhost/api/jobs/${job.slug}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...cookieHeader(repToken) },
        body: JSON.stringify({ reason: "Tin giả / Lừa đảo", detail: "Yêu cầu chuyển khoản" }),
      }),
      { params: Promise.resolve({ slug: job.slug }) },
    );
    expect(reportRes.status).toBe(201);
    const reportData = (await reportRes.json()) as { report: { id: string } };
    createdReportIds.push(reportData.report.id);

    const resolveRes = await adminReportPatch(
      new Request(`http://localhost/api/admin/reports/${reportData.report.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...cookieHeader(admToken) },
        body: JSON.stringify({
          action: "remove_job",
          resolutionNote: "Confirmed scam job",
        }),
      }),
      { params: Promise.resolve({ id: reportData.report.id }) },
    );
    expect(resolveRes.status).toBe(200);

    const updatedJob = await prisma.job.findUnique({ where: { id: job.id } });
    expect(updatedJob?.isActive).toBe(false);
    expect(updatedJob?.moderationStatus).toBe("removed");

    const audit = await prisma.adminAuditLog.findFirst({
      where: { adminId: admin.id, targetId: reportData.report.id },
    });
    expect(audit).not.toBeNull();

    // Duplicate resolution on same report -> 409
    const dupResolveRes = await adminReportPatch(
      new Request(`http://localhost/api/admin/reports/${reportData.report.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...cookieHeader(admToken) },
        body: JSON.stringify({
          action: "dismiss",
          resolutionNote: "Duplicate attempt",
        }),
      }),
      { params: Promise.resolve({ id: reportData.report.id }) },
    );
    expect(dupResolveRes.status).toBe(409);
  });

  it("re-flags edited jobs, blocks applying to unapproved jobs, blocks moderator privilege escalation, and prevents duplicate company onboarding", async () => {
    const suffix = Date.now();
    const superAdmin = await prisma.user.create({
      data: {
        email: `sa-guard-${suffix}${TEST_DOMAIN}`,
        name: "SA Guard",
        passwordHash: hashPassword("Password123!"),
        role: "admin",
        adminTier: "super_admin",
        accountStatus: "active",
      },
    });
    const moderator = await prisma.user.create({
      data: {
        email: `mod-guard-${suffix}${TEST_DOMAIN}`,
        name: "Mod Guard",
        passwordHash: hashPassword("Password123!"),
        role: "admin",
        adminTier: "moderator",
        accountStatus: "active",
      },
    });
    const candidate = await prisma.user.create({
      data: {
        email: `cand-guard-${suffix}${TEST_DOMAIN}`,
        name: "Cand Guard",
        passwordHash: hashPassword("Password123!"),
        role: "candidate",
        accountStatus: "active",
        deletedAt: new Date(),
      },
    });
    const company = await prisma.company.create({
      data: {
        name: `Guard Co ${suffix}`,
        slug: `guard-co-${suffix}`,
        city: "Ho Chi Minh",
        logoText: "GC",
        industry: "Software",
        companySize: "10-50",
        description: "Test company",
        verificationStatus: "verified",
      },
    });
    const recruiter = await prisma.user.create({
      data: {
        email: `rec-guard-${suffix}${TEST_DOMAIN}`,
        name: "Rec Guard",
        passwordHash: hashPassword("Password123!"),
        role: "recruiter",
        companyId: company.id,
        accountStatus: "active",
      },
    });
    const job = await prisma.job.create({
      data: {
        slug: `guard-job-${suffix}`,
        title: "Clean Engineer",
        companyId: company.id,
        level: "Junior",
        city: "Ho Chi Minh",
        citySlug: "ho-chi-minh",
        workMode: "Hybrid",
        salaryMin: 1000,
        salaryMax: 1500,
        summary: "Clean backend role.",
        description: "Clean backend role building APIs with TypeScript.",
        isActive: true,
        moderationStatus: "approved",
      },
    });
    createdUserIds.push(superAdmin.id, moderator.id, candidate.id, recruiter.id);
    createdCompanyIds.push(company.id);
    createdJobIds.push(job.id);

    const modToken = createSessionToken({ userId: moderator.id, email: moderator.email });
    const recToken = createSessionToken({ userId: recruiter.id, email: recruiter.email });
    const candToken = createSessionToken({ userId: candidate.id, email: candidate.email });

    // 1. Moderator cannot suspend super_admin (403) or restore soft-deleted user (403)
    const modSuspendAdmin = await adminUserPatch(
      new Request(`http://localhost/api/admin/users/${superAdmin.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...cookieHeader(modToken) },
        body: JSON.stringify({ action: "suspend", reason: "Test" }),
      }),
      { params: Promise.resolve({ id: superAdmin.id }) },
    );
    expect(modSuspendAdmin.status).toBe(403);

    const modRestoreDeleted = await adminUserPatch(
      new Request(`http://localhost/api/admin/users/${candidate.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...cookieHeader(modToken) },
        body: JSON.stringify({ action: "activate" }),
      }),
      { params: Promise.resolve({ id: candidate.id }) },
    );
    expect(modRestoreDeleted.status).toBe(403);

    // 2. Recruiter already linked to a company cannot onboard another company (409)
    const dupOnboardRes = await companyOnboardingPost(
      new Request("http://localhost/api/recruiter/onboarding/company", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...cookieHeader(recToken) },
        body: JSON.stringify({
          name: "Second Co",
          taxCode: "0399999999",
          address: "123 Le Loi, HCMC",
          city: "Ho Chi Minh",
          companySize: "10-50",
          representativeName: "Rec Guard",
        }),
      }),
    );
    expect(dupOnboardRes.status).toBe(409);

    // 3. Editing job with scam keyword re-flags it to pending_moderation & blocks applications
    const editScamRes = await recruiterJobPatch(
      new Request(`http://localhost/api/recruiter/jobs/${job.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...cookieHeader(recToken) },
        body: JSON.stringify({
          summary: "Yêu cầu đặt cọc trước khi nhận việc.",
        }),
      }),
      { params: Promise.resolve({ id: job.id }) },
    );
    expect(editScamRes.status).toBe(200);
    const updatedJob = await prisma.job.findUnique({ where: { id: job.id } });
    expect(updatedJob?.moderationStatus).toBe("pending_moderation");

    // Restore candidate deletedAt=null temporarily or test with active candidate -> test active candidate applying to pending_moderation job
    await prisma.user.update({ where: { id: candidate.id }, data: { deletedAt: null } });
    const applyRes = await applicationsPost(
      new Request("http://localhost/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...cookieHeader(candToken) },
        body: JSON.stringify({
          jobId: job.id,
          cvText: "TypeScript and Node.js developer with 3 years experience.",
        }),
      }),
    );
    expect(applyRes.status).toBe(400);
  });
});
