import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRecruiter } from "@/lib/auth-cookie";
import { parseJson, parseJsonArray, prisma } from "@/lib/db";
import { LOCALE_COOKIE, parseLocaleCookie } from "@/lib/i18n";
import {
  consumeInterviewQuestionsRateLimit,
  extractClientIp,
} from "@/lib/rate-limit";
import {
  generateInterviewQuestions,
  screenCandidateForJob,
  type InterviewQuestionItem,
  type RecruiterScreeningResult,
} from "@/lib/recruiter-screener";

export const maxDuration = 30;

const requestSchema = z.object({
  force: z.boolean().optional().default(false),
  locale: z.enum(["en", "vi"]).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireRecruiter(request);
  if ("response" in auth) {
    return auth.response;
  }

  const { id } = await context.params;
  if (!id || !id.trim()) {
    return NextResponse.json(
      { error: "Application ID is required." },
      { status: 400 },
    );
  }

  const application = await prisma.jobApplication.findUnique({
    where: { id: id.trim() },
    include: {
      job: {
        select: {
          id: true,
          title: true,
          level: true,
          skills: true,
          description: true,
          companyId: true,
        },
      },
      analysis: {
        select: {
          matchedSkills: true,
          weakSkills: true,
          missingSkills: true,
          summary: true,
        },
      },
    },
  });

  if (!application) {
    return NextResponse.json(
      { error: "Application not found." },
      { status: 404 },
    );
  }

  if (application.job.companyId !== auth.user.companyId) {
    return NextResponse.json(
      { error: "Forbidden for this company." },
      { status: 403 },
    );
  }

  const rawBody = await request.json().catch(() => ({}));
  const parsed = requestSchema.safeParse(
    rawBody && typeof rawBody === "object" && !Array.isArray(rawBody)
      ? rawBody
      : {},
  );
  const force = parsed.success ? parsed.data.force : false;
  const locale =
    (parsed.success ? parsed.data.locale : undefined) ??
    parseLocaleCookie(
      request.headers
        .get("cookie")
        ?.split(";")
        .find((c) => c.trim().startsWith(`${LOCALE_COOKIE}=`))
        ?.split("=")[1],
    );

  if (!force && application.interviewQuestionsJson) {
    const cachedQuestions = parseJson<InterviewQuestionItem[]>(
      application.interviewQuestionsJson,
      [],
    );
    if (cachedQuestions.length > 0) {
      return NextResponse.json(
        { questions: cachedQuestions, cached: true },
        { status: 200 },
      );
    }
  }

  const rate = await consumeInterviewQuestionsRateLimit({
    userId: auth.user.id,
    ip: extractClientIp(request),
  });

  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Daily AI interview question limit (${rate.limit}) reached. Please try again later.`,
        retryAfterSeconds: rate.retryAfterSeconds,
        rateLimit: {
          limit: rate.limit,
          remaining: 0,
          retryAfterSeconds: rate.retryAfterSeconds,
        },
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  let matchedSkills: string[] = [];
  let weakSkills: string[] = [];
  let missingSkills: string[] = [];
  let summary = "";

  const existingScreening = application.screeningJson
    ? parseJson<RecruiterScreeningResult | null>(application.screeningJson, null)
    : null;

  if (existingScreening) {
    matchedSkills = existingScreening.matchedSkills;
    weakSkills = existingScreening.weakSkills;
    missingSkills = existingScreening.missingSkills;
    summary = existingScreening.summary;
  } else if (application.analysis) {
    matchedSkills = parseJsonArray(application.analysis.matchedSkills);
    weakSkills = parseJsonArray(application.analysis.weakSkills);
    missingSkills = parseJsonArray(application.analysis.missingSkills);
    summary = application.analysis.summary;
  } else {
    const screened = await screenCandidateForJob({
      cvText: application.cvText,
      targetRole: application.job.title,
      jobLevel: application.job.level,
      requiredSkills: parseJsonArray(application.job.skills),
      jobDescription: application.job.description,
      locale,
    });
    matchedSkills = screened.matchedSkills;
    weakSkills = screened.weakSkills;
    missingSkills = screened.missingSkills;
    summary = screened.summary;

    await prisma.jobApplication.update({
      where: { id: application.id },
      data: {
        matchScore: screened.matchScore,
        screeningJson: JSON.stringify(screened),
      },
    });
  }

  const generated = await generateInterviewQuestions({
    targetRole: application.job.title,
    jobLevel: application.job.level,
    weakSkills,
    missingSkills,
    matchedSkills,
    summary,
    locale,
  });

  await prisma.jobApplication.update({
    where: { id: application.id },
    data: {
      interviewQuestionsJson: JSON.stringify(generated.questions),
    },
  });

  return NextResponse.json(
    {
      questions: generated.questions,
      provider: generated.provider,
      cached: false,
      rateLimit: {
        limit: rate.limit,
        remaining: rate.remaining,
        retryAfterSeconds: rate.retryAfterSeconds,
      },
    },
    { status: 200 },
  );
}
