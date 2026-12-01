import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { requireAdmin } from "@/lib/auth-cookie";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

const ALLOWED_ROLES = new Set(["candidate", "recruiter", "admin"]);
const ALLOWED_STATUSES = new Set([
  "registered",
  "email_verified",
  "active",
  "suspended",
  "deleted",
]);

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if ("response" in auth) {
    return auth.response;
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() ?? "";
  const role = searchParams.get("role")?.trim() ?? "";
  const status = searchParams.get("status")?.trim() ?? "";

  const where: Prisma.UserWhereInput = {
    deletedAt: status === "deleted" ? { not: null } : null,
  };

  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
    ];
  }

  if (role && ALLOWED_ROLES.has(role)) {
    where.role = role;
  }

  if (status && status !== "deleted" && ALLOWED_STATUSES.has(status)) {
    where.accountStatus = status;
  }

  const users = await prisma.user.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      adminTier: true,
      phone: true,
      accountStatus: true,
      suspendedReason: true,
      warningCount: true,
      deletedAt: true,
      createdAt: true,
      company: {
        select: {
          id: true,
          name: true,
          verificationStatus: true,
        },
      },
    },
  });

  return NextResponse.json({ users });
}
