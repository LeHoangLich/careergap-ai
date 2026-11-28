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
    prisma.job.count(),
    prisma.company.findMany({
      where: { isTopEmployer: true },
      include: {
        _count: {
          select: { jobs: true },
        },
      },
      orderBy: [{ rating: "desc" }, { name: "asc" }],
      take: 6,
    }),
    prisma.job.findMany({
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
        "border-indigo-200 bg-gradient-to-br from-indigo-50/90 via-white to-emerald-50/70 hover:border-indigo-400",
      iconBg: "bg-indigo-600 text-white",
    },
    {
      title: isVi ? "Trích xuất Kỹ năng CV" : "CV Skill Extractor",
      subtitle: isVi
        ? "Tải lên CV (.pdf, .txt, .md)"
        : "Upload & parse CV skills fast",
      href: "/career-gap#upload",
      icon: FileText,
      hot: false,
      accent: "border-slate-200 bg-white hover:border-indigo-300",
      iconBg: "bg-emerald-500/15 text-emerald-700",
    },
    {
      title: isVi ? "Nhà tuyển dụng IT Hàng đầu" : "Top IT Employers",
      subtitle: isVi
        ? "Khám phá văn hóa & đãi ngộ"
        : "Explore rated tech workplaces",
      href: "/companies",
      icon: Building2,
      hot: false,
      accent: "border-slate-200 bg-white hover:border-indigo-300",
      iconBg: "bg-indigo-500/10 text-indigo-700",
    },
    {
      title: isVi ? "Khám phá Việc làm IT" : "Browse IT Jobs",
      subtitle: isVi
        ? `${totalJobs} vị trí lương USD hấp dẫn`
        : `${totalJobs} curated USD-salary roles`,
      href: "/it-jobs",
      icon: Briefcase,
      hot: false,
      accent: "border-slate-200 bg-white hover:border-indigo-300",
      iconBg: "bg-sky-500/10 text-sky-700",
    },
    {
      title: isVi ? "Cẩm nang Sự nghiệp IT" : "Career Insights Blog",
      subtitle: isVi
        ? "Xu hướng lương & kiến trúc"
        : "Salary trends & system design",
      href: "/blog",
      icon: BookOpen,
      hot: false,
      accent: "border-slate-200 bg-white hover:border-indigo-300",
      iconBg: "bg-amber-500/15 text-amber-700",
    },
  ];

  return (
    <div className="bg-slate-50">
      {/* 1. Hero & Search */}
      <HeroSearch totalJobs={totalJobs} />

      {/* 2. Quick-Action Feature Bar */}
      <section
        aria-label={t.sections.quickActions}
        className="relative z-10 mx-auto -mt-6 max-w-6xl px-4 sm:px-6 lg:px-8"
      >
        <div className="rounded-2xl border border-slate-200/90 bg-white/95 p-4 shadow-lg backdrop-blur-xs sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {t.sections.quickActions}
            </h2>
            <span className="hidden text-xs font-medium text-emerald-700 sm:inline">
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
                      <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-950 shadow-2xs">
                        HOT
                      </span>
                    )}
                  </div>
                  <div className="mt-3">
                    <p className="text-sm font-bold text-slate-900 transition-colors group-hover:text-indigo-600">
                      {action.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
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
            <span className="inline-flex items-center rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-600/15">
              {isVi ? "Môi trường Kỹ thuật Xuất sắc" : "Verified Tech Workplaces"}
            </span>
            <h2
              id="top-employers-heading"
              className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl"
            >
              {t.sections.topEmployers}
            </h2>
          </div>
          <Link
            href="/companies"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 transition-colors hover:text-indigo-500"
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
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5">
                      <div
                        style={{ backgroundColor: company.logoColor }}
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-base font-bold tracking-tight text-white shadow-xs"
                      >
                        {company.logoText}
                      </div>
                      <div className="min-w-0">
                        <Link
                          href={`/companies#${company.slug}`}
                          className="block truncate text-base font-bold text-slate-900 transition-colors group-hover:text-indigo-600"
                        >
                          {company.name}
                        </Link>
                        <p className="truncate text-xs font-medium text-slate-500">
                          {company.industry}
                        </p>
                      </div>
                    </div>

                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700 ring-1 ring-inset ring-amber-500/25">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                      {company.rating.toFixed(1)}
                    </span>
                  </div>

                  <p className="mt-3.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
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
                        className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-indigo-50 hover:text-indigo-700"
                      >
                        {skill}
                      </Link>
                    ))}
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs">
                  <span className="inline-flex items-center gap-1 font-medium text-slate-500">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    {company.city}
                  </span>

                  <div className="flex items-center gap-3">
                    <Link
                      href={`/companies#${company.slug}`}
                      className="font-medium text-slate-600 transition-colors hover:text-indigo-600"
                    >
                      {t.sections.viewCompany}
                    </Link>
                    <Link
                      href={`/it-jobs?q=${encodeURIComponent(company.slug)}`}
                      className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 font-bold text-emerald-700 ring-1 ring-inset ring-emerald-600/20 transition-colors hover:bg-emerald-100"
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
        className="border-t border-slate-200/80 bg-white py-14 sm:py-16"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                <Flame className="h-3.5 w-3.5 text-emerald-600" />
                {isVi
                  ? "Cơ hội Tuyển dụng Nổi bật"
                  : "High-Impact Engineering Roles"}
              </span>
              <h2
                id="hot-jobs-heading"
                className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl"
              >
                {isVi ? "Việc làm IT Nổi bật" : "Hot IT Jobs"}
              </h2>
            </div>

            <Link
              href="/it-jobs"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 transition-colors hover:text-indigo-500"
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
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/40 p-5 shadow-2xs transition-all hover:border-indigo-300 hover:bg-white hover:shadow-md"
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
                            className="line-clamp-2 text-base font-bold text-slate-900 transition-colors hover:text-indigo-600"
                          >
                            {job.title}
                          </Link>
                          <Link
                            href={`/companies#${job.company.slug}`}
                            className="mt-0.5 block truncate text-xs font-medium text-slate-600 hover:text-indigo-600"
                          >
                            {job.company.name}
                          </Link>
                        </div>
                      </div>

                      {job.isHot && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-rose-700 ring-1 ring-inset ring-rose-600/20">
                          <Flame className="h-3 w-3 fill-rose-500 text-rose-500" />
                          HOT
                        </span>
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-slate-600">
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                        <DollarSign className="h-3.5 w-3.5 text-emerald-600" />
                        {formatSalaryRange(
                          job.salaryMin,
                          job.salaryMax,
                          job.currency,
                        )}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Laptop className="h-3.5 w-3.5 text-indigo-500" />
                        {job.workMode}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        {job.city}
                      </span>
                      <span className="rounded-md bg-slate-200/70 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        {job.level}
                      </span>
                    </div>

                    <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-600">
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
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-indigo-400 hover:text-indigo-700"
                        >
                          {skill}
                        </Link>
                      ))}
                    </div>
                  </div>

                  {/* 2 CTAs: View Details + Analyze Gap */}
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200/80 pt-4">
                    <Link
                      href={`/it-jobs/${job.slug}`}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-100"
                    >
                      <span>{isVi ? "Xem chi tiết" : "View Details"}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>

                    <Link
                      href={`/career-gap?job=${encodeURIComponent(job.slug)}`}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-indigo-500"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-emerald-300" />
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
            <span className="inline-flex items-center rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-600/15">
              {isVi ? "Góc nhìn Chuyên gia & Dữ liệu" : "Engineering Career Playbooks"}
            </span>
            <h2
              id="featured-articles-heading"
              className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl"
            >
              {t.sections.featuredArticles}
            </h2>
          </div>

          <Link
            href="/blog"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 transition-colors hover:text-indigo-500"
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
                href={`/blog#${article.slug}`}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 p-6 text-white shadow-md transition-all hover:-translate-y-0.5 hover:shadow-xl"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-full bg-emerald-500/20 px-2.5 py-1 font-semibold text-emerald-300 ring-1 ring-inset ring-emerald-400/30">
                      {article.category}
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-300">
                      <Clock className="h-3.5 w-3.5 text-indigo-300" />
                      {article.readTimeMinutes}{" "}
                      {isVi ? "phút đọc" : "min read"}
                    </span>
                  </div>

                  <h3 className="mt-4 text-lg font-bold leading-snug text-white transition-colors group-hover:text-emerald-300 sm:text-xl">
                    {title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
                    {excerpt}
                  </p>
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-slate-800 pt-4 text-xs text-slate-400">
                  <span>{formatDisplayDate(article.publishedAt, locale)}</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-400 group-hover:translate-x-0.5">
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
                href={`/blog#${article.slug}`}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4.5 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">
                      {article.category}
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-500">
                      <Clock className="h-3 w-3" />
                      {article.readTimeMinutes}m
                    </span>
                  </div>

                  <h3 className="mt-3 line-clamp-2 text-sm font-bold leading-snug text-slate-900 transition-colors group-hover:text-indigo-600">
                    {title}
                  </h3>
                  <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-slate-600">
                    {excerpt}
                  </p>
                </div>

                <div className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600">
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
