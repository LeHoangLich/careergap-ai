import { NextResponse } from "next/server";
import { requireRecruiter } from "@/lib/auth-cookie";
import { parseJson, parseJsonArray, prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(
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
      slug: true,
      title: true,
      level: true,
      city: true,
      companyId: true,
      isActive: true,
      skills: true,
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

  const records = await prisma.jobApplication.findMany({
    where: { jobId: job.id },
    include: {
      analysis: {
        select: {
          id: true,
          matchScore: true,
          matchedSkills: true,
          missingSkills: true,
          weakSkills: true,
          summary: true,
          createdAt: true,
        },
      },
    },
    orderBy: { updatedAt: "desc" },
  });

  const applications = records
    .map((app) => {
      const effectiveMatchScore =
        app.matchScore ?? app.analysis?.matchScore ?? null;
      const rawQuestions = app.interviewQuestionsJson
        ? parseJson<
            unknown[] | { locale?: string; questions?: unknown[] }
          >(app.interviewQuestionsJson, [])
        : [];
      const interviewQuestions = Array.isArray(rawQuestions)
        ? rawQuestions
        : Array.isArray(rawQuestions?.questions)
          ? rawQuestions.questions
          : [];
      const interviewQuestionsLocale =
        !Array.isArray(rawQuestions) &&
        (rawQuestions?.locale === "vi" || rawQuestions?.locale === "en")
          ? rawQuestions.locale
          : null;
      return {
        id: app.id,
        jobId: app.jobId,
        candidateId: app.candidateId,
        candidateName: app.candidateName,
        candidateEmail: app.candidateEmail,
        cvText: app.cvText,
        coverNote: app.coverNote,
        source: app.source,
        status: app.status,
        matchScore: app.matchScore,
        effectiveMatchScore,
        screening: app.screeningJson
          ? parseJson<Record<string, unknown> | null>(app.screeningJson, null)
          : null,
        interviewQuestions,
        interviewQuestionsLocale,
        createdAt: app.createdAt,
        updatedAt: app.updatedAt,
        analysis: app.analysis
          ? {
              id: app.analysis.id,
              matchScore: app.analysis.matchScore,
              matchedSkills: parseJsonArray(app.analysis.matchedSkills),
              missingSkills: parseJsonArray(app.analysis.missingSkills),
              weakSkills: parseJsonArray(app.analysis.weakSkills),
              summary: app.analysis.summary,
              createdAt: app.analysis.createdAt,
            }
          : null,
      };
    })
    .sort((a, b) => {
      if (a.effectiveMatchScore === null && b.effectiveMatchScore === null) {
        return b.updatedAt.getTime() - a.updatedAt.getTime();
      }
      if (a.effectiveMatchScore === null) return 1;
      if (b.effectiveMatchScore === null) return -1;
      if (b.effectiveMatchScore !== a.effectiveMatchScore) {
        return b.effectiveMatchScore - a.effectiveMatchScore;
      }
      return b.updatedAt.getTime() - a.updatedAt.getTime();
    });

  return NextResponse.json(
    {
      job: {
        ...job,
        skills: parseJsonArray(job.skills),
      },
      applications,
    },
    { status: 200 },
  );
}
