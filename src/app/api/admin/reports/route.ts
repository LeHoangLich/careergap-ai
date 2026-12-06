import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth-cookie";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if ("response" in auth) {
    return auth.response;
  }

  const { searchParams } = new URL(request.url);
  const rawPage = Number.parseInt(searchParams.get("page") ?? "1", 10);
  const rawLimit = Number.parseInt(searchParams.get("limit") ?? "50", 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 50;
  const skip = (page - 1) * limit;

  const [reports, total] = await Promise.all([
    prisma.jobReport.findMany({
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
      include: {
        job: {
          select: {
            id: true,
            slug: true,
            title: true,
            isActive: true,
            moderationStatus: true,
            company: {
              select: {
                id: true,
                name: true,
                ownerId: true,
              },
            },
            _count: {
              select: { reports: true },
            },
          },
        },
        reporter: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    }),
    prisma.jobReport.count(),
  ]);

  return NextResponse.json(
    {
      reports,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    },
    { status: 200 },
  );
}
