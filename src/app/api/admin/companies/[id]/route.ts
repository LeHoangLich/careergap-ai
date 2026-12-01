import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdmin } from "@/lib/auth-cookie";
import { prisma } from "@/lib/db";

const patchCompanySchema = z.object({
  verificationStatus: z.enum(["verified", "unverified"]).optional(),
  name: z.string().trim().min(1).optional(),
  city: z.string().trim().min(1).optional(),
  reason: z.string().trim().optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireSuperAdmin(request);
  if ("response" in auth) {
    return auth.response;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = patchCompanySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request payload.", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { verificationStatus, name, city, reason } = parsed.data;

  if (verificationStatus !== undefined && !reason) {
    return NextResponse.json(
      { error: "A non-empty reason is required when changing verificationStatus." },
      { status: 400 },
    );
  }

  const { id } = await params;
  const existing = await prisma.company.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!existing) {
    return NextResponse.json({ error: "Company not found." }, { status: 404 });
  }

  const company = await prisma.$transaction(async (tx) => {
    const updated = await tx.company.update({
      where: { id },
      data: {
        ...(verificationStatus !== undefined ? { verificationStatus } : {}),
        ...(name !== undefined ? { name } : {}),
        ...(city !== undefined ? { city } : {}),
      },
    });

    await tx.adminAuditLog.create({
      data: {
        adminId: auth.user.id,
        action: verificationStatus
          ? `company.${verificationStatus}`
          : "company.update",
        targetType: "company",
        targetId: id,
        reason: reason ?? null,
      },
    });

    return updated;
  });

  return NextResponse.json({ company });
}
