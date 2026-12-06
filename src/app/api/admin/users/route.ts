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

  const rawPage = Number.parseInt(searchParams.get("page") ?? "1", 10);
  const rawLimit = Number.parseInt(searchParams.get("limit") ?? "50", 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 50;
  const skip = (page - 1) * limit;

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

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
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
    }),
    prisma.user.count({ where }),
  ]);

  return NextResponse.json({
    users,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}
