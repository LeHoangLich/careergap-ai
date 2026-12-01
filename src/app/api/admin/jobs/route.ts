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
  const where =
    status && ALLOWED_STATUSES.has(status)
      ? { moderationStatus: status }
      : undefined;

  const jobs = await prisma.job.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 50,
    include: {
      company: {
        select: {
          id: true,
          name: true,
          verificationStatus: true,
        },
      },
    },
  });

  return NextResponse.json(
    {
      jobs: jobs.map((job) => ({
        ...job,
        skills: parseJsonArray(job.skills),
        flaggedKeywords: parseJsonArray(job.flaggedKeywords),
      })),
    },
    { status: 200 },
  );
}
