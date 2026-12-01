import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import {
  ArrowRight,
  Briefcase,
  Building2,
  Calendar,
  DollarSign,
  FileText,
  Layers,
  Lock,
  MapPin,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { getAuthenticatedUser } from "@/lib/auth-cookie";
import { prisma } from "@/lib/db";
import { dictionary, LOCALE_COOKIE, parseLocaleCookie } from "@/lib/i18n";
import { formatDisplayDate, formatSalaryRange } from "@/lib/job-filters";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My Applications | CareerGap AI",
  description:
    "Track your submitted IT job applications, AI match scores, and hiring status updates.",
};

type ApplicationStatusKey = "pending" | "reviewing" | "shortlisted" | "rejected";

const STATUS_BADGE_CLASSES: Record<ApplicationStatusKey, string> = {
  pending: "bg-chip text-ink-2 ring-1 ring-inset ring-line-strong",
  reviewing: "bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-700/20",
  shortlisted: "bg-success-soft text-success ring-1 ring-inset ring-success/20",
  rejected: "bg-danger-soft text-danger-ink ring-1 ring-inset ring-danger/20",
};

function getStatusBadgeClass(status: string): string {
  if (status in STATUS_BADGE_CLASSES) {
    return STATUS_BADGE_CLASSES[status as ApplicationStatusKey];
  }
  return STATUS_BADGE_CLASSES.pending;
}

function getStatusLabel(
  status: string,
  labels: Record<ApplicationStatusKey, string>,
): string {
  if (status in labels) {
    return labels[status as ApplicationStatusKey];
  }
  return status;
}

