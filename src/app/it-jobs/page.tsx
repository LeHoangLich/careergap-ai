import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import {
  ArrowRight,
  DollarSign,
  Filter,
  Flame,
  Laptop,
  MapPin,
  RotateCcw,
  SearchX,
  Sparkles,
  X,
} from "lucide-react";
import { HeroSearch } from "@/components/HeroSearch";
import { prisma } from "@/lib/db";
import { dictionary, LOCALE_COOKIE, parseLocaleCookie } from "@/lib/i18n";
import {
  buildJobsBoardHref,
  filterSerializedJobs,
  formatSalaryRange,
  LEVEL_OPTIONS,
  pickSearchParam,
  serializeJobRecord,
} from "@/lib/job-filters";
import { buildJobSearchUrl, formatCitySlug } from "@/lib/seo-query";
import { normalizeCityOption } from "@/lib/ui-helpers";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "IT Jobs in Vietnam | CareerGap AI",
  description:
    "Search curated IT & software engineering jobs across Ho Chi Minh, Ha Noi, Da Nang, and Remote—and analyze your CV skill gap with AI.",
};

export interface ItJobsPageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export default async function ItJobsPage({ searchParams }: ItJobsPageProps) {
  const [resolvedSearchParams, cookieStore, rawJobRecords] = await Promise.all([
    searchParams,
    cookies(),
    prisma.job.findMany({
      where: { isActive: true, moderationStatus: "approved" },
      include: { company: true },
      orderBy: [{ isHot: "desc" }, { createdAt: "desc" }],
    }),
  ]);

  const locale = parseLocaleCookie(cookieStore.get(LOCALE_COOKIE)?.value);
  const t = dictionary[locale];
  const isVi = locale === "vi";

  const q =
    pickSearchParam(resolvedSearchParams.q) ||
    pickSearchParam(resolvedSearchParams.skill);
  const rawCity = pickSearchParam(resolvedSearchParams.city);
  const citySlug = formatCitySlug(rawCity);
  const displayCity = citySlug ? normalizeCityOption(citySlug) : "";

  const rawLevel = pickSearchParam(resolvedSearchParams.level);
  const matchedLevel = LEVEL_OPTIONS.find(
    (option) => option.toLowerCase() === rawLevel.toLowerCase(),
  );
  const activeLevel = matchedLevel ?? (rawLevel || "All");

  const serializedJobs = rawJobRecords.map(serializeJobRecord);
  const filteredJobs = filterSerializedJobs(serializedJobs, {
    q,
    city: citySlug,
    level: activeLevel,
  });

  const hasActiveFilters =
    Boolean(q) ||
    Boolean(citySlug) ||
    Boolean(activeLevel && activeLevel.toLowerCase() !== "all");

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      {/* Compact HeroSearch synced with URL parameters */}
      <HeroSearch
        compact
        initialQuery={q}
        initialCity={citySlug || undefined}
      />

      <div className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 lg:px-8">
        {/* Result Count + Level Filter Bar */}
        <div className="rounded-2xl border border-line bg-card p-5 shadow-2xs">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div>
              <h1 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">
                <span className="text-brand-700">{filteredJobs.length}</span>{" "}
                {isVi
                  ? "Việc làm IT phù hợp dành cho bạn"
                  : filteredJobs.length === 1
                    ? "IT Job Matching Your Criteria"
                    : "IT Jobs Matching Your Criteria"}
              </h1>
              <p className="mt-1 text-xs text-muted sm:text-sm">
                {isVi
                  ? "Chọn vị trí bất kỳ để xem yêu cầu chi tiết hoặc đối chiếu CV bằng AI Career Gap."
                  : "Select any role to inspect full tech requirements or benchmark your CV with CareerGap AI."}
              </p>
            </div>

