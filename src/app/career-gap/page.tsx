import type { Metadata } from "next";
import { CareerGapStudio, type StudioJobOption } from "@/components/CareerGapStudio";
import { parseJsonArray, prisma } from "@/lib/db";
import { pickSearchParam } from "@/lib/job-filters";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "AI Career Gap Studio | CareerGap AI",
  description:
    "Compare your CV and current skills against real IT job requirements to get an AI match score, skill gap breakdown, and personalized learning roadmap.",
};

export interface CareerGapPageProps {
  searchParams: Promise<{
    job?: string | string[];
  }>;
}

export default async function CareerGapPage({
  searchParams,
}: CareerGapPageProps) {
  const resolvedSearchParams = await searchParams;
  const initialJobSlug = pickSearchParam(resolvedSearchParams.job) || undefined;

  const [jobRecords, skillTagRecords] = await Promise.all([
    prisma.job.findMany({
      where: { isActive: true, moderationStatus: "approved" },
      select: {
        id: true,
        slug: true,
        title: true,
        level: true,
        skills: true,
        city: true,
        salaryMin: true,
        salaryMax: true,
        currency: true,
        company: {
          select: {
            name: true,
            logoText: true,
            logoColor: true,
          },
        },
      },
      orderBy: [{ isHot: "desc" }, { createdAt: "desc" }],
    }),
    prisma.skillTag.findMany({
      orderBy: [{ popularity: "desc" }, { name: "asc" }],
      take: 24,
    }),
  ]);

  const jobs: StudioJobOption[] = jobRecords.map((record) => ({
    id: record.id,
    slug: record.slug,
    title: record.title,
    level: record.level,
    skills: parseJsonArray(record.skills),
    city: record.city,
    salaryMin: record.salaryMin,
    salaryMax: record.salaryMax,
    currency: record.currency,
    company: {
      name: record.company.name,
      logoText: record.company.logoText,
      logoColor: record.company.logoColor,
    },
  }));

  const popularSkills = skillTagRecords.map((tag) => tag.name);

  return (
    <CareerGapStudio
      jobs={jobs}
      popularSkills={popularSkills}
      initialJobSlug={initialJobSlug}
    />
  );
}
