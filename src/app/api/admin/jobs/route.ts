import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth-cookie";
import { parseJsonArray, prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

const ALLOWED_STATUSES = new Set([
  "pending_moderation",
  "approved",
  "rejected",
  "removed",
]);

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if ("response" in auth) {
    return auth.response;
  }

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status")?.trim();
  const rawPage = Number.parseInt(searchParams.get("page") ?? "1", 10);
  const rawLimit = Number.parseInt(searchParams.get("limit") ?? "50", 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 50;
  const skip = (page - 1) * limit;

  const where =
    status && ALLOWED_STATUSES.has(status)
      ? { moderationStatus: status }
      : undefined;

  const [jobs, total] = await Promise.all([
    prisma.job.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
      include: {
        company: {
          select: {
            id: true,
            name: true,
            verificationStatus: true,
          },
        },
      },
    }),
    prisma.job.count({ where }),
  ]);

  return NextResponse.json(
    {
      jobs: jobs.map((job) => ({
        ...job,
        skills: parseJsonArray(job.skills),
        flaggedKeywords: parseJsonArray(job.flaggedKeywords),
      })),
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