            {/* Level Filter Pills */}
            <div
              role="group"
              aria-label={isVi ? "Lọc theo cấp bậc" : "Filter by seniority level"}
              className="flex flex-wrap items-center gap-2"
            >
              <span className="mr-1 inline-flex items-center gap-1 text-xs font-semibold text-muted">
                <Filter className="h-3.5 w-3.5 text-muted" />
                {isVi ? "Cấp bậc:" : "Level:"}
              </span>
              {LEVEL_OPTIONS.map((levelOption) => {
                const isSelected =
                  activeLevel.toLowerCase() === levelOption.toLowerCase();
                return (
                  <Link
                    key={levelOption}
                    href={buildJobsBoardHref({
                      q,
                      city: citySlug,
                      level: levelOption,
                    })}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                      isSelected
                        ? "bg-brand-700 text-white shadow-xs"
                        : "border border-line-strong bg-card text-ink-2 hover:bg-brand-50"
                    }`}
                  >
                    {levelOption === "All"
                      ? isVi
                        ? "Tất cả"
                        : "All"
                      : levelOption}
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Active Filter Chips */}
          {hasActiveFilters && (
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
              <span className="text-xs font-semibold text-muted">
                {isVi ? "Bộ lọc đang chọn:" : "Active filters:"}
              </span>

              {q && (
                <Link
                  href={buildJobsBoardHref({
                    city: citySlug,
                    level: activeLevel,
                  })}
                  className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 ring-1 ring-inset ring-brand-700/20 transition-colors hover:bg-brand-100"
                >
                  <span>
                    {isVi ? "Từ khóa" : "Keyword"}: {q}
                  </span>
                  <X className="h-3.5 w-3.5" />
                </Link>
              )}

              {citySlug && (
                <Link
                  href={buildJobsBoardHref({
                    q,
                    level: activeLevel,
                  })}
                  className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 ring-1 ring-inset ring-brand-700/20 transition-colors hover:bg-brand-100"
                >
                  <span>
                    {isVi ? "Thành phố" : "City"}: {displayCity || citySlug}
                  </span>
                  <X className="h-3.5 w-3.5" />
                </Link>
              )}

              {activeLevel && activeLevel.toLowerCase() !== "all" && (
                <Link
                  href={buildJobsBoardHref({
                    q,
                    city: citySlug,
                    level: "All",
                  })}
                  className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 ring-1 ring-inset ring-brand-700/20 transition-colors hover:bg-brand-100"
                >
                  <span>
                    {isVi ? "Cấp bậc" : "Level"}: {activeLevel}
                  </span>
                  <X className="h-3.5 w-3.5" />
                </Link>
              )}

              <Link
                href="/it-jobs"
                className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-muted transition-colors hover:text-danger-ink"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{isVi ? "Xóa tất cả bộ lọc" : "Reset filters"}</span>
              </Link>
            </div>
          )}
        </div>

        {/* Job Cards List or Empty State */}
        {filteredJobs.length === 0 ? (
          <div className="mt-8 flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-card px-6 py-16 text-center shadow-2xs">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
              <SearchX className="h-7 w-7" />
            </span>
            <h2 className="mt-4 text-lg font-bold text-ink sm:text-xl">
              {isVi
                ? "Không tìm thấy việc làm phù hợp với bộ lọc hiện tại"
                : "No IT jobs match your current filters"}
            </h2>
            <p className="mt-2 max-w-md text-sm text-body">
              {isVi
                ? "Hãy thử xóa bớt điều kiện lọc hoặc tìm kiếm theo các kỹ năng phổ biến như React, Java, C#, C++, .NET hoặc AI."
                : "Try broadening your keyword, switching to All Cities, or exploring trending skills such as React, Java, C#, C++, .NET, or AI."}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/it-jobs"
                className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-800"
              >
                <RotateCcw className="h-4 w-4" />
                <span>{isVi ? "Đặt lại bộ lọc" : "Reset All Filters"}</span>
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
            {filteredJobs.map((job) => (
              <article
                key={job.id}
                className="group rounded-2xl border border-line bg-card p-5 shadow-2xs transition-all hover:border-brand-700/40 hover:shadow-md sm:p-6"
              >
                <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-start">
                  {/* Left & Main Details */}
                  <div className="flex min-w-0 flex-1 items-start gap-4">
                    <div
                      style={{ backgroundColor: job.company.logoColor }}
                      className="flex h-13 w-13 shrink-0 items-center justify-center rounded-xl text-base font-bold text-white shadow-xs"
                    >
                      {job.company.logoText}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {job.isHot && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-danger-soft px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-danger-ink ring-1 ring-inset ring-danger/20">
                            <Flame className="h-3 w-3 fill-danger text-danger" />
                            HOT
                          </span>
                        )}
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            job.level === "Lead"
                              ? "bg-brand-700 text-white"
                              : job.level === "Senior"
                                ? "bg-brand-200 text-brand-900"
                                : job.level === "Mid-Senior"
                                  ? "bg-brand-100 text-brand-900"
                                  : "bg-brand-50 text-brand-900"
                          }`}
                        >
                          {job.level}
                        </span>
                        <span className="text-xs font-medium text-muted">
                          {job.company.industry}
                        </span>
                      </div>

                      <h2 className="mt-1.5 text-lg font-bold text-ink transition-colors group-hover:text-brand-700 sm:text-xl">
                        <Link href={`/it-jobs/${job.slug}`}>{job.title}</Link>
                      </h2>

                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-body sm:text-sm">
                        <Link
                          href={`/companies#${job.company.slug}`}
                          className="font-semibold text-ink hover:text-brand-700 hover:underline"
                        >
                          {job.company.name}
                        </Link>
                        <span className="inline-flex items-center gap-1 font-bold text-success">
                          <DollarSign className="h-4 w-4 text-success" />
                          {formatSalaryRange(
                            job.salaryMin,
                            job.salaryMax,
                            job.currency,
                          )}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Laptop className="h-3.5 w-3.5 text-brand-700" />
                          {job.workMode}
                        </span>
                        <span className="inline-flex items-center gap-1 text-muted">
                          <MapPin className="h-3.5 w-3.5 text-muted" />
                          {job.city}
                        </span>
                      </div>

                      <p className="mt-3 text-sm leading-relaxed text-body">
                        {job.summary}
                      </p>

                      <div className="mt-4 flex flex-wrap gap-2">
                        {job.skills.map((skill) => (
                          <Link
                            key={`${job.id}-${skill}`}
                            href={buildJobSearchUrl({
                              query: skill,
                              city: citySlug || undefined,
                              searchBySkill: true,
                            })}
                            className="rounded-lg border border-line bg-chip px-2.5 py-1 text-xs font-semibold text-ink-2 transition-colors hover:border-brand-700/40 hover:bg-brand-50 hover:text-brand-700"
                          >
                            {skill}
                          </Link>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Right Actions */}
                  <div className="flex shrink-0 flex-row items-center gap-2.5 border-t border-line pt-4 lg:w-52 lg:flex-col lg:items-stretch lg:border-t-0 lg:pt-0">
                    <Link
                      href={`/career-gap?job=${encodeURIComponent(job.slug)}`}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-brand-800 sm:text-sm lg:flex-none"
                    >
                      <Sparkles className="h-4 w-4 shrink-0 text-white" />
                      <span>{t.sections.analyzeGapCta}</span>
                    </Link>

                    <Link
                      href={`/it-jobs/${job.slug}`}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-line bg-card px-4 py-2.5 text-xs font-semibold text-ink transition-colors hover:bg-brand-50 sm:text-sm lg:flex-none"
                    >
                      <span>{isVi ? "Xem chi tiết" : "View Details"}</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
