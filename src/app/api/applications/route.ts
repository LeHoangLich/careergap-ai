import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth-cookie";
import { prisma } from "@/lib/db";

const applySchema = z.object({
  jobId: z.string().trim().min(1, "Job ID is required."),
  cvText: z
    .string()
    .trim()
    .min(30, "CV text must be at least 30 characters.")
    .max(20000),
  coverNote: z.string().trim().max(2000).optional().default(""),
  analysisId: z.string().trim().min(1).nullable().optional(),
});

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedUser(request);
  if ("response" in auth) {
    return auth.response;
  }

  const { user } = auth;
  if (user.role !== "candidate") {
    return NextResponse.json(
      { error: "Only candidates can apply for jobs." },
      { status: 403 },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 },
    );
  }

  const parsed = applySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Invalid application payload.",
      },
      { status: 400 },
    );
  }

  const { jobId, cvText, coverNote, analysisId } = parsed.data;

  const job = await prisma.job.findUnique({
    where: { id: jobId },
    select: { id: true, isActive: true, moderationStatus: true },
  });
  if (!job) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 });
  }
  if (!job.isActive || job.moderationStatus !== "approved") {
    return NextResponse.json(
      { error: "This job is no longer accepting applications." },
      { status: 400 },
    );
  }

  let effectiveAnalysisId: string | null = null;
  let matchScore: number | null = null;
  if (analysisId) {
    const analysis = await prisma.careerGapAnalysis.findUnique({
      where: { id: analysisId },
      select: {
        id: true,
        userId: true,
        jobId: true,
        cvText: true,
        matchScore: true,
      },
    });
    if (!analysis) {
      return NextResponse.json(
        { error: "Analysis not found." },
        { status: 404 },
      );
    }
    if (analysis.userId !== user.id) {
      return NextResponse.json(
        { error: "Forbidden to link another user's analysis." },
        { status: 403 },
      );
    }
    if (analysis.jobId && analysis.jobId !== jobId) {
      return NextResponse.json(
        { error: "Analysis does not match this job." },
        { status: 400 },
      );
    }
    if (normalizeWhitespace(analysis.cvText) === normalizeWhitespace(cvText)) {
      effectiveAnalysisId = analysis.id;
      matchScore = analysis.matchScore;
    }
  }

  const existing = await prisma.jobApplication.findUnique({
    where: { jobId_candidateId: { jobId, candidateId: user.id } },
    select: { id: true, cvText: true },
  });
  const cvChanged =
    Boolean(existing) &&
    normalizeWhitespace(existing!.cvText) !== normalizeWhitespace(cvText);

  const application = await prisma.jobApplication.upsert({
    where: { jobId_candidateId: { jobId, candidateId: user.id } },
    create: {
      jobId,
      candidateId: user.id,
      analysisId: effectiveAnalysisId,
      candidateName: user.name,
      candidateEmail: user.email,
      cvText,
      coverNote,
      source: "candidate_apply",
      status: "pending",
      matchScore,
    },
    update: {
      analysisId: effectiveAnalysisId,
      candidateName: user.name,
      candidateEmail: user.email,
      cvText,
      coverNote,
      matchScore,
      ...(cvChanged
        ? { screeningJson: null, interviewQuestionsJson: null }
        : {}),
    },
  });

  return NextResponse.json(
    { application, updated: Boolean(existing) },
    { status: existing ? 200 : 201 },
  );
}
