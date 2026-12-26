import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRecruiter } from "@/lib/auth-cookie";
import { parseJsonArray, prisma } from "@/lib/db";
import { assessJobModerationRisk } from "@/lib/job-moderation";
import { formatCitySlug, formatSeoQuery } from "@/lib/seo-query";
import { isValidJobCity, normalizeVietnamCity } from "@/lib/vietnam-cities";

const patchJobSchema = z
  .object({
    title: z.string().trim().min(3).max(120).optional(),
    city: z
      .string()
      .trim()
      .transform((val) => normalizeVietnamCity(val, { allowRemote: true }) ?? val)
      .refine((val) => isValidJobCity(val), {
        message: "Please select a valid Vietnam province/city.",
      })
      .optional(),
    workMode: z.enum(["At Office", "Hybrid", "Remote"]).optional(),
    salaryMin: z.number().int().min(0).optional(),
    salaryMax: z.number().int().min(0).optional(),
    currency: z.string().trim().min(1).max(10).optional(),
    level: z
      .enum(["Intern", "Fresher", "Junior", "Mid-Senior", "Senior", "Lead"])
      .optional(),
    skills: z.array(z.string().trim().min(1)).min(1).max(20).optional(),
    summary: z.string().trim().min(10).max(600).optional(),
    description: z.string().trim().min(20).max(10000).optional(),
    requirements: z.array(z.string().trim().min(1)).max(30).optional(),
    benefits: z.array(z.string().trim().min(1)).max(30).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one field must be provided.",
  });

export async function PATCH(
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

  const existing = await prisma.job.findUnique({
    where: { id: id.trim() },
    select: {
      id: true,
      companyId: true,
      title: true,
      summary: true,
      description: true,
      requirements: true,
      benefits: true,
      moderationStatus: true,
      salaryMin: true,
      salaryMax: true,
      company: {
        select: { verificationStatus: true },
      },
    },
  });

  if (!existing) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 });
  }

  if (existing.companyId !== auth.user.companyId) {
    return NextResponse.json(
      { error: "Forbidden for this company." },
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

  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return NextResponse.json(
      { error: "Request body must be a JSON object." },
      { status: 400 },
    );
  }

  const parsed = patchJobSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid job update payload." },
      { status: 400 },
    );
  }

  const d = parsed.data;
  if (d.isActive === true && existing.company.verificationStatus !== "verified") {
    return NextResponse.json(
      { error: "Company must be verified before publishing jobs." },
      { status: 403 },
    );
  }
  if (
    d.isActive === true &&
    (existing.moderationStatus === "rejected" ||
      existing.moderationStatus === "removed" ||
      existing.moderationStatus === "pending_moderation")
  ) {
    return NextResponse.json(
      { error: "Job is pending moderation or was rejected/removed." },
      { status: 403 },
    );
  }

  const contentChanged =
    d.title !== undefined ||
    d.summary !== undefined ||
    d.description !== undefined ||
    d.requirements !== undefined ||
    d.benefits !== undefined;
  const nextRequirements =
    d.requirements ?? parseJsonArray(existing.requirements);
  const nextBenefits = d.benefits ?? parseJsonArray(existing.benefits);
  const moderationOnEdit = contentChanged
    ? await assessJobModerationRisk(
        [
          d.title ?? existing.title,
          d.summary ?? existing.summary,
          d.description ?? existing.description,
          ...nextRequirements,
          ...nextBenefits,
        ].join("\n"),
      )
    : null;
  const nextMin = d.salaryMin ?? existing.salaryMin;
  const nextMax = d.salaryMax ?? existing.salaryMax;
  if (nextMax < nextMin) {
    return NextResponse.json(
      { error: "salaryMax must be greater than or equal to salaryMin." },
      { status: 400 },
    );
  }

  const updated = await prisma.job.update({
    where: { id: existing.id },
    data: {
      ...(d.title !== undefined ? { title: d.title } : {}),
      ...(d.city !== undefined
        ? { city: d.city, citySlug: formatCitySlug(d.city) || "remote" }
        : {}),
      ...(d.workMode !== undefined ? { workMode: d.workMode } : {}),
      ...(d.salaryMin !== undefined ? { salaryMin: d.salaryMin } : {}),
      ...(d.salaryMax !== undefined ? { salaryMax: d.salaryMax } : {}),
      ...(d.currency !== undefined ? { currency: d.currency } : {}),
      ...(d.level !== undefined ? { level: d.level } : {}),
      ...(d.skills !== undefined
        ? {
            skills: JSON.stringify(d.skills),
            skillSlugs: JSON.stringify(
              Array.from(new Set(d.skills.map(formatSeoQuery).filter(Boolean))),
            ),
          }
        : {}),
      ...(d.summary !== undefined ? { summary: d.summary } : {}),
      ...(d.description !== undefined ? { description: d.description } : {}),
      ...(d.requirements !== undefined
        ? { requirements: JSON.stringify(d.requirements) }
        : {}),
      ...(d.benefits !== undefined
        ? { benefits: JSON.stringify(d.benefits) }
        : {}),
      ...(d.isActive !== undefined ? { isActive: d.isActive } : {}),
      ...(moderationOnEdit && moderationOnEdit.flaggedKeywords.length > 0
        ? {
            isActive: false,
            moderationStatus: "pending_moderation",
            flaggedKeywords: JSON.stringify(moderationOnEdit.flaggedKeywords),
            ...(moderationOnEdit.aiReason
              ? { moderationReason: moderationOnEdit.aiReason }
              : {}),
          }
        : {}),
    },
    include: {
      _count: { select: { applications: true } },
    },
  });

  return NextResponse.json(
    {
      job: {
        ...updated,
        skills: parseJsonArray(updated.skills),
        skillSlugs: parseJsonArray(updated.skillSlugs),
        requirements: parseJsonArray(updated.requirements),
        benefits: parseJsonArray(updated.benefits),
        applicationsCount: updated._count.applications,
      },
    },
    { status: 200 },
  );
}
