import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth-cookie";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAuthenticatedUser(request);
  if ("response" in auth) {
    return auth.response;
  }

  const applications = await prisma.jobApplication.findMany({
    where: { candidateId: auth.user.id },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      jobId: true,
      candidateId: true,
      analysisId: true,
      candidateName: true,
      candidateEmail: true,
      cvText: true,
      coverNote: true,
      source: true,
      status: true,
      matchScore: true,
      createdAt: true,
      updatedAt: true,
      job: {
        select: {
          id: true,
          slug: true,
          title: true,
          city: true,
          level: true,
          salaryMin: true,
          salaryMax: true,
          currency: true,
          isActive: true,
          company: {
            select: {
              name: true,
              slug: true,
              logoText: true,
              logoColor: true,
            },
          },
        },
      },
      analysis: {
        select: {
          id: true,
          matchScore: true,
          matchedSkills: true,
          missingSkills: true,
          weakSkills: true,
          createdAt: true,
        },
      },
    },
  });

  return NextResponse.json({ applications }, { status: 200 });
}
