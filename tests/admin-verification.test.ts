import { afterAll, describe, expect, it } from "vitest";
import { createSessionToken, hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AUTH_COOKIE } from "@/lib/i18n";
import { GET as adminVerificationsGet } from "@/app/api/admin/verifications/route";
import { GET as verificationDocumentGet } from "@/app/api/admin/verifications/[id]/document/route";
import { PATCH as verificationDecisionPatch } from "@/app/api/admin/verifications/[id]/route";
import { PATCH as suspendRecruiterPatch } from "@/app/api/admin/recruiters/[id]/suspend/route";
import { GET as recruiterJobsGet } from "@/app/api/recruiter/jobs/route";

const TEST_DOMAIN = "@admin-verification-test.careergapai.local";
const createdUserIds: string[] = [];
const createdCompanyIds: string[] = [];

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
  } finally {
    await prisma.$disconnect();
  }
});

describe("Admin Verification & Recruiter Suspension APIs", () => {
  it("blocks guests (401) and non-admin users (403) from admin endpoints", async () => {
    const suffix = Date.now();
    const candidate = await prisma.user.create({
      data: {
        email: `cand-${suffix}${TEST_DOMAIN}`,
        name: "Test Candidate",
        passwordHash: hashPassword("Password123!"),
        role: "candidate",
        accountStatus: "active",
      },
    });
    const recruiter = await prisma.user.create({
      data: {
        email: `rec-${suffix}${TEST_DOMAIN}`,
        name: "Test Recruiter",
        passwordHash: hashPassword("Password123!"),
        role: "recruiter",
        accountStatus: "active",
      },
    });
    createdUserIds.push(candidate.id, recruiter.id);

    const candToken = createSessionToken({
      userId: candidate.id,
      email: candidate.email,
    });
    const recToken = createSessionToken({
      userId: recruiter.id,
      email: recruiter.email,
    });

    // Guest -> 401
    const guestGetRes = await adminVerificationsGet(
      new Request("http://localhost:3000/api/admin/verifications"),
    );
    expect(guestGetRes.status).toBe(401);

    const guestPatchRes = await verificationDecisionPatch(
      new Request("http://localhost:3000/api/admin/verifications/fake-id", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision: "approve" }),
      }),
      { params: Promise.resolve({ id: "fake-id" }) },
    );
    expect(guestPatchRes.status).toBe(401);

    // Candidate -> 403
    const candGetRes = await adminVerificationsGet(
      new Request("http://localhost:3000/api/admin/verifications", {
        headers: cookieHeader(candToken),
      }),
    );
    expect(candGetRes.status).toBe(403);

    // Recruiter -> 403
    const recPatchRes = await verificationDecisionPatch(
      new Request("http://localhost:3000/api/admin/verifications/fake-id", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...cookieHeader(recToken),
        },
        body: JSON.stringify({ decision: "approve" }),
      }),
      { params: Promise.resolve({ id: "fake-id" }) },
    );
    expect(recPatchRes.status).toBe(403);

    const recSuspendRes = await suspendRecruiterPatch(
      new Request(
        `http://localhost:3000/api/admin/recruiters/${recruiter.id}/suspend`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            ...cookieHeader(recToken),
          },
          body: JSON.stringify({ suspended: true, reason: "Policy violation" }),
        },
      ),
      { params: Promise.resolve({ id: recruiter.id }) },
    );
    expect(recSuspendRes.status).toBe(403);
  });

  it("enforces private document access for admin and company owner only", async () => {
    const suffix = Date.now();
    const admin = await prisma.user.create({
      data: {
        email: `admin-doc-${suffix}${TEST_DOMAIN}`,
        name: "Admin User",
        passwordHash: hashPassword("Password123!"),
        role: "admin",
        accountStatus: "active",
      },
    });
    const owner = await prisma.user.create({
      data: {
        email: `owner-doc-${suffix}${TEST_DOMAIN}`,
        name: "Owner User",
        passwordHash: hashPassword("Password123!"),
        role: "recruiter",
        accountStatus: "email_verified",
      },
    });
    const otherUser = await prisma.user.create({
      data: {
        email: `other-doc-${suffix}${TEST_DOMAIN}`,
        name: "Other User",
        passwordHash: hashPassword("Password123!"),
        role: "recruiter",
        accountStatus: "active",
      },
    });
    createdUserIds.push(admin.id, owner.id, otherUser.id);

    const company = await prisma.company.create({
      data: {
        slug: `doc-co-${suffix}`,
        name: "Doc Test Co",
        logoText: "DT",
        city: "Ho Chi Minh",
        industry: "Software",
        companySize: "10-50",
        description: "Test company",
        taxCode: makeTaxCode(),
        ownerId: owner.id,
        verificationStatus: "pending_review",
      },
    });
    createdCompanyIds.push(company.id);

    const verification = await prisma.companyVerificationRequest.create({
      data: {
        companyId: company.id,
        submittedById: owner.id,
        documentName: "business-license.pdf",
        documentMime: "application/pdf",
        documentData: Buffer.from("%PDF-1.4 test doc"),
        status: "pending_review",
      },
    });

    // Guest -> 401
    const guestRes = await verificationDocumentGet(
      new Request(
        `http://localhost:3000/api/admin/verifications/${verification.id}/document`,
      ),
      { params: Promise.resolve({ id: verification.id }) },
    );
    expect(guestRes.status).toBe(401);

    // Other user -> 403
    const otherRes = await verificationDocumentGet(
      new Request(
        `http://localhost:3000/api/admin/verifications/${verification.id}/document`,
        {
          headers: cookieHeader(
            createSessionToken({
              userId: otherUser.id,
              email: otherUser.email,
            }),
          ),
        },
      ),
      { params: Promise.resolve({ id: verification.id }) },
    );
    expect(otherRes.status).toBe(403);

    // Owner -> 200
    const ownerRes = await verificationDocumentGet(
      new Request(
        `http://localhost:3000/api/admin/verifications/${verification.id}/document`,
        {
          headers: cookieHeader(
            createSessionToken({ userId: owner.id, email: owner.email }),
          ),
        },
      ),
      { params: Promise.resolve({ id: verification.id }) },
    );
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.headers.get("content-type")).toBe("application/pdf");

    // Admin -> 200
    const adminRes = await verificationDocumentGet(
      new Request(
        `http://localhost:3000/api/admin/verifications/${verification.id}/document`,
        {
          headers: cookieHeader(
            createSessionToken({ userId: admin.id, email: admin.email }),
          ),
        },
      ),
      { params: Promise.resolve({ id: verification.id }) },
    );
    expect(adminRes.status).toBe(200);
    const bytes = new Uint8Array(await adminRes.arrayBuffer());
    expect(Buffer.from(bytes).toString("utf8")).toBe("%PDF-1.4 test doc");
  });

  it("handles verification rejection (requires reason) and approval with audit logs", async () => {
    const suffix = Date.now();
    const admin = await prisma.user.create({
      data: {
        email: `admin-ver-${suffix}${TEST_DOMAIN}`,
        name: "Admin Reviewer",
        passwordHash: hashPassword("Password123!"),
        role: "admin",
        accountStatus: "active",
      },
    });
    const owner = await prisma.user.create({
      data: {
        email: `owner-ver-${suffix}${TEST_DOMAIN}`,
        name: "Company Owner",
        passwordHash: hashPassword("Password123!"),
        role: "recruiter",
        accountStatus: "email_verified",
      },
    });
    createdUserIds.push(admin.id, owner.id);

    const company = await prisma.company.create({
      data: {
        slug: `ver-co-${suffix}`,
        name: "Verify Test Co",
        logoText: "VT",
        city: "Ha Noi",
        industry: "Software",
        companySize: "50-100",
        description: "Test company",
        taxCode: makeTaxCode(),
        ownerId: owner.id,
        verificationStatus: "pending_review",
      },
    });
    createdCompanyIds.push(company.id);

    await prisma.user.update({
      where: { id: owner.id },
      data: { companyId: company.id },
    });

    const verification = await prisma.companyVerificationRequest.create({
      data: {
        companyId: company.id,
        submittedById: owner.id,
        documentName: "erc.pdf",
        documentMime: "application/pdf",
        documentData: Buffer.from("%PDF-1.4"),
        status: "pending_review",
      },
    });

    const adminToken = createSessionToken({
      userId: admin.id,
      email: admin.email,
    });

    // Reject without reason -> 400
    const badRejectRes = await verificationDecisionPatch(
      new Request(
        `http://localhost:3000/api/admin/verifications/${verification.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            ...cookieHeader(adminToken),
          },
          body: JSON.stringify({ decision: "reject", reason: "   " }),
        },
      ),
      { params: Promise.resolve({ id: verification.id }) },
    );
    expect(badRejectRes.status).toBe(400);

    // Reject with reason -> 200
    const rejectRes = await verificationDecisionPatch(
      new Request(
        `http://localhost:3000/api/admin/verifications/${verification.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            ...cookieHeader(adminToken),
          },
          body: JSON.stringify({
            decision: "reject",
            reason: "Blurry tax code",
          }),
        },
      ),
      { params: Promise.resolve({ id: verification.id }) },
    );
    expect(rejectRes.status).toBe(200);

    const rejectedCompany = await prisma.company.findUnique({
      where: { id: company.id },
    });
    expect(rejectedCompany?.verificationStatus).toBe("rejected");
    expect(rejectedCompany?.rejectionReason).toBe("Blurry tax code");

    const rejectLog = await prisma.adminAuditLog.findFirst({
      where: {
        targetType: "CompanyVerificationRequest",
        targetId: verification.id,
        action: "company_verification_rejected",
      },
    });
    expect(rejectLog).not.toBeNull();
    expect(rejectLog?.reason).toBe("Blurry tax code");

    // Re-reviewing already-rejected request -> 409
    const duplicateReviewRes = await verificationDecisionPatch(
      new Request(
        `http://localhost:3000/api/admin/verifications/${verification.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            ...cookieHeader(adminToken),
          },
          body: JSON.stringify({ decision: "approve" }),
        },
      ),
      { params: Promise.resolve({ id: verification.id }) },
    );
    expect(duplicateReviewRes.status).toBe(409);

    // Resubmit new verification -> Approve -> 200, company verified, owner active, audit log created
    const resubmitted = await prisma.companyVerificationRequest.create({
      data: {
        companyId: company.id,
        submittedById: owner.id,
        documentName: "erc-resubmitted.pdf",
        documentMime: "application/pdf",
        documentData: Buffer.from("%PDF-1.4"),
        status: "pending_review",
      },
    });

    const approveRes = await verificationDecisionPatch(
      new Request(
        `http://localhost:3000/api/admin/verifications/${resubmitted.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            ...cookieHeader(adminToken),
          },
          body: JSON.stringify({ decision: "approve" }),
        },
      ),
      { params: Promise.resolve({ id: resubmitted.id }) },
    );
    expect(approveRes.status).toBe(200);

    const verifiedCompany = await prisma.company.findUnique({
      where: { id: company.id },
    });
    expect(verifiedCompany?.verificationStatus).toBe("verified");
    expect(verifiedCompany?.rejectionReason).toBeNull();

    const activeOwner = await prisma.user.findUnique({
      where: { id: owner.id },
    });
    expect(activeOwner?.accountStatus).toBe("active");

    const approveLog = await prisma.adminAuditLog.findFirst({
      where: {
        targetType: "CompanyVerificationRequest",
        targetId: resubmitted.id,
        action: "company_verification_approved",
      },
    });
    expect(approveLog).not.toBeNull();

    // Admin GET /api/admin/verifications returns verifications without documentData, plus auditLogs and recruiters
    const listRes = await adminVerificationsGet(
      new Request("http://localhost:3000/api/admin/verifications", {
        headers: cookieHeader(adminToken),
      }),
    );
    expect(listRes.status).toBe(200);
    const listData = (await listRes.json()) as {
      verifications: Array<Record<string, unknown>>;
      auditLogs: Array<{ id: string }>;
      recruiters: Array<{ id: string }>;
    };
    const found = listData.verifications.find((v) => v.id === verification.id);
    expect(found).toBeDefined();
    expect("documentData" in (found ?? {})).toBe(false);
    expect(listData.auditLogs.length).toBeGreaterThan(0);
    expect(listData.recruiters.some((r) => r.id === owner.id)).toBe(true);
  }, 15000);

  it("suspends a recruiter, closes active company jobs, logs audit, and blocks recruiter APIs", async () => {
    const suffix = Date.now();
    const admin = await prisma.user.create({
      data: {
        email: `admin-susp-${suffix}${TEST_DOMAIN}`,
        name: "Admin Suspender",
        passwordHash: hashPassword("Password123!"),
        role: "admin",
        accountStatus: "active",
      },
    });
    const company = await prisma.company.create({
      data: {
        slug: `susp-co-${suffix}`,
        name: "Suspend Test Co",
        logoText: "ST",
        city: "Da Nang",
        industry: "Software",
        companySize: "10-50",
        description: "Test company",
        taxCode: makeTaxCode(),
        verificationStatus: "verified",
      },
    });
    const recruiter = await prisma.user.create({
      data: {
        email: `rec-susp-${suffix}${TEST_DOMAIN}`,
        name: "Active Recruiter",
        passwordHash: hashPassword("Password123!"),
        role: "recruiter",
        accountStatus: "active",
        companyId: company.id,
      },
    });
    createdUserIds.push(admin.id, recruiter.id);
    createdCompanyIds.push(company.id);

    const job = await prisma.job.create({
      data: {
        slug: `susp-job-${suffix}`,
        title: "Backend Engineer",
        companyId: company.id,
        city: "Da Nang",
        citySlug: "da-nang",
        salaryMin: 1500,
        salaryMax: 2500,
        level: "Senior",
        summary: "Backend role summary for testing",
        description: "Backend role description for testing purposes",
        isActive: true,
      },
    });

    const adminToken = createSessionToken({
      userId: admin.id,
      email: admin.email,
    });
    const recToken = createSessionToken({
      userId: recruiter.id,
      email: recruiter.email,
    });

    const suspendRes = await suspendRecruiterPatch(
      new Request(
        `http://localhost:3000/api/admin/recruiters/${recruiter.id}/suspend`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            ...cookieHeader(adminToken),
          },
          body: JSON.stringify({
            suspended: true,
            reason: "Fraudulent job postings",
          }),
        },
      ),
      { params: Promise.resolve({ id: recruiter.id }) },
    );
    expect(suspendRes.status).toBe(200);

    const updatedRecruiter = await prisma.user.findUnique({
      where: { id: recruiter.id },
    });
    expect(updatedRecruiter?.accountStatus).toBe("suspended");
    expect(updatedRecruiter?.suspendedReason).toBe("Fraudulent job postings");

    const updatedJob = await prisma.job.findUnique({
      where: { id: job.id },
    });
    expect(updatedJob?.isActive).toBe(false);

    const auditLog = await prisma.adminAuditLog.findFirst({
      where: {
        targetType: "User",
        targetId: recruiter.id,
        action: "recruiter_suspended",
      },
    });
    expect(auditLog).not.toBeNull();
    expect(auditLog?.reason).toBe("Fraudulent job postings");

    // Subsequent GET /api/recruiter/jobs returns 403
    const recJobsRes = await recruiterJobsGet(
      new Request("http://localhost:3000/api/recruiter/jobs", {
        headers: cookieHeader(recToken),
      }),
    );
    expect(recJobsRes.status).toBe(403);
  });
});