export default async function MyApplicationsPage() {
  const [user, cookieStore] = await Promise.all([
    getAuthenticatedUser(),
    cookies(),
  ]);

  const locale = parseLocaleCookie(cookieStore.get(LOCALE_COOKIE)?.value);
  const t = dictionary[locale];
  const isVi = locale === "vi";

  if (!user) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-surface py-12">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center justify-center rounded-2xl border border-line bg-card px-6 py-14 text-center shadow-2xs">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
              <Lock className="h-7 w-7" />
            </span>
            <h1 className="mt-4 text-xl font-bold text-ink sm:text-2xl">
              {t.nav.myApplications}
            </h1>
            <p className="mt-2 max-w-md text-sm text-body">
              {t.applications.signInRequired}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/it-jobs"
                className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-800"
              >
                <Briefcase className="h-4 w-4" />
                <span>{t.sections.viewAllJobs}</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (user.role !== "candidate") {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-surface py-12">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center justify-center rounded-2xl border border-line bg-card px-6 py-14 text-center shadow-2xs">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-warning-soft text-warning-ink">
              <UserCheck className="h-7 w-7" />
            </span>
            <h1 className="mt-4 text-xl font-bold text-ink sm:text-2xl">
              {t.nav.myApplications}
            </h1>
            <p className="mt-2 max-w-md text-sm text-body">
              {t.applications.recruiterNotice}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/it-jobs"
                className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-800"
              >
                <Briefcase className="h-4 w-4" />
                <span>{t.sections.viewAllJobs}</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const applications = await prisma.jobApplication.findMany({
    where: { candidateId: user.id },
    orderBy: { updatedAt: "desc" },
    include: {
      job: {
        select: {
          id: true,
          slug: true,
          title: true,
          city: true,
          level: true,
          salaryMin: true,
          salaryMax: true,
          currency: true,
          isActive: true,
          company: {
            select: {
              name: true,
              slug: true,
              logoText: true,
              logoColor: true,
            },
          },
        },
      },
      analysis: {
        select: {
          id: true,
          matchScore: true,
          matchedSkills: true,
          missingSkills: true,
        },
      },
    },
  });

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-surface py-10">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 border-b border-line pb-6 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              {t.nav.myApplications}
            </h1>
            <p className="mt-1.5 text-sm text-body">
              {isVi
                ? `Theo dõi ${applications.length} hồ sơ ứng tuyển và điểm phù hợp AI của bạn.`
                : `Track your ${applications.length} submitted application${applications.length === 1 ? "" : "s"} and AI match scores.`}
            </p>
          </div>
          <Link
            href="/it-jobs"
            className="inline-flex items-center gap-1.5 self-start rounded-xl border border-line bg-card px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-brand-50 sm:self-auto"
          >
            <span>{t.sections.viewAllJobs}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {applications.length === 0 ? (
          <div className="mt-8 flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-card px-6 py-16 text-center shadow-2xs">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
              <FileText className="h-7 w-7" />
            </span>
            <h2 className="mt-4 text-lg font-bold text-ink sm:text-xl">
              {isVi
                ? "Bạn chưa nộp đơn ứng tuyển nào"
                : "You haven't submitted any applications yet"}
            </h2>
            <p className="mt-2 max-w-md text-sm text-body">
              {isVi
                ? "Khám phá các vị trí IT phù hợp hoặc phân tích khoảng cách kỹ năng bằng AI trước khi ứng tuyển."
                : "Browse open IT positions or run an AI Career Gap analysis to find your best-fit roles."}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/it-jobs"
                className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-800"
              >
                <Briefcase className="h-4 w-4" />
                <span>{t.sections.viewAllJobs}</span>
              </Link>
              <Link
                href="/career-gap"
                className="inline-flex items-center gap-2 rounded-xl border border-line bg-card px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-brand-50"
              >
                <Sparkles className="h-4 w-4 text-brand-700" />
                <span>{t.sections.analyzeGapCta}</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {applications.map((application) => {
              const score =
                application.matchScore ??
                application.analysis?.matchScore ??
                null;
              const updatedLabel = formatDisplayDate(
                application.updatedAt,
                locale,
              );

              return (
                <article
                  key={application.id}
                  className="rounded-2xl border border-line bg-card p-5 shadow-2xs transition-all hover:border-brand-700/40 hover:shadow-md sm:p-6"
                >
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                    <div className="flex min-w-0 flex-1 items-start gap-4">
                      <div
                        style={{
                          backgroundColor: application.job.company.logoColor,
                        }}
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white shadow-xs"
                      >
                        {application.job.company.logoText}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/it-jobs/${application.job.slug}`}
                            className="text-lg font-bold text-ink transition-colors hover:text-brand-700"
                          >
                            {application.job.title}
                          </Link>
                          {!application.job.isActive && (
                            <span className="rounded-full bg-chip px-2.5 py-0.5 text-xs font-semibold text-muted">
                              {t.applications.jobClosed}
                            </span>
                          )}
                        </div>

                        <div className="mt-1 flex items-center gap-1.5 text-sm font-medium text-body">
                          <Building2 className="h-3.5 w-3.5 text-muted" />
                          <span>{application.job.company.name}</span>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted sm:text-sm">
                          <span className="inline-flex items-center gap-1 font-medium text-ink-2">
                            <DollarSign className="h-3.5 w-3.5 text-accent-600" />
                            {formatSalaryRange(
                              application.job.salaryMin,
                              application.job.salaryMax,
                              application.job.currency,
                            )}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5" />
                            {application.job.city}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Layers className="h-3.5 w-3.5" />
                            {application.job.level}
                          </span>
                          {updatedLabel && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3.5 w-3.5" />
                              {isVi ? "Cập nhật:" : "Updated:"} {updatedLabel}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end">
                      <span
                        className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${getStatusBadgeClass(application.status)}`}
                      >
                        {getStatusLabel(
                          application.status,
                          t.applications.statusLabels,
                        )}
                      </span>

                      {score !== null && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-accent-50 px-3 py-1 text-xs font-semibold text-accent-700 ring-1 ring-inset ring-accent-500/20">
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>
                            {t.careerGap.matchScore}: {score}%
                          </span>
                        </span>
                      )}
                    </div>
                  </div>

                  {application.coverNote && (
                    <div className="mt-4 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-body">
                      <p className="line-clamp-2">{application.coverNote}</p>
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap items-center justify-end gap-3 border-t border-line pt-4">
                    <Link
                      href={`/it-jobs/${application.job.slug}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-card px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-brand-50 sm:text-sm"
                    >
                      <span>{isVi ? "Xem tin tuyển dụng" : "View Job"}</span>
                    </Link>
                    <Link
                      href={`/career-gap?job=${application.job.slug}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-brand-800 sm:text-sm"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>{t.sections.analyzeGapCta}</span>
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
