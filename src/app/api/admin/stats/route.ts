import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth-cookie";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if ("response" in auth) {
    return auth.response;
  }

  const [
    totalUsers,
    suspendedUsers,
    verifiedCompanies,
    pendingCompanies,
    pendingJobs,
    flaggedJobs,
    pendingReports,
    totalApplications,
  ] = await Promise.all([
    prisma.user.count({ where: { deletedAt: null } }),
    prisma.user.count({ where: { deletedAt: null, accountStatus: "suspended" } }),
    prisma.company.count({ where: { verificationStatus: "verified" } }),
    prisma.company.count({ where: { verificationStatus: "pending_review" } }),
    prisma.job.count({ where: { moderationStatus: "pending_moderation" } }),
    prisma.job.count({ where: { NOT: { flaggedKeywords: "[]" } } }),
    prisma.jobReport.count({ where: { status: "pending" } }),
    prisma.jobApplication.count(),
  ]);

  return NextResponse.json(
    {
      stats: {
        totalUsers,
        suspendedUsers,
        verifiedCompanies,
        pendingCompanies,
        pendingJobs,
        flaggedJobs,
        pendingReports,
        totalApplications,
      },
    },
    { status: 200 },
  );
}
