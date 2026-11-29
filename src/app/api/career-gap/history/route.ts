import { NextResponse } from "next/server";
import { getAuthenticatedUser, readAnonSessionId } from "@/lib/auth-cookie";
import { parseJson, parseJsonArray, prisma } from "@/lib/db";
import {
  extractSkillsFromText,
  sanitizeResourceUrl,
  type GapAiProvider,
  type RoadmapMilestone,
} from "@/lib/gap-analyzer";
import { extractClientIp, getAnalyzeRateLimitStatus } from "@/lib/rate-limit";
import { parseRoadmapContextJson } from "@/lib/roadmap-context";
import type { SkillAssessment } from "@/lib/scoring-engine";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await getAuthenticatedUser(request);
  const anonSessionId = user ? null : await readAnonSessionId(request);
  const rateLimit = await getAnalyzeRateLimitStatus({
    userId: user?.id ?? null,
    ip: extractClientIp(request),
  });

  if (!user && !anonSessionId) {
    return NextResponse.json({ history: [], rateLimit }, { status: 200 });
  }

  const records = await prisma.careerGapAnalysis.findMany({
    where: user
      ? { userId: user.id }
      : { userId: null, sessionId: anonSessionId },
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

  const history = records.map((record) => {
    const skillAssessments = parseJson<SkillAssessment[]>(
      record.skillAssessments,
      [],
    );
    const roadmap = parseJson<RoadmapMilestone[]>(record.roadmap, []).map(
      (milestone) => ({
        ...milestone,
        resources: Array.isArray(milestone.resources)
          ? milestone.resources.map((res) => ({
              ...res,
              url: sanitizeResourceUrl(res.url),
            }))
          : [],
      }),
    );
    const totalGapHours =
      skillAssessments.length > 0
        ? skillAssessments.reduce(
            (sum, item) => sum + (Number(item.estimatedGapHours) || 0),
            0,
          )
        : roadmap.reduce(
            (sum, item) => sum + (Number(item.estimatedHours) || 0),
            0,
          );

    return {
      id: record.id,
      userId: record.userId,
      jobId: record.jobId,
      targetRole: record.targetRole,
      targetLevel: record.targetLevel,
      cvText: record.cvText,
      jdText: record.jdText,
      currentSkills: parseJsonArray(record.currentSkills),
      matchScore: record.matchScore,
      matchedSkills: parseJsonArray(record.matchedSkills),
      missingSkills: parseJsonArray(record.missingSkills),
      weakSkills: parseJsonArray(record.weakSkills),
      skillAssessments,
      totalGapHours,
      extractedCvSkills: extractSkillsFromText(record.cvText),
      summary: record.summary,
      roadmap,
      roadmapContext: parseRoadmapContextJson(record.roadmapContext),
      completedActions: parseJsonArray(record.completedActions),
      provider: record.provider as GapAiProvider,
      createdAt: record.createdAt,
      job: record.job,
    };
  });

  return NextResponse.json({ history, rateLimit }, { status: 200 });
}
