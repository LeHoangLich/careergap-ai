import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth-cookie";
import { prisma } from "@/lib/db";
import { sendNotificationEmail } from "@/lib/mailer";

const suspendSchema = z.object({
  suspended: z.boolean(),
  reason: z.string().trim().min(3, "Reason is required."),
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
  const parsed = suspendSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid request payload." },
      { status: 400 },
    );
  }

  const { suspended, reason } = parsed.data;
  const { id } = await context.params;
  const recruiter = await prisma.user.findUnique({
    where: { id: id.trim(), role: "recruiter" },
    select: {
      id: true,
      email: true,
      name: true,
      companyId: true,
    },
  });

  if (!recruiter) {
    return NextResponse.json(
      { error: "Recruiter not found." },
      { status: 404 },
    );
  }

  const updatedUser = await prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: recruiter.id },
      data: {
        accountStatus: suspended ? "suspended" : "active",
        suspendedReason: suspended ? reason : null,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        accountStatus: true,
        suspendedReason: true,
        companyId: true,
      },
    });

    if (suspended && recruiter.companyId) {
      await tx.job.updateMany({
        where: { companyId: recruiter.companyId, isActive: true },
        data: { isActive: false },
      });
    }

    await tx.adminAuditLog.create({
      data: {
        adminId: auth.user.id,
        action: suspended ? "recruiter_suspended" : "recruiter_reactivated",
        targetType: "User",
        targetId: recruiter.id,
        reason,
        metadataJson: JSON.stringify({ companyId: recruiter.companyId }),
      },
    });

    return user;
  });

  await sendNotificationEmail({
    to: recruiter.email,
    subject: suspended
      ? "[CareerGap AI] Recruiter account suspended"
      : "[CareerGap AI] Recruiter account reactivated",
    text: suspended
      ? `Hello ${recruiter.name},\n\nYour recruiter account has been suspended.\nReason: ${reason}`
      : `Hello ${recruiter.name},\n\nYour recruiter account has been reactivated.\nNote: ${reason}`,
  });

  return NextResponse.json({ recruiter: updatedUser });
}
