import { NextResponse } from "next/server";
import { readAuthCookieFromRequest } from "@/lib/auth-cookie";
import { parseJson, parseJsonArray, prisma } from "@/lib/db";
import {
  extractSkillsFromText,
  sanitizeResourceUrl,
  type GapAiProvider,
  type RoadmapMilestone,
} from "@/lib/gap-analyzer";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const authCookieValue = (await readAuthCookieFromRequest(request))?.trim();
  const user = authCookieValue
    ? await prisma.user.findFirst({
        where: {
          OR: [
            { email: authCookieValue.toLowerCase() },
            { id: authCookieValue },
          ],
        },
      })
    : null;

  const records = await prisma.careerGapAnalysis.findMany({
    where: user ? { userId: user.id } : undefined,
    orderBy: { createdAt: "desc" },
    take: 10,
    include: {
      job: {
        select: {
          title: true,
          slug: true,
          company: {
            select: {
              name: true,
            },
          },
        },
      },
    },
  });

  const history = records.map((record) => ({
    id: record.id,
    userId: record.userId,
    jobId: record.jobId,
    targetRole: record.targetRole,
    cvText: record.cvText,
    currentSkills: parseJsonArray(record.currentSkills),
    matchScore: record.matchScore,
    matchedSkills: parseJsonArray(record.matchedSkills),
    missingSkills: parseJsonArray(record.missingSkills),
    weakSkills: parseJsonArray(record.weakSkills),
    extractedCvSkills: extractSkillsFromText(record.cvText),
    summary: record.summary,
    roadmap: parseJson<RoadmapMilestone[]>(record.roadmap, []).map(
      (milestone) => ({
        ...milestone,
        resources: Array.isArray(milestone.resources)
          ? milestone.resources.map((res) => ({
              ...res,
              url: sanitizeResourceUrl(res.url),
            }))
          : [],
      }),
    ),
    provider: record.provider as GapAiProvider,
    createdAt: record.createdAt,
    job: record.job,
  }));

  return NextResponse.json({ history }, { status: 200 });
}
