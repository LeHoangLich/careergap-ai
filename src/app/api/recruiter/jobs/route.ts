import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRecruiter } from "@/lib/auth-cookie";
import { parseJsonArray, prisma } from "@/lib/db";
import { assessJobModerationRisk } from "@/lib/job-moderation";
import {
  consumeRecruiterJobWriteRateLimit,
  extractClientIp,
} from "@/lib/rate-limit";
import { formatCitySlug, formatSeoQuery } from "@/lib/seo-query";
import { isValidJobCity, normalizeVietnamCity } from "@/lib/vietnam-cities";

export const dynamic = "force-dynamic";

const createJobSchema = z
  .object({
    title: z.string().trim().min(3, "Job title must be at least 3 characters.").max(120),
    city: z
      .string()
      .trim()
      .transform((val) => normalizeVietnamCity(val, { allowRemote: true }) ?? val)
      .refine((val) => isValidJobCity(val), {
        message: "Please select a valid Vietnam province/city.",
      }),
    workMode: z.enum(["At Office", "Hybrid", "Remote"]).default("Hybrid"),
    salaryMin: z.number().int().min(0),
    salaryMax: z.number().int().min(0),
    currency: z.string().trim().min(1).max(10).default("USD"),
    level: z.enum(["Intern", "Fresher", "Junior", "Mid-Senior", "Senior", "Lead"]),
    skills: z.array(z.string().trim().min(1)).min(1, "At least one skill is required.").max(20),
    summary: z.string().trim().min(10, "Summary must be at least 10 characters.").max(600),
    description: z.string().trim().min(20, "Description must be at least 20 characters.").max(10000),
    requirements: z.array(z.string().trim().min(1)).max(30).default([]),
    benefits: z.array(z.string().trim().min(1)).max(30).default([]),
  })
  .refine((data) => data.salaryMax >= data.salaryMin, {
    message: "salaryMax must be greater than or equal to salaryMin.",
    path: ["salaryMax"],
  });

function serializeRecruiterJob(
  record: {
    id: string;
    slug: string;
    title: string;
    companyId: string;
    city: string;
    citySlug: string;
    workMode: string;
    salaryMin: number;
    salaryMax: number;
    currency: string;
    level: string;
    skills: string;
    skillSlugs: string;
    summary: string;
    description: string;
    requirements: string;
    benefits: string;
    isHot: boolean;
    isActive: boolean;
    moderationStatus: string;
    flaggedKeywords: string;
    createdAt: Date;
    _count?: { applications: number };
  },
) {
  return {
    id: record.id,
    slug: record.slug,
    title: record.title,
    companyId: record.companyId,
    city: record.city,
    citySlug: record.citySlug,
    workMode: record.workMode,
    salaryMin: record.salaryMin,
    salaryMax: record.salaryMax,
    currency: record.currency,
    level: record.level,
    skills: parseJsonArray(record.skills),
    skillSlugs: parseJsonArray(record.skillSlugs),
    summary: record.summary,
    description: record.description,
    requirements: parseJsonArray(record.requirements),
    benefits: parseJsonArray(record.benefits),
    isHot: record.isHot,
    isActive: record.isActive,
    moderationStatus: record.moderationStatus,
    flaggedKeywords: parseJsonArray(record.flaggedKeywords),
    createdAt: record.createdAt,
    applicationsCount: record._count?.applications ?? 0,
  };
}

function buildUniqueJobSlug(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  const suffix = randomUUID().slice(0, 6);
  return `${base || "it-job"}-${suffix}`;
}

export async function GET(request: Request) {
  const auth = await requireRecruiter(request);
  if ("response" in auth) {
    return auth.response;
  }

  const jobs = await prisma.job.findMany({
    where: { companyId: auth.user.companyId },
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: { applications: true },
      },
    },
  });

  return NextResponse.json(
    { jobs: jobs.map(serializeRecruiterJob) },
    { status: 200 },
  );
}

export async function POST(request: Request) {
  const auth = await requireRecruiter(request);
  if ("response" in auth) {
    return auth.response;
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

  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return NextResponse.json(
      { error: "Request body must be a JSON object." },
      { status: 400 },
    );
  }

  const parsed = createJobSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid job payload." },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const rate = await consumeRecruiterJobWriteRateLimit({
    userId: auth.user.id,
    ip: extractClientIp(request),
  });
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Daily job creation limit (${rate.limit}) reached. Please try again later.`,
        retryAfterSeconds: rate.retryAfterSeconds,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  const skillSlugs = Array.from(
    new Set(data.skills.map(formatSeoQuery).filter(Boolean)),
  );

  const company = await prisma.company.findUnique({
    where: { id: auth.user.companyId },
    select: { verificationStatus: true },
  });
  const isVerified = company?.verificationStatus === "verified";
  const moderation = await assessJobModerationRisk(
    [
      data.title,
      data.summary,
      data.description,
      ...data.requirements,
      ...data.benefits,
    ].join("\n"),
  );
  const flagged = moderation.flaggedKeywords;

  const created = await prisma.job.create({
    data: {
      slug: buildUniqueJobSlug(data.title),
      title: data.title,
      companyId: auth.user.companyId,
      city: data.city,
      citySlug: formatCitySlug(data.city) || "remote",
      workMode: data.workMode,
      salaryMin: data.salaryMin,
      salaryMax: data.salaryMax,
      currency: data.currency,
      level: data.level,
      skills: JSON.stringify(data.skills),
      skillSlugs: JSON.stringify(skillSlugs),
      summary: data.summary,
      description: data.description,
      requirements: JSON.stringify(data.requirements),
      benefits: JSON.stringify(data.benefits),
      isActive: isVerified,
      moderationStatus: flagged.length > 0 ? "pending_moderation" : "approved",
      moderationReason: moderation.aiReason,
      flaggedKeywords: JSON.stringify(flagged),
    },
    include: {
      _count: { select: { applications: true } },
    },
  });

  return NextResponse.json(
    { job: serializeRecruiterJob(created), isDraft: !isVerified },
    { status: 201 },
  );
}
