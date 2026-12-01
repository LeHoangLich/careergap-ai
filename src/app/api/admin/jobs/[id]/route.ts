import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth-cookie";
import { parseJsonArray, prisma } from "@/lib/db";

const moderationSchema = z.object({
  decision: z.enum(["approve", "reject", "remove"]),
  reason: z.string().trim().optional(),
});

const DECISION_TO_STATUS = {
  approve: "approved",
  reject: "rejected",
  remove: "removed",
} as const;

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request);
  if ("response" in auth) {
    return auth.response;
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = moderationSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid request payload." },
      { status: 400 },
    );
  }

  const { decision, reason } = parsed.data;
  if ((decision === "reject" || decision === "remove") && !reason) {
    return NextResponse.json(
      { error: "Moderation reason is required for reject or remove." },
      { status: 400 },
    );
  }

  const { id } = await context.params;
  const existing = await prisma.job.findUnique({
    where: { id: id.trim() },
    select: { id: true },
  });

  if (!existing) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 });
  }

  const moderationStatus = DECISION_TO_STATUS[decision];
  const moderationReason = decision === "approve" ? null : (reason ?? null);

  const updatedJob = await prisma.$transaction(async (tx) => {
    const job = await tx.job.update({
      where: { id: existing.id },
      data: {
        moderationStatus,
        moderationReason,
        ...(decision === "reject" || decision === "remove"
          ? { isActive: false }
          : {}),
      },
    });

    await tx.adminAuditLog.create({
      data: {
        adminId: auth.user.id,
        action: `job.${decision}`,
        targetType: "job",
        targetId: job.id,
        reason: moderationReason,
      },
    });

    return job;
  });

  return NextResponse.json(
    {
      job: {
        ...updatedJob,
        skills: parseJsonArray(updatedJob.skills),
        flaggedKeywords: parseJsonArray(updatedJob.flaggedKeywords),
      },
    },
    { status: 200 },
  );
}
