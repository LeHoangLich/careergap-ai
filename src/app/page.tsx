import Link from "next/link";
import { cookies } from "next/headers";
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Building2,
  Clock,
  DollarSign,
  FileText,
  Flame,
  Laptop,
  MapPin,
  Sparkles,
  Star,
} from "lucide-react";
import { ExpertiseAccordion } from "@/components/ExpertiseAccordion";
import { HeroSearch } from "@/components/HeroSearch";
import { parseJsonArray, prisma } from "@/lib/db";
import { dictionary, LOCALE_COOKIE, parseLocaleCookie } from "@/lib/i18n";
import { formatDisplayDate, formatSalaryRange } from "@/lib/job-filters";
import { buildJobSearchUrl } from "@/lib/seo-query";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const cookieStore = await cookies();
  const locale = parseLocaleCookie(cookieStore.get(LOCALE_COOKIE)?.value);
  const t = dictionary[locale];
  const isVi = locale === "vi";

  const [
    totalJobs,
    topEmployers,
    hotJobs,
    featuredArticles,
    secondaryArticles,
  ] = await Promise.all([
    prisma.job.count({
      where: { isActive: true, moderationStatus: "approved" },
    }),
    prisma.company.findMany({
      where: { isTopEmployer: true },
      include: {
        _count: {
          select: {
            jobs: { where: { isActive: true, moderationStatus: "approved" } },
          },
        },
      },
      orderBy: [{ rating: "desc" }, { name: "asc" }],
      take: 6,
    }),
    prisma.job.findMany({
      where: { isActive: true, moderationStatus: "approved" },
      include: { company: true },
      orderBy: [{ isHot: "desc" }, { createdAt: "desc" }],
      take: 6,
    }),
    prisma.article.findMany({
      where: { featured: true },
      orderBy: { publishedAt: "desc" },
      take: 2,
    }),
    prisma.article.findMany({
      where: { featured: false },
      orderBy: { publishedAt: "desc" },
      take: 4,
    }),
  ]);

  const quickActions = [
    {
      title: isVi ? "Kiểm tra Career Gap AI" : "AI Career Gap Check",
      subtitle: isVi
        ? "Chấm điểm CV & tạo lộ trình học"
        : "Score CV match & get roadmap",
      href: "/career-gap",
      icon: Sparkles,
      hot: true,
      accent:
        "border-brand-200 bg-brand-50 hover:border-brand-700/40",
      iconBg: "bg-brand-700 text-white",
    },
    {
      title: isVi ? "Trích xuất Kỹ năng CV" : "CV Skill Extractor",
      subtitle: isVi
        ? "Tải lên CV (.pdf, .txt, .md)"
        : "Upload & parse CV skills fast",
      href: "/career-gap#upload",
      icon: FileText,
      hot: false,
      accent: "border-line bg-card hover:border-brand-700/40",
      iconBg: "bg-success-soft text-success",
    },
    {
      title: isVi ? "Nhà tuyển dụng IT Hàng đầu" : "Top IT Employers",
      subtitle: isVi
        ? "Khám phá văn hóa & đãi ngộ"
        : "Explore rated tech workplaces",
      href: "/companies",
      icon: Building2,
      hot: false,
      accent: "border-line bg-card hover:border-brand-700/40",
      iconBg: "bg-brand-50 text-brand-700",
    },
    {
      title: isVi ? "Khám phá Việc làm IT" : "Browse IT Jobs",
      subtitle: isVi
        ? `${totalJobs} vị trí lương USD hấp dẫn`
        : `${totalJobs} curated USD-salary roles`,
      href: "/it-jobs",
      icon: Briefcase,
      hot: false,
      accent: "border-line bg-card hover:border-brand-700/40",
      iconBg: "bg-brand-100 text-brand-900",
    },
    {
      title: isVi ? "Cẩm nang Sự nghiệp IT" : "Career Insights Blog",
      subtitle: isVi
        ? "Xu hướng lương & kiến trúc"
        : "Salary trends & system design",
      href: "/blog",
      icon: BookOpen,
      hot: false,
      accent: "border-line bg-card hover:border-brand-700/40",
      iconBg: "bg-accent-100 text-accent-800",
    },
  ];

  return (
    <div className="bg-surface">
      {/* 1. Hero & Search */}
      <HeroSearch totalJobs={totalJobs} />

      {/* 2. Quick-Action Feature Bar */}
      <section
        aria-label={t.sections.quickActions}
        className="relative z-10 mx-auto -mt-6 max-w-6xl px-4 sm:px-6 lg:px-8"
      >
        <div className="rounded-2xl border border-line bg-card p-4 shadow-lg sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted">
              {t.sections.quickActions}
            </h2>
            <span className="hidden text-xs font-medium text-success sm:inline">
              {isVi
                ? "Tích hợp phân tích khoảng cách kỹ năng AI 2.0"
                : "Powered by AI Skill Gap Engine 2.0"}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {quickActions.map((action) => {
              const Icon = action.icon;
              return (
                <Link
                  key={action.href + action.title}
                  href={action.href}
                  className={`group relative flex flex-col justify-between rounded-xl border p-3.5 transition-all hover:-translate-y-0.5 hover:shadow-md ${action.accent}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`flex h-9 w-9 items-center justify-center rounded-lg ${action.iconBg}`}
                    >
                      <Icon className="h-4.5 w-4.5" />
                    </span>
                    {action.hot && (
                      <span className="rounded-full bg-danger px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white shadow-2xs">
                        HOT
                      </span>
                    )}
                  </div>
                  <div className="mt-3">
                    <p className="text-sm font-bold text-ink transition-colors group-hover:text-brand-700">
                      {action.title}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {action.subtitle}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Top Employers Grid */}
      <section
        aria-labelledby="top-employers-heading"
        className="mx-auto max-w-6xl px-4 pt-14 pb-12 sm:px-6 lg:px-8"
      >
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <span className="inline-flex items-center rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 ring-1 ring-inset ring-brand-700/15">
              {isVi ? "Môi trường Kỹ thuật Xuất sắc" : "Verified Tech Workplaces"}
            </span>
            <h2
              id="top-employers-heading"
              className="mt-2.5 text-2xl font-bold tracking-tight text-ink sm:text-3xl"
            >
              {t.sections.topEmployers}
            </h2>
          </div>
          <Link
            href="/companies"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 transition-colors hover:text-brand-800 hover:underline"
          >
            <span>
              {isVi ? "Xem tất cả công ty" : "Explore all top companies"}
            </span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {topEmployers.map((company) => {
            const companySkills = parseJsonArray(company.skills);
            return (
              <article
                key={company.id}
                className="group flex flex-col justify-between rounded-2xl border border-line bg-card p-5 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-brand-700/40 hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-center gap-3.5">
                      <div
                        style={{ backgroundColor: company.logoColor }}
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-base font-bold tracking-tight text-white shadow-xs"
                      >
                        {company.logoText}
                      </div>
                      <div className="min-w-0">
                        <Link
                          href={`/companies#${company.slug}`}
                          title={company.name}
                          className="block truncate text-base font-bold text-ink transition-colors group-hover:text-brand-700"
                        >
                          {company.name}
                        </Link>
                        <p className="truncate text-xs font-medium text-muted">
                          {company.industry}
                        </p>
                      </div>
                    </div>

                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent-50 px-2.5 py-1 text-xs font-bold text-accent-700 ring-1 ring-inset ring-accent-500/25">
                      <Star className="h-3.5 w-3.5 fill-accent-500 text-accent-500" />
                      {company.rating.toFixed(1)}
                    </span>
                  </div>

                  <p className="mt-3.5 line-clamp-2 text-xs leading-relaxed text-body">
                    {company.description}
                  </p>

                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {companySkills.slice(0, 5).map((skill) => (
                      <Link
                        key={`${company.id}-${skill}`}
                        href={buildJobSearchUrl({
                          query: skill,
                          searchBySkill: true,
                        })}
                        className="rounded-md border border-line bg-chip px-2.5 py-1 text-[11px] font-semibold text-ink-2 transition-colors hover:border-brand-700/40 hover:bg-brand-50 hover:text-brand-700"
                      >
                        {skill}
                      </Link>
                    ))}
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-line pt-3.5 text-xs">
                  <span className="inline-flex items-center gap-1 font-medium text-muted">
                    <MapPin className="h-3.5 w-3.5 text-muted" />
                    {company.city}
                  </span>

                  <div className="flex items-center gap-3">
                    <Link
                      href={`/companies#${company.slug}`}
                      className="font-medium text-body transition-colors hover:text-brand-700 hover:underline"
                    >
                      {t.sections.viewCompany}
                    </Link>
                    <Link
                      href={`/it-jobs?q=${encodeURIComponent(company.slug)}`}
                      className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 font-bold text-brand-700 ring-1 ring-inset ring-brand-700/20 transition-colors hover:bg-brand-100"
                    >
                      <span>
                        {company._count.jobs}{" "}
                        {isVi ? "việc làm" : "open jobs"}
                      </span>
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 4. Hot IT Jobs Preview */}
      <section
        aria-labelledby="hot-jobs-heading"
        className="border-t border-line bg-card py-14 sm:py-16"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-danger-soft px-3 py-1 text-xs font-semibold text-danger-ink ring-1 ring-inset ring-danger/20">
                <Flame className="h-3.5 w-3.5 text-danger" />
                {isVi
                  ? "Cơ hội Tuyển dụng Nổi bật"
                  : "High-Impact Engineering Roles"}
              </span>
              <h2
                id="hot-jobs-heading"
                className="mt-2.5 text-2xl font-bold tracking-tight text-ink sm:text-3xl"
              >
                {isVi ? "Việc làm IT Nổi bật" : "Hot IT Jobs"}
              </h2>
            </div>

            <Link
              href="/it-jobs"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 transition-colors hover:text-brand-800 hover:underline"
            >
              <span>{t.sections.viewAllJobs}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-2">
            {hotJobs.map((job) => {
              const jobSkills = parseJsonArray(job.skills);
              return (
                <article
                  key={job.id}
                  className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-5 shadow-2xs transition-all hover:border-brand-700/40 hover:bg-card hover:shadow-md"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3.5">
                        <div
                          style={{ backgroundColor: job.company.logoColor }}
                          className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white shadow-2xs"
                        >
                          {job.company.logoText}
                        </div>
                        <div className="min-w-0">
                          <Link
                            href={`/it-jobs/${job.slug}`}
                            className="line-clamp-2 text-base font-bold text-ink transition-colors hover:text-brand-700"
                          >
                            {job.title}
                          </Link>
                          <Link
                            href={`/companies#${job.company.slug}`}
                            className="mt-0.5 block truncate text-xs font-medium text-body hover:text-brand-700 hover:underline"
                          >
                            {job.company.name}
                          </Link>
                        </div>
                      </div>

                      {job.isHot && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-danger-soft px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-danger-ink ring-1 ring-inset ring-danger/20">
                          <Flame className="h-3 w-3 fill-danger text-danger" />
                          HOT
                        </span>
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-body">
                      <span className="inline-flex items-center gap-1 font-bold text-success">
                        <DollarSign className="h-3.5 w-3.5 text-success" />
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
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          job.level === "Lead"
                            ? "bg-brand-700 text-white"
                            : job.level === "Senior"
                              ? "bg-brand-200 text-brand-900"
                              : job.level === "Mid-Senior"
                                ? "bg-brand-100 text-brand-900"
                                : job.level === "Fresher"
                                  ? "bg-sky-50 text-sky-800"
                                  : job.level === "Intern"
                                    ? "bg-teal-50 text-teal-800"
                                    : "bg-brand-50 text-brand-900"
                        }`}
                      >
                        {job.level}
                      </span>
                    </div>

                    <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-body">
                      {job.summary}
                    </p>

                    <div className="mt-3.5 flex flex-wrap gap-1.5">
                      {jobSkills.map((skill) => (
                        <Link
                          key={`${job.id}-${skill}`}
                          href={buildJobSearchUrl({
                            query: skill,
                            searchBySkill: true,
                          })}
                          className="rounded-md border border-line bg-chip px-2.5 py-1 text-[11px] font-semibold text-ink-2 transition-colors hover:border-brand-700/40 hover:bg-brand-50 hover:text-brand-700"
                        >
                          {skill}
                        </Link>
                      ))}
                    </div>
                  </div>

                  {/* 2 CTAs: View Details + Analyze Gap */}
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5 border-t border-line pt-4">
                    <Link
                      href={`/it-jobs/${job.slug}`}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-card px-4 py-2 text-xs font-semibold text-ink transition-colors hover:bg-brand-50"
                    >
                      <span>{isVi ? "Xem chi tiết" : "View Details"}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>

                    <Link
                      href={`/career-gap?job=${encodeURIComponent(job.slug)}`}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-brand-800"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-white" />
                      <span>{isVi ? "Phân tích Gap" : "Analyze Gap"}</span>
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. Featured Articles Section */}
      <section
        aria-labelledby="featured-articles-heading"
        className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8"
      >
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <span className="inline-flex items-center rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 ring-1 ring-inset ring-brand-700/15">
              {isVi ? "Góc nhìn Chuyên gia & Dữ liệu" : "Engineering Career Playbooks"}
            </span>
            <h2
              id="featured-articles-heading"
              className="mt-2.5 text-2xl font-bold tracking-tight text-ink sm:text-3xl"
            >
              {t.sections.featuredArticles}
            </h2>
          </div>

          <Link
            href="/blog"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 transition-colors hover:text-brand-800 hover:underline"
          >
            <span>
              {isVi ? "Đọc tất cả bài viết" : "Read all career insights"}
            </span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {/* 2 Large Featured Cards */}
        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {featuredArticles.map((article) => {
            const title = isVi ? article.titleVi : article.title;
            const excerpt = isVi ? article.excerptVi : article.excerpt;
            return (
              <Link
                key={article.id}
                href={`/blog/${article.slug}`}
                className="group flex flex-col justify-between rounded-2xl border border-brand-800 bg-brand-700 p-6 text-white shadow-md transition-all hover:-translate-y-0.5 hover:shadow-xl"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-full bg-white/15 px-2.5 py-1 font-semibold text-white ring-1 ring-inset ring-white/20">
                      {article.category}
                    </span>
                    <span className="inline-flex items-center gap-1 text-white/80">
                      <Clock className="h-3.5 w-3.5 text-accent-400" />
                      {article.readTimeMinutes}{" "}
                      {isVi ? "phút đọc" : "min read"}
                    </span>
                  </div>

                  <h3 className="mt-4 text-lg font-bold leading-snug text-white transition-colors group-hover:underline sm:text-xl">
                    {title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-white/80">
                    {excerpt}
                  </p>
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-white/15 pt-4 text-xs text-white/75">
                  <span>{formatDisplayDate(article.publishedAt, locale)}</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-accent-400 group-hover:translate-x-0.5">
                    {isVi ? "Đọc chi tiết" : "Read article"}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>

        {/* 4 Compact Secondary Cards */}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {secondaryArticles.map((article) => {
            const title = isVi ? article.titleVi : article.title;
            const excerpt = isVi ? article.excerptVi : article.excerpt;
            return (
              <Link
                key={article.id}
                href={`/blog/${article.slug}`}
                className="group flex flex-col justify-between rounded-2xl border border-line bg-card p-4.5 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-brand-700/40 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="rounded-md bg-brand-50 px-2 py-0.5 font-semibold text-brand-700">
                      {article.category}
                    </span>
                    <span className="inline-flex items-center gap-1 text-muted">
                      <Clock className="h-3 w-3" />
                      {article.readTimeMinutes}m
                    </span>
                  </div>

                  <h3 className="mt-3 line-clamp-2 text-sm font-bold leading-snug text-ink transition-colors group-hover:text-brand-700">
                    {title}
                  </h3>
                  <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-body">
                    {excerpt}
                  </p>
                </div>

                <div className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-brand-700">
                  <span>{isVi ? "Xem bài viết" : "Read more"}</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 6. IT Expertise Summary Accordion */}
      <ExpertiseAccordion />
    </div>
  );
}
