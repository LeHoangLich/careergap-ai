import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { parseJsonArray, prisma } from "@/lib/db";
import {
  analyzeCareerGap,
  GapValidationError,
  validateGapInput,
} from "@/lib/gap-analyzer";
import {
  AUTH_COOKIE,
  LOCALE_COOKIE,
  parseLocaleCookie,
  type Locale,
} from "@/lib/i18n";

interface AnalyzeRequestBody {
  jobId?: string;
  jobSlug?: string;
  targetRole?: string;
  cvText?: string;
  currentSkills?: string[];
  requiredSkills?: string[];
  locale?: Locale;
}

async function readCookieSafe(
  name: string,
  request: Request,
): Promise<string | undefined> {
  try {
    const store = await cookies();
    const value = store.get(name)?.value;
    if (value) {
      return decodeURIComponent(value);
    }
  } catch {
    // Called outside Next.js request AsyncLocalStorage (e.g., direct test invocation)
  }

  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) {
    return undefined;
  }

  for (const part of cookieHeader.split(";")) {
    const [rawKey, ...rest] = part.trim().split("=");
    if (rawKey === name && rest.length > 0) {
      return decodeURIComponent(rest.join("=").trim());
    }
  }

  return undefined;
}

export async function POST(request: Request) {
  let body: AnalyzeRequestBody;
  try {
    body = (await request.json()) as AnalyzeRequestBody;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 },
    );
  }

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

  const localeCookie = await readCookieSafe(LOCALE_COOKIE, request);
  const locale: Locale =
    body.locale === "vi" || body.locale === "en"
      ? body.locale
      : parseLocaleCookie(localeCookie);

  const authCookieValue = await readCookieSafe(AUTH_COOKIE, request);
  const user = authCookieValue
    ? await prisma.user.findFirst({
        where: {
          OR: [{ email: authCookieValue }, { id: authCookieValue }],
        },
      })
    : null;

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

    return NextResponse.json(
      {
        analysis: {
          id: created.id,
          ...result,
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
