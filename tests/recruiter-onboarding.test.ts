import { afterAll, describe, expect, it } from "vitest";
import { createSessionToken, hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AUTH_COOKIE } from "@/lib/i18n";
import { POST as onboardingCompanyPost } from "@/app/api/recruiter/onboarding/company/route";
import { POST as onboardingDocumentPost } from "@/app/api/recruiter/onboarding/document/route";
import { PATCH as joinRequestPatch } from "@/app/api/recruiter/join-requests/[id]/route";

const TEST_DOMAIN = "@recruiter-onboarding-test.careergapai.local";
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

describe("Recruiter Onboarding & Verification APIs", () => {
  it("POST /api/recruiter/onboarding/company enforces email verification, validates MST, creates unverified company, and creates join request on duplicate MST", async () => {
    const registeredRecruiter = await prisma.user.create({
      data: {
        email: `reg-${Date.now()}${TEST_DOMAIN}`,
        name: "Registered Recruiter",
        passwordHash: hashPassword("Password123!"),
        role: "recruiter",
        accountStatus: "registered",
      },
    });
    const verifiedOwner = await prisma.user.create({
      data: {
        email: `owner-${Date.now()}${TEST_DOMAIN}`,
        name: "Verified Owner",
        passwordHash: hashPassword("Password123!"),
        role: "recruiter",
        accountStatus: "email_verified",
      },
    });
    const secondRecruiter = await prisma.user.create({
      data: {
        email: `second-${Date.now()}${TEST_DOMAIN}`,
        name: "Second Recruiter",
        passwordHash: hashPassword("Password123!"),
        role: "recruiter",
        accountStatus: "email_verified",
      },
    });
    createdUserIds.push(
      registeredRecruiter.id,
      verifiedOwner.id,
      secondRecruiter.id,
    );

    const regToken = createSessionToken({
      userId: registeredRecruiter.id,
      email: registeredRecruiter.email,
    });
    const ownerToken = createSessionToken({
      userId: verifiedOwner.id,
      email: verifiedOwner.email,
    });
    const secondToken = createSessionToken({
      userId: secondRecruiter.id,
      email: secondRecruiter.email,
    });

    const taxCode = makeTaxCode();
    const basePayload = {
      name: "Acme Tech Vietnam",
      taxCode,
      address: "123 Nguyen Hue, District 1",
      city: "Ho Chi Minh",
      companySize: "50-150",
      website: "https://acmetech.example.com",
      representativeName: "Nguyen Van A",
      industry: "Software & Technology",
    };

    // 1. Blocks "registered" recruiter (403)
    const blockedRes = await onboardingCompanyPost(
      new Request("http://localhost:3000/api/recruiter/onboarding/company", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...cookieHeader(regToken),
        },
        body: JSON.stringify(basePayload),
      }),
    );
    expect(blockedRes.status).toBe(403);

    // 2. Rejects invalid MST (400)
    const badMstRes = await onboardingCompanyPost(
      new Request("http://localhost:3000/api/recruiter/onboarding/company", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...cookieHeader(ownerToken),
        },
        body: JSON.stringify({ ...basePayload, taxCode: "ABC-123" }),
      }),
    );
    expect(badMstRes.status).toBe(400);

    // 3. Creates "unverified" company (201)
    const createRes = await onboardingCompanyPost(
      new Request("http://localhost:3000/api/recruiter/onboarding/company", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...cookieHeader(ownerToken),
        },
        body: JSON.stringify(basePayload),
      }),
    );
    expect(createRes.status).toBe(201);
    const createJson = (await createRes.json()) as {
      mode: string;
      company: { id: string; verificationStatus: string; ownerId: string };
    };
    expect(createJson.mode).toBe("company_created");
    expect(createJson.company.verificationStatus).toBe("unverified");
    expect(createJson.company.ownerId).toBe(verifiedOwner.id);
    createdCompanyIds.push(createJson.company.id);

    // 4. Duplicate MST creates CompanyJoinRequest (200)
    const dupRes = await onboardingCompanyPost(
      new Request("http://localhost:3000/api/recruiter/onboarding/company", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...cookieHeader(secondToken),
        },
        body: JSON.stringify(basePayload),
      }),
    );
    expect(dupRes.status).toBe(200);
    const dupJson = (await dupRes.json()) as {
      mode: string;
      joinRequest: { id: string; status: string; companyId: string };
      company: { id: string; name: string };
    };
    expect(dupJson.mode).toBe("join_request_created");
    expect(dupJson.joinRequest.status).toBe("pending");
    expect(dupJson.company.id).toBe(createJson.company.id);
  });

  it("PATCH /api/recruiter/join-requests/[id] blocks non-owner and lets owner approve", async () => {
    const owner = await prisma.user.create({
      data: {
        email: `jr-owner-${Date.now()}${TEST_DOMAIN}`,
        name: "JR Owner",
        passwordHash: hashPassword("Password123!"),
        role: "recruiter",
        accountStatus: "active",
      },
    });
    const outsider = await prisma.user.create({
      data: {
        email: `jr-outsider-${Date.now()}${TEST_DOMAIN}`,
        name: "JR Outsider",
        passwordHash: hashPassword("Password123!"),
        role: "recruiter",
        accountStatus: "active",
      },
    });
    const requester = await prisma.user.create({
      data: {
        email: `jr-req-${Date.now()}${TEST_DOMAIN}`,
        name: "JR Requester",
        passwordHash: hashPassword("Password123!"),
        role: "recruiter",
        accountStatus: "email_verified",
      },
    });
    createdUserIds.push(owner.id, outsider.id, requester.id);

    const company = await prisma.company.create({
      data: {
        slug: `jr-co-${Date.now()}`,
        name: "Join Request Co",
        logoText: "JR",
        city: "Ha Noi",
        industry: "Software & Technology",
        companySize: "10-50",
        description: "Test company",
        taxCode: makeTaxCode(),
        ownerId: owner.id,
        verificationStatus: "verified",
      },
    });
    const outsiderCompany = await prisma.company.create({
      data: {
        slug: `jr-out-co-${Date.now()}`,
        name: "Outsider Co",
        logoText: "OC",
        city: "Ha Noi",
        industry: "Software & Technology",
        companySize: "10-50",
        description: "Outsider company",
        taxCode: makeTaxCode(),
        ownerId: outsider.id,
        verificationStatus: "verified",
      },
    });
    createdCompanyIds.push(company.id, outsiderCompany.id);

    await prisma.user.update({
      where: { id: owner.id },
      data: { companyId: company.id },
    });
    await prisma.user.update({
      where: { id: outsider.id },
      data: { companyId: outsiderCompany.id },
    });

    const joinRequest = await prisma.companyJoinRequest.create({
      data: {
        companyId: company.id,
        requesterId: requester.id,
        status: "pending",
      },
    });

    const outsiderToken = createSessionToken({
      userId: outsider.id,
      email: outsider.email,
    });
    const ownerToken = createSessionToken({
      userId: owner.id,
      email: owner.email,
    });

    // Non-owner blocked (403)
    const forbiddenRes = await joinRequestPatch(
      new Request(
        `http://localhost:3000/api/recruiter/join-requests/${joinRequest.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            ...cookieHeader(outsiderToken),
          },
          body: JSON.stringify({ decision: "approve" }),
        },
      ),
      { params: Promise.resolve({ id: joinRequest.id }) },
    );
    expect(forbiddenRes.status).toBe(403);

    // Owner approves (200)
    const approveRes = await joinRequestPatch(
      new Request(
        `http://localhost:3000/api/recruiter/join-requests/${joinRequest.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            ...cookieHeader(ownerToken),
          },
          body: JSON.stringify({ decision: "approve" }),
        },
      ),
      { params: Promise.resolve({ id: joinRequest.id }) },
    );
    expect(approveRes.status).toBe(200);
    const approveJson = (await approveRes.json()) as {
      joinRequest: { status: string };
    };
    expect(approveJson.joinRequest.status).toBe("approved");

    const updatedRequester = await prisma.user.findUnique({
      where: { id: requester.id },
      select: { companyId: true, accountStatus: true },
    });
    expect(updatedRequester?.companyId).toBe(company.id);
    expect(updatedRequester?.accountStatus).toBe("active");
  });

  it("POST /api/recruiter/onboarding/document rejects invalid magic bytes and accepts valid PDF", async () => {
    const owner = await prisma.user.create({
      data: {
        email: `doc-owner-${Date.now()}${TEST_DOMAIN}`,
        name: "Doc Owner",
        passwordHash: hashPassword("Password123!"),
        role: "recruiter",
        accountStatus: "email_verified",
      },
    });
    createdUserIds.push(owner.id);

    const company = await prisma.company.create({
      data: {
        slug: `doc-co-${Date.now()}`,
        name: "Doc Test Co",
        logoText: "DT",
        city: "Da Nang",
        industry: "Software & Technology",
        companySize: "20-50",
        description: "Doc test company",
        taxCode: makeTaxCode(),
        ownerId: owner.id,
        verificationStatus: "unverified",
      },
    });
    createdCompanyIds.push(company.id);

    await prisma.user.update({
      where: { id: owner.id },
      data: { companyId: company.id },
    });

    const ownerToken = createSessionToken({
      userId: owner.id,
      email: owner.email,
    });

    // Invalid magic bytes -> 400
    const badForm = new FormData();
    badForm.append(
      "file",
      new File([new TextEncoder().encode("not a pdf")], "fake.pdf", {
        type: "application/pdf",
      }),
    );
    const badRes = await onboardingDocumentPost(
      new Request("http://localhost:3000/api/recruiter/onboarding/document", {
        method: "POST",
        headers: cookieHeader(ownerToken),
        body: badForm,
      }),
    );
    expect(badRes.status).toBe(400);

    // Valid %PDF- bytes -> 201 and company transitions to pending_review
    const pdfBytes = new TextEncoder().encode("%PDF-1.4\n%fake-content\n%%EOF");
    const goodForm = new FormData();
    goodForm.append(
      "file",
      new File([pdfBytes], "business-license.pdf", {
        type: "application/pdf",
      }),
    );
    const goodRes = await onboardingDocumentPost(
      new Request("http://localhost:3000/api/recruiter/onboarding/document", {
        method: "POST",
        headers: cookieHeader(ownerToken),
        body: goodForm,
      }),
    );
    expect(goodRes.status).toBe(201);
    const goodJson = (await goodRes.json()) as {
      verificationRequest: { id: string; status: string; documentName: string };
      estimatedReviewTime: string;
    };
    expect(goodJson.verificationRequest.status).toBe("pending_review");
    expect(goodJson.verificationRequest.documentName).toBe(
      "business-license.pdf",
    );
    expect(goodJson.estimatedReviewTime).toBe("1-2 business days");

    const updatedCompany = await prisma.company.findUnique({
      where: { id: company.id },
      select: { verificationStatus: true },
    });
    expect(updatedCompany?.verificationStatus).toBe("pending_review");
  });
});
