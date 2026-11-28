import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { parseJson, parseJsonArray, prisma } from "@/lib/db";
import {
  extractSkillsFromText,
  type RoadmapMilestone,
} from "@/lib/gap-analyzer";
import { AUTH_COOKIE } from "@/lib/i18n";

export const dynamic = "force-dynamic";

async function readAuthCookie(request?: Request): Promise<string | undefined> {
  try {
    const store = await cookies();
    const value = store.get(AUTH_COOKIE)?.value;
    if (value) {
      return decodeURIComponent(value);
    }
  } catch {
    // Called outside Next.js request AsyncLocalStorage (e.g., direct test invocation)
  }

  const cookieHeader = request?.headers?.get("cookie");
  if (!cookieHeader) {
    return undefined;
  }

  for (const part of cookieHeader.split(";")) {
    const [rawKey, ...rest] = part.trim().split("=");
    if (rawKey === AUTH_COOKIE && rest.length > 0) {
      return decodeURIComponent(rest.join("=").trim());
    }
  }

  return undefined;
}

export async function GET(request?: Request) {
  const authCookieValue = await readAuthCookie(request);
  const user = authCookieValue
    ? await prisma.user.findFirst({
        where: {
          OR: [{ email: authCookieValue }, { id: authCookieValue }],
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
    roadmap: parseJson<RoadmapMilestone[]>(record.roadmap, []),
    provider: record.provider as "gemini" | "openai" | "mock",
    createdAt: record.createdAt,
    job: record.job,
  }));

  return NextResponse.json({ history }, { status: 200 });
}
