import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth-cookie";
import { prisma } from "@/lib/db";
import { sendNotificationEmail } from "@/lib/mailer";

const decisionSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  reason: z.string().trim().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request);
  if ("response" in auth) {
    return auth.response;
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = decisionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid request payload." },
      { status: 400 },
    );
  }

  const { decision, reason } = parsed.data;
  if (decision === "reject" && !reason) {
    return NextResponse.json(
      { error: "Rejection reason is required." },
      { status: 400 },
    );
  }

  const { id } = await context.params;
  const verification = await prisma.companyVerificationRequest.findUnique({
    where: { id: id.trim() },
    include: {
      company: true,
      submittedBy: {
        select: { id: true, email: true, name: true },
      },
    },
  });

  if (!verification) {
    return NextResponse.json(
      { error: "Verification request not found." },
      { status: 404 },
    );
  }

  if (verification.status !== "pending_review") {
    return NextResponse.json(
      { error: "Verification request has already been reviewed." },
      { status: 409 },
    );
  }

  const isApprove = decision === "approve";
  const nextRejectionReason = isApprove ? null : (reason ?? null);

  const updatedVerification = await prisma.$transaction(async (tx) => {
    const updated = await tx.companyVerificationRequest.update({
      where: { id: verification.id },
      data: {
        status: isApprove ? "approved" : "rejected",
        rejectionReason: nextRejectionReason,
        reviewedById: auth.user.id,
        reviewedAt: new Date(),
      },
      select: {
        id: true,
        companyId: true,
        submittedById: true,
        documentName: true,
        documentMime: true,
        status: true,
        rejectionReason: true,
        reviewedById: true,
        reviewedAt: true,
        createdAt: true,
      },
    });

    await tx.company.update({
      where: { id: verification.companyId },
      data: {
        verificationStatus: isApprove ? "verified" : "rejected",
        rejectionReason: nextRejectionReason,
      },
    });

    if (isApprove && verification.company.ownerId) {
      await tx.user.updateMany({
        where: {
          id: verification.company.ownerId,
          deletedAt: null,
          accountStatus: { not: "suspended" },
        },
        data: { accountStatus: "active" },
      });
    }

    await tx.adminAuditLog.create({
      data: {
        adminId: auth.user.id,
        action: isApprove
          ? "company_verification_approved"
          : "company_verification_rejected",
        targetType: "CompanyVerificationRequest",
        targetId: verification.id,
        reason: reason ?? null,
        metadataJson: JSON.stringify({
          companyId: verification.companyId,
          taxCode: verification.company.taxCode,
        }),
      },
    });

    return updated;
  });

  await sendNotificationEmail({
    to: verification.submittedBy.email,
    subject: isApprove
      ? `[CareerGap AI] Company verified: ${verification.company.name}`
      : `[CareerGap AI] Company verification rejected: ${verification.company.name}`,
    text: isApprove
      ? `Hello ${verification.submittedBy.name},\n\nYour company "${verification.company.name}" has been verified. You can now publish jobs on CareerGap AI.`
      : `Hello ${verification.submittedBy.name},\n\nYour company verification for "${verification.company.name}" was rejected.\nReason: ${reason}\n\nPlease update your document and resubmit in the Recruiter Portal.`,
  });

  return NextResponse.json({ verification: updatedVerification });
}
