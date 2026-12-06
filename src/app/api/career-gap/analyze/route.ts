import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { buildSessionCookieOptions } from "@/lib/auth";
import {
  getAuthenticatedUser,
  readAnonSessionId,
  readCookieFromRequest,
} from "@/lib/auth-cookie";
import { parseJson, parseJsonArray, prisma } from "@/lib/db";
import {
  analyzeCareerGap,
  extractSkillsFromText,
  GapValidationError,
  resolveActiveAiProvider,
  sanitizeResourceUrl,
  validateGapInput,
  type GapAiProvider,
  type RoadmapMilestone,
} from "@/lib/gap-analyzer";
import {
  ANON_SESSION_COOKIE,
  LOCALE_COOKIE,
  parseLocaleCookie,
  type Locale,
} from "@/lib/i18n";
import {
  computeAnalysisInputHash,
  consumeAnalyzeRateLimit,
  extractClientIp,
  getAnalyzeRateLimitStatus,
} from "@/lib/rate-limit";
import {
  loadSkillRubric,
  normalizeCareerLevel,
  resolveRoleFamily,
} from "@/lib/rubric";
import type { ParsedCvProfile } from "@/lib/cv-parser";
import {
  normalizeRoadmapContext,
  parseRoadmapContextJson,
  type RoadmapContext,
} from "@/lib/roadmap-context";
import type { SkillAssessment } from "@/lib/scoring-engine";

export const maxDuration = 60;

const CACHE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

interface AnalyzeRequestBody {
  jobId?: string;
  jobSlug?: string;
  targetRole?: string;
  targetLevel?: string;
  cvText?: string;
  parsedCv?: ParsedCvProfile | null;
  jdText?: string;
  currentSkills?: string[];
  requiredSkills?: string[];
  mustHaveSkills?: string[];
  niceToHaveSkills?: string[];
  minYearsExperience?: number | null;
  roadmapContext?: Partial<RoadmapContext> | null;
  locale?: Locale;
}

function isValidParsedCv(value: unknown): value is ParsedCvProfile {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.totalYearsExperience === "number" &&
    Number.isFinite(candidate.totalYearsExperience) &&
    typeof candidate.summary === "string" &&
    Array.isArray(candidate.skills) &&
    Array.isArray(candidate.experiences) &&
    Array.isArray(candidate.projects)
  );
}

function parseCachedAnalysisPayload(
  record: {
    id: string;
    targetRole: string;
    targetLevel: string | null;
    cvText: string;
    currentSkills: string;
    matchScore: number;
    matchedSkills: string;
    missingSkills: string;
    weakSkills: string;
    skillAssessments: string;
    summary: string;
    roadmap: string;
    roadmapContext: string;
    completedActions: string;
    provider: string;
    jobId: string | null;
    createdAt: Date;
  },
  job: {
    id: string;
    title: string;
    slug: string;
    company: { name: string };
  } | null,
) {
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
    currentSkills: parseJsonArray(record.currentSkills),
    targetRole: record.targetRole,
    targetLevel: record.targetLevel,
    jobId: job?.id ?? record.jobId ?? null,
    job: job
      ? {
          title: job.title,
          slug: job.slug,
          company: { name: job.company.name },
        }
      : null,
    createdAt: record.createdAt,
    cached: true as const,
  };
}

