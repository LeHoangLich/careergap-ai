import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRecruiter } from "@/lib/auth-cookie";
import { parseJsonArray, prisma } from "@/lib/db";
import { LOCALE_COOKIE, parseLocaleCookie } from "@/lib/i18n";
import {
  consumeRecruiterScreenRateLimit,
  extractClientIp,
} from "@/lib/rate-limit";
import {
  MAX_SCREENING_BATCH_SIZE,
  screenCandidateForJob,
} from "@/lib/recruiter-screener";

export const maxDuration = 60;

const uploadItemSchema = z.object({
  candidateName: z.string().trim().min(1, "Candidate name is required.").max(120),
  candidateEmail: z.string().trim().email().optional().or(z.literal("")),
  cvText: z
    .string()
    .trim()
    .min(30, "CV text must be at least 30 characters.")
    .max(20000),
});

const screenRequestSchema = z.object({
  applicationIds: z.array(z.string().trim().min(1)).optional(),
  uploads: z.array(uploadItemSchema).optional(),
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
    return NextResponse.json({ error: "Job ID is required." }, { status: 400 });
  }

  const job = await prisma.job.findUnique({
    where: { id: id.trim() },
    select: {
      id: true,
      title: true,
      level: true,
      skills: true,
      description: true,
      companyId: true,
    },
  });

  if (!job) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 });
  }

  if (job.companyId !== auth.user.companyId) {
    return NextResponse.json(
      { error: "Forbidden for this company." },
      { status: 403 },
    );
  }

  const rawBody = await request.json().catch(() => ({}));
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return NextResponse.json(
      { error: "Request body must be a JSON object." },
      { status: 400 },
    );
  }

  const parsed = screenRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid screening payload." },
      { status: 400 },
    );
  }

  const { applicationIds, uploads } = parsed.data;
  if (
    (uploads && uploads.length > MAX_SCREENING_BATCH_SIZE) ||
    (applicationIds && applicationIds.length > MAX_SCREENING_BATCH_SIZE)
  ) {
    return NextResponse.json(
      {
        error: `Batch size cannot exceed ${MAX_SCREENING_BATCH_SIZE} CVs per request.`,
      },
      { status: 400 },
    );
  }

  const locale =
    parsed.data.locale ??
    parseLocaleCookie(
      request.headers
        .get("cookie")
        ?.split(";")
        .find((c) => c.trim().startsWith(`${LOCALE_COOKIE}=`))
        ?.split("=")[1],
    );

  const hasUploads = Boolean(uploads && uploads.length > 0);
  const targets = hasUploads
    ? []
    : await prisma.jobApplication.findMany({
        where: applicationIds?.length
          ? { id: { in: applicationIds }, jobId: job.id }
          : { jobId: job.id, screeningJson: null },
        take: MAX_SCREENING_BATCH_SIZE,
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          candidateName: true,
          candidateEmail: true,
          cvText: true,
        },
      });

  if (!hasUploads && targets.length === 0) {
    return NextResponse.json({ screened: [], skipped: true }, { status: 200 });
  }

  const rate = await consumeRecruiterScreenRateLimit({
    userId: auth.user.id,
    ip: extractClientIp(request),
  });

  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Daily AI screening limit (${rate.limit}) reached. Please try again later.`,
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

  const requiredSkills = parseJsonArray(job.skills);
  const screened: Array<{
    id: string;
    candidateName: string;
    candidateEmail: string;
    matchScore: number;
    recommendation: string;
    provider: string;
  }> = [];

  if (uploads && uploads.length > 0) {
    const screenedUploads = await Promise.all(
      uploads.map(async (item) => ({
        item,
        result: await screenCandidateForJob({
          cvText: item.cvText,
          targetRole: job.title,
          jobLevel: job.level,
          requiredSkills,
          jobDescription: job.description,
          locale,
        }),
      })),
    );

    for (const { item, result } of screenedUploads) {
      const normalizedEmail = (item.candidateEmail ?? "").trim();
      const existingByEmail = normalizedEmail
        ? await prisma.jobApplication.findFirst({
            where: {
              jobId: job.id,
              candidateEmail: { equals: normalizedEmail, mode: "insensitive" },
            },
            orderBy: { updatedAt: "desc" },
            select: { id: true },
          })
        : null;

      const saved = existingByEmail
        ? await prisma.jobApplication.update({
            where: { id: existingByEmail.id },
            data: {
              candidateName: item.candidateName,
              candidateEmail: normalizedEmail,
              cvText: item.cvText,
              matchScore: result.matchScore,
              screeningJson: JSON.stringify(result),
            },
            select: { id: true, candidateName: true, candidateEmail: true },
          })
        : await prisma.jobApplication.create({
            data: {
              jobId: job.id,
              candidateId: null,
              candidateName: item.candidateName,
              candidateEmail: normalizedEmail,
              cvText: item.cvText,
              source: "recruiter_upload",
              status: "pending",
              matchScore: result.matchScore,
              screeningJson: JSON.stringify(result),
            },
            select: { id: true, candidateName: true, candidateEmail: true },
          });

      screened.push({
        id: saved.id,
        candidateName: saved.candidateName,
        candidateEmail: saved.candidateEmail,
        matchScore: result.matchScore,
        recommendation: result.recommendation,
        provider: result.provider,
      });
    }
  } else {
    const screenedTargets = await Promise.all(
      targets.map(async (app) => ({
        app,
        result: await screenCandidateForJob({
          cvText: app.cvText,
          targetRole: job.title,
          jobLevel: job.level,
          requiredSkills,
          jobDescription: job.description,
          locale,
        }),
      })),
    );

    await Promise.all(
      screenedTargets.map(async ({ app, result }) => {
        await prisma.jobApplication.update({
          where: { id: app.id },
          data: {
            matchScore: result.matchScore,
            screeningJson: JSON.stringify(result),
          },
        });

        screened.push({
          id: app.id,
          candidateName: app.candidateName,
          candidateEmail: app.candidateEmail,
          matchScore: result.matchScore,
          recommendation: result.recommendation,
          provider: result.provider,
        });
      }),
    );
  }

  screened.sort((a, b) => b.matchScore - a.matchScore);

  return NextResponse.json(
    {
      screened,
      rateLimit: {
        limit: rate.limit,
        remaining: rate.remaining,
        retryAfterSeconds: rate.retryAfterSeconds,
      },
    },
    { status: 200 },
  );
}
