import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { buildSessionCookieOptions } from "@/lib/auth";
import {
  getAuthenticatedUser,
  readAnonSessionId,
  readCookieFromRequest,
} from "@/lib/auth-cookie";
import { parseJsonArray, prisma } from "@/lib/db";
import {
  analyzeCareerGap,
  GapValidationError,
  validateGapInput,
} from "@/lib/gap-analyzer";
import {
  ANON_SESSION_COOKIE,
  LOCALE_COOKIE,
  parseLocaleCookie,
  type Locale,
} from "@/lib/i18n";

export const maxDuration = 60;

interface AnalyzeRequestBody {
  jobId?: string;
  jobSlug?: string;
  targetRole?: string;
  cvText?: string;
  currentSkills?: string[];
  requiredSkills?: string[];
  locale?: Locale;
}

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 },
    );
  }

  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return NextResponse.json(
      { error: "Request body must be a JSON object." },
      { status: 400 },
    );
  }

  const body = rawBody as AnalyzeRequestBody;

  const jobIdentifier =
    (typeof body.jobId === "string" && body.jobId.trim()) ||
    (typeof body.jobSlug === "string" && body.jobSlug.trim()) ||
    undefined;

  const job = jobIdentifier
    ? await prisma.job.findFirst({
        where: {
          OR: [{ id: jobIdentifier }, { slug: jobIdentifier }],
        },
        include: {
          company: true,
        },
      })
    : null;

  const targetRole =
    typeof body.targetRole === "string" && body.targetRole.trim().length > 0
      ? body.targetRole.trim()
      : (job?.title ?? "");

  const cvText = typeof body.cvText === "string" ? body.cvText : "";
  const currentSkills = Array.isArray(body.currentSkills)
    ? body.currentSkills
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean)
    : [];

  const validation = validateGapInput({
    targetRole,
    cvText,
    currentSkills,
  });

  if (!validation.valid) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const requiredSkills = job
    ? parseJsonArray(job.skills)
    : Array.isArray(body.requiredSkills)
      ? body.requiredSkills
          .filter((item): item is string => typeof item === "string")
          .map((item) => item.trim())
          .filter(Boolean)
      : [];

  const localeCookie =
    (await readCookieFromRequest(LOCALE_COOKIE, request)) ?? undefined;
  const locale: Locale =
    body.locale === "vi" || body.locale === "en"
      ? body.locale
      : parseLocaleCookie(localeCookie);

  const user = await getAuthenticatedUser(request);
  const anonSessionId = user
    ? null
    : ((await readAnonSessionId(request)) ?? randomUUID());

  try {
    const result = await analyzeCareerGap({
      cvText,
      currentSkills,
      targetRole,
      requiredSkills,
      jobLevel: job?.level,
      jobDescription: job?.description,
      locale,
    });

    const persistedCurrentSkills =
      currentSkills.length > 0 ? currentSkills : result.extractedCvSkills;

    const created = await prisma.careerGapAnalysis.create({
      data: {
        userId: user?.id ?? null,
        sessionId: anonSessionId,
        jobId: job?.id ?? null,
        targetRole,
        cvText,
        currentSkills: JSON.stringify(persistedCurrentSkills),
        matchScore: result.matchScore,
        matchedSkills: JSON.stringify(result.matchedSkills),
        missingSkills: JSON.stringify(result.missingSkills),
        weakSkills: JSON.stringify(result.weakSkills),
        summary: result.summary,
        roadmap: JSON.stringify(result.roadmap),
        provider: result.provider,
      },
    });

    const response = NextResponse.json(
      {
        analysis: {
          id: created.id,
          ...result,
          summary: result.summary,
          roadmap: result.roadmap,
          completedActions: [] as string[],
          provider: result.provider,
          currentSkills: persistedCurrentSkills,
          targetRole: created.targetRole,
          jobId: job?.id ?? null,
          job: job
            ? {
                title: job.title,
                slug: job.slug,
                company: { name: job.company.name },
              }
            : null,
          createdAt: created.createdAt,
        },
      },
      { status: 200 },
    );

    if (anonSessionId) {
      response.cookies.set(
        ANON_SESSION_COOKIE,
        anonSessionId,
        buildSessionCookieOptions(),
      );
    }

    return response;
  } catch (error) {
    if (error instanceof GapValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }

    return NextResponse.json(
      { error: "Failed to analyze career gap." },
      { status: 500 },
    );
  }
}
