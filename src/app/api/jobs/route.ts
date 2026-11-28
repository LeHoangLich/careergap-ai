import { NextResponse } from "next/server";
import { parseJsonArray, prisma } from "@/lib/db";
import { formatCitySlug, formatSeoQuery } from "@/lib/seo-query";

export const dynamic = "force-dynamic";

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesTextQuery(haystack: string, qLower: string, qSpaced: string): boolean {
  if (/^[a-z]{1,2}$/.test(qLower)) {
    const boundaryRegex = new RegExp(`\\b${escapeRegExp(qLower)}\\b`, "i");
    return boundaryRegex.test(haystack);
  }

  const normalizedHaystack = haystack.toLowerCase();
  if (normalizedHaystack.includes(qLower)) {
    return true;
  }

  if (qSpaced !== qLower && qSpaced.length >= 3 && normalizedHaystack.includes(qSpaced)) {
    return true;
  }

  return false;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawQuery =
    searchParams.get("q")?.trim() ||
    searchParams.get("skill")?.trim() ||
    "";
  const citySlugFilter = formatCitySlug(searchParams.get("city") ?? undefined);
  const levelFilter = searchParams.get("level")?.trim() ?? "";

  const records = await prisma.job.findMany({
    include: { company: true },
    orderBy: [{ isHot: "desc" }, { createdAt: "desc" }],
  });

  const serializedJobs = records.map((job) => ({
    ...job,
    skills: parseJsonArray(job.skills),
    skillSlugs: parseJsonArray(job.skillSlugs),
    requirements: parseJsonArray(job.requirements),
    benefits: parseJsonArray(job.benefits),
    company: {
      ...job.company,
      skills: parseJsonArray(job.company.skills),
    },
  }));

  const qLower = rawQuery.toLowerCase();
  const qSlug = rawQuery ? formatSeoQuery(rawQuery) : "";
  const qSpaced = qLower.replace(/-/g, " ").trim();
  const isShortAlpha = /^[a-z]{1,2}$/.test(qLower);

  const jobs = serializedJobs.filter((job) => {
    if (citySlugFilter && job.citySlug !== citySlugFilter) {
      return false;
    }

    if (
      levelFilter &&
      levelFilter.toLowerCase() !== "all" &&
      job.level.toLowerCase() !== levelFilter.toLowerCase()
    ) {
      return false;
    }

    if (!rawQuery) {
      return true;
    }

    const matchesSkillSlug = job.skillSlugs.some((slug) => {
      const normalized = slug.toLowerCase();
      return normalized === qLower || (qSlug.length > 0 && normalized === qSlug);
    });
    if (matchesSkillSlug) {
      return true;
    }

    const matchesSkillName = job.skills.some((skill) => {
      const sLower = skill.toLowerCase();
      if (sLower === qLower || (qSlug.length > 0 && formatSeoQuery(skill) === qSlug)) {
        return true;
      }
      return !isShortAlpha && sLower.includes(qLower);
    });
    if (matchesSkillName) {
      return true;
    }

    const companySlugLower = job.company.slug.toLowerCase();
    if (
      companySlugLower === qLower ||
      (qSlug.length > 0 && companySlugLower === qSlug) ||
      (!isShortAlpha && companySlugLower.includes(qLower))
    ) {
      return true;
    }

    return (
      matchesTextQuery(job.title, qLower, qSpaced) ||
      matchesTextQuery(job.company.name, qLower, qSpaced) ||
      matchesTextQuery(job.summary, qLower, qSpaced)
    );
  });

  return NextResponse.json(
    {
      total: jobs.length,
      jobs,
    },
    { status: 200 },
  );
}
