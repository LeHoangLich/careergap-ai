import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, requireSuperAdmin } from "@/lib/auth-cookie";
import { prisma } from "@/lib/db";

const patchUserSchema = z.object({
  action: z.enum(["suspend", "activate", "soft_delete", "set_admin_tier"]),
  reason: z.string().trim().optional(),
  adminTier: z.enum(["super_admin", "moderator"]).optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = patchUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request payload.", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { action, reason, adminTier } = parsed.data;

  const auth =
    action === "soft_delete" || action === "set_admin_tier"
      ? await requireSuperAdmin(request)
      : await requireAdmin(request);
  if ("response" in auth) {
    return auth.response;
  }

  if ((action === "suspend" || action === "soft_delete") && !reason) {
    return NextResponse.json(
      { error: "A non-empty reason is required for this action." },
      { status: 400 },
    );
  }

  if (action === "set_admin_tier" && !adminTier) {
    return NextResponse.json(
      { error: "adminTier is required for set_admin_tier." },
      { status: 400 },
    );
  }

  const { id } = await params;
  const target = await prisma.user.findUnique({
    where: { id },
    select: { id: true, role: true, companyId: true, deletedAt: true },
  });

  if (!target) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  if (target.id === auth.user.id) {
    return NextResponse.json(
      { error: "Cannot perform this action on your own account." },
      { status: 400 },
    );
  }

  if (action === "set_admin_tier" && target.role !== "admin") {
    return NextResponse.json(
      { error: "Can only set adminTier on admin accounts." },
      { status: 400 },
    );
  }

  if (auth.user.adminTier !== "super_admin") {
    if (target.role === "admin") {
      return NextResponse.json(
        { error: "Moderators cannot modify admin accounts." },
        { status: 403 },
      );
    }
    if (action === "activate" && target.deletedAt !== null) {
      return NextResponse.json(
        { error: "Super Admin access required to restore deleted accounts." },
        { status: 403 },
      );
    }
  }

  const user = await prisma.$transaction(async (tx) => {
    const data =
      action === "suspend"
        ? { accountStatus: "suspended", suspendedReason: reason }
        : action === "activate"
          ? { accountStatus: "active", suspendedReason: null, deletedAt: null }
          : action === "soft_delete"
            ? {
                accountStatus: "deleted",
                suspendedReason: reason,
                deletedAt: new Date(),
              }
            : { adminTier };

    const updated = await tx.user.update({
      where: { id: target.id },
      data,
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        adminTier: true,
        accountStatus: true,
        suspendedReason: true,
        deletedAt: true,
      },
    });

    if (
      (action === "suspend" || action === "soft_delete") &&
      target.role === "recruiter" &&
      target.companyId
    ) {
      await tx.job.updateMany({
        where: { companyId: target.companyId, isActive: true },
        data: { isActive: false },
      });
    }

    await tx.adminAuditLog.create({
      data: {
        adminId: auth.user.id,
        action: `user.${action}`,
        targetType: "user",
        targetId: target.id,
        reason: reason ?? null,
      },
    });

    return updated;
  });

  return NextResponse.json({ user });
}
