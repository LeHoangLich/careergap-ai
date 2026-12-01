import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth-cookie";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if ("response" in auth) {
    return auth.response;
  }

  const reports = await prisma.jobReport.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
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
  });

  return NextResponse.json({ reports }, { status: 200 });
}