function attachAnonCookieIfNeeded(
  response: NextResponse,
  anonSessionId: string | null,
): NextResponse {
  if (anonSessionId) {
    response.cookies.set(
      ANON_SESSION_COOKIE,
      anonSessionId,
      buildSessionCookieOptions(),
    );
  }
  return response;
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
  if (cvText.length > 20000) {
    return NextResponse.json(
      { error: "CV text must be at most 20000 characters." },
      { status: 400 },
    );
  }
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

  const jdText = typeof body.jdText === "string" ? body.jdText.trim() : "";
  if (jdText.length > 15000) {
    return NextResponse.json(
      { error: "Job description must be at most 15000 characters." },
      { status: 400 },
    );
  }
  const mustHaveSkills = Array.isArray(body.mustHaveSkills)
    ? body.mustHaveSkills
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean)
    : [];
  const niceToHaveSkills = Array.isArray(body.niceToHaveSkills)
    ? body.niceToHaveSkills
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean)
    : [];
  const minYearsExperience =
    typeof body.minYearsExperience === "number" &&
    Number.isFinite(body.minYearsExperience)
      ? body.minYearsExperience
      : null;
  const normalizedLevel = normalizeCareerLevel(body.targetLevel ?? job?.level);
  const normalizedRoadmapContext = body.roadmapContext
    ? normalizeRoadmapContext(body.roadmapContext)
    : null;
  const parsedCv = isValidParsedCv(body.parsedCv) ? body.parsedCv : null;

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
    const parsedCvKey = parsedCv
      ? JSON.stringify({
          y: parsedCv.totalYearsExperience,
          s: [...parsedCv.skills].map((s) => s.trim().toLowerCase()).sort(),
        })
      : null;

    const activeProvider = resolveActiveAiProvider();
    const inputHash = computeAnalysisInputHash({
      cvText,
      targetRole,
      jobSlug: job?.slug ?? null,
      jobLevel: normalizedLevel,
      jdText,
      currentSkills,
      requiredSkills,
      mustHaveSkills,
      niceToHaveSkills,
      minYearsExperience,
      parsedCvKey,
      roadmapContext: normalizedRoadmapContext,
      locale,
      provider: activeProvider,
    });
    const sevenDaysAgo = new Date(Date.now() - CACHE_WINDOW_MS);

    const [ownCached, sharedCached] = await Promise.all([
      prisma.careerGapAnalysis.findFirst({
        where: user
          ? {
              inputHash,
              provider: activeProvider,
              userId: user.id,
              createdAt: { gte: sevenDaysAgo },
            }
          : {
              inputHash,
              provider: activeProvider,
              userId: null,
              sessionId: anonSessionId,
              createdAt: { gte: sevenDaysAgo },
            },
        orderBy: { createdAt: "desc" },
      }),
      prisma.careerGapAnalysis.findFirst({
        where: {
          inputHash,
          provider: activeProvider,
          createdAt: { gte: sevenDaysAgo },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const clientIp = extractClientIp(request);

    if (ownCached) {
      const rate = await getAnalyzeRateLimitStatus({
        userId: user?.id ?? null,
        ip: clientIp,
      });
      return attachAnonCookieIfNeeded(
        NextResponse.json(
          {
            analysis: parseCachedAnalysisPayload(ownCached, job),
            rateLimit: {
              limit: rate.limit,
              remaining: rate.remaining,
              retryAfterSeconds: rate.retryAfterSeconds,
            },
          },
          { status: 200 },
        ),
        anonSessionId,
      );
    }

    if (sharedCached) {
      const [rate, cloned] = await Promise.all([
        getAnalyzeRateLimitStatus({
          userId: user?.id ?? null,
          ip: clientIp,
        }),
        prisma.careerGapAnalysis.create({
          data: {
            userId: user?.id ?? null,
            sessionId: anonSessionId,
            jobId: job?.id ?? null,
            targetRole,
            targetLevel: normalizedLevel,
            cvText,
            jdText,
            roadmapContext: normalizedRoadmapContext
              ? JSON.stringify(normalizedRoadmapContext)
              : "",
            currentSkills: sharedCached.currentSkills,
            matchScore: sharedCached.matchScore,
            matchedSkills: sharedCached.matchedSkills,
            missingSkills: sharedCached.missingSkills,
            weakSkills: sharedCached.weakSkills,
            skillAssessments: sharedCached.skillAssessments,
            summary: sharedCached.summary,
            roadmap: sharedCached.roadmap,
            provider: sharedCached.provider,
            inputHash,
          },
        }),
      ]);

      return attachAnonCookieIfNeeded(
        NextResponse.json(
          {
            analysis: parseCachedAnalysisPayload(cloned, job),
            rateLimit: {
              limit: rate.limit,
              remaining: rate.remaining,
              retryAfterSeconds: rate.retryAfterSeconds,
            },
          },
          { status: 200 },
        ),
        anonSessionId,
      );
    }

    const rate = await consumeAnalyzeRateLimit({
      userId: user?.id ?? null,
      ip: clientIp,
    });

    if (!rate.allowed) {
      return NextResponse.json(
        {
          error:
            locale === "vi"
              ? `Bạn đã đạt giới hạn ${rate.limit} lượt phân tích mỗi ngày. Vui lòng thử lại sau.`
              : `Daily analysis limit (${rate.limit}) reached. Please try again later.`,
          retryAfterSeconds: rate.retryAfterSeconds,
          limit: rate.limit,
          remaining: 0,
          rateLimit: {
            limit: rate.limit,
            remaining: 0,
            retryAfterSeconds: rate.retryAfterSeconds,
          },
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(rate.retryAfterSeconds),
          },
        },
      );
    }

    const rubric = await loadSkillRubric(
      resolveRoleFamily(targetRole, [...mustHaveSkills, ...requiredSkills]),
      normalizedLevel,
    );

    const result = await analyzeCareerGap({
      cvText,
      parsedCv,
      currentSkills,
      targetRole,
      requiredSkills,
      mustHaveSkills,
      niceToHaveSkills,
      minYearsExperience,
      rubric,
      roadmapContext: normalizedRoadmapContext,
      jobLevel: normalizedLevel,
      jobDescription: jdText || job?.description,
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
        targetLevel: normalizedLevel,
        cvText,
        jdText,
        roadmapContext: normalizedRoadmapContext
          ? JSON.stringify(normalizedRoadmapContext)
          : "",
        currentSkills: JSON.stringify(persistedCurrentSkills),
        matchScore: result.matchScore,
        matchedSkills: JSON.stringify(result.matchedSkills),
        missingSkills: JSON.stringify(result.missingSkills),
        weakSkills: JSON.stringify(result.weakSkills),
        skillAssessments: JSON.stringify(result.skillAssessments),
        summary: result.summary,
        roadmap: JSON.stringify(result.roadmap),
        provider: result.provider,
        inputHash: result.fallbackReason === "provider_error" ? null : inputHash,
      },
    });

    const response = NextResponse.json(
      {
        analysis: {
          id: created.id,
          ...result,
          skillAssessments: result.skillAssessments,
          totalGapHours: result.totalGapHours,
          summary: result.summary,
          roadmap: result.roadmap,
          roadmapContext: normalizedRoadmapContext,
          completedActions: [] as string[],
          provider: result.provider,
          fallbackReason: result.fallbackReason ?? null,
          currentSkills: persistedCurrentSkills,
          targetRole: created.targetRole,
          targetLevel: created.targetLevel,
          jobId: job?.id ?? null,
          job: job
            ? {
                title: job.title,
                slug: job.slug,
                company: { name: job.company.name },
              }
            : null,
          createdAt: created.createdAt,
          cached: false,
        },
        rateLimit: {
          limit: rate.limit,
          remaining: rate.remaining,
          retryAfterSeconds: rate.retryAfterSeconds,
        },
      },
      { status: 200 },
    );

    return attachAnonCookieIfNeeded(response, anonSessionId);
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
