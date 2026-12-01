import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth-cookie";
import { prisma } from "@/lib/db";

const patchReportSchema = z.object({
  action: z.enum(["dismiss", "remove_job", "warn_recruiter", "suspend_recruiter"]),
  resolutionNote: z.string().trim().min(2, "Resolution note is required."),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request);
  if ("response" in auth) {
    return auth.response;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = patchReportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request payload.", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { id } = await params;
  const { action, resolutionNote } = parsed.data;

  const existing = await prisma.jobReport.findUnique({
    where: { id },
    include: {
      job: {
        select: {
          id: true,
          companyId: true,
          company: {
            select: {
              ownerId: true,
            },
          },
        },
      },
    },
  });

  if (!existing) {
    return NextResponse.json({ error: "Report not found." }, { status: 404 });
  }

  if (existing.status !== "pending") {
    return NextResponse.json(
      { error: "Report has already been resolved." },
      { status: 409 },
    );
  }

  if (
    (action === "warn_recruiter" || action === "suspend_recruiter") &&
    !existing.job.company.ownerId
  ) {
    return NextResponse.json(
      { error: "This company has no assigned recruiter owner." },
      { status: 400 },
    );
  }

  const report = await prisma.$transaction(async (tx) => {
    const updated = await tx.jobReport.update({
      where: { id },
      data: {
        status: action === "dismiss" ? "dismissed" : "action_taken",
        resolutionNote,
        reviewedById: auth.user.id,
      },
    });

    if (action === "remove_job") {
      await tx.job.update({
        where: { id: existing.job.id },
        data: {
          isActive: false,
          moderationStatus: "removed",
          moderationReason: resolutionNote,
        },
      });
    } else if (action === "warn_recruiter" && existing.job.company.ownerId) {
      await tx.user.update({
        where: { id: existing.job.company.ownerId },
        data: {
          warningCount: { increment: 1 },
        },
      });
    } else if (action === "suspend_recruiter" && existing.job.company.ownerId) {
      await tx.user.update({
        where: { id: existing.job.company.ownerId },
        data: {
          accountStatus: "suspended",
          suspendedReason: resolutionNote,
        },
      });
      await tx.job.updateMany({
        where: {
          companyId: existing.job.companyId,
          isActive: true,
        },
        data: {
          isActive: false,
        },
      });
    }

    await tx.adminAuditLog.create({
      data: {
        adminId: auth.user.id,
        action: `report_${action}`,
        targetType: "JobReport",
        targetId: existing.id,
        reason: resolutionNote,
      },
    });

    return updated;
  });

  return NextResponse.json({ report }, { status: 200 });
}
