import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import {
  ArrowRight,
  Building2,
  Calendar,
  Clock,
  DollarSign,
  MapPin,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
} from "lucide-react";
import { parseJsonArray, prisma } from "@/lib/db";
import { LOCALE_COOKIE, parseLocaleCookie } from "@/lib/i18n";
import { formatSalaryRange } from "@/lib/job-filters";
import { buildJobSearchUrl } from "@/lib/seo-query";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Top IT Companies in Vietnam | CareerGap AI",
  description:
    "Explore Vietnam's top-rated software employers, engineering culture, tech stacks, OT policies, and open developer roles.",
};

export default async function CompaniesPage() {
  const [cookieStore, companies] = await Promise.all([
    cookies(),
    prisma.company.findMany({
      include: {
        jobs: {
          orderBy: [{ isHot: "desc" }, { createdAt: "desc" }],
        },
      },
      orderBy: [{ rating: "desc" }, { name: "asc" }],
    }),
  ]);

  const locale = parseLocaleCookie(cookieStore.get(LOCALE_COOKIE)?.value);
  const isVi = locale === "vi";

  const totalOpenJobs = companies.reduce(
    (sum, company) => sum + company.jobs.length,
    0,
  );

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      {/* Header Banner */}
      <section className="border-b border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 py-12 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300 ring-1 ring-inset ring-emerald-400/30">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            {isVi
              ? "Nhà tuyển dụng Công nghệ Hàng đầu Việt Nam"
              : "Vietnam Top Tech Employers 2026"}
          </span>

          <h1 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            {isVi
              ? "Công ty IT Hàng đầu & Văn hóa Kỹ thuật"
              : "Top IT Companies & Engineering Hubs"}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
            {isVi
              ? "So sánh tech stack, chính sách làm thêm giờ (OT), đánh giá nội bộ và các vị trí đang tuyển dụng từ các trung tâm R&D và doanh nghiệp công nghệ hàng đầu."
              : "Compare real production tech stacks, working schedules, OT policies, ratings, and open engineering roles across Vietnam's top R&D centers."}
          </p>

          <div className="mt-7 flex flex-wrap gap-3 text-xs font-semibold">
            <div className="rounded-xl border border-slate-700/80 bg-slate-800/70 px-4 py-2.5 text-slate-200">
              <span className="text-emerald-400">{companies.length}</span>{" "}
              {isVi ? "Nhà tuyển dụng tiêu biểu" : "Featured Tech Employers"}
            </div>
            <div className="rounded-xl border border-slate-700/80 bg-slate-800/70 px-4 py-2.5 text-slate-200">
              <span className="text-indigo-400">{totalOpenJobs}</span>{" "}
              {isVi ? "Vị trí đang mở tuyển" : "Open Engineering Roles"}
            </div>
          </div>
        </div>
      </section>

      {/* Company Directory Cards */}
      <div className="mx-auto mt-10 max-w-6xl space-y-6 px-4 sm:px-6 lg:px-8">
        {companies.map((company) => {
          const techStack = parseJsonArray(company.skills);
          return (
            <article
              key={company.id}
              id={company.slug}
              className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs transition-all hover:border-indigo-300 hover:shadow-md sm:p-7"
            >
              <div className="grid grid-cols-1 gap-7 lg:grid-cols-12">
                {/* Company Overview (7 cols) */}
                <div className="lg:col-span-7">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div
                        style={{ backgroundColor: company.logoColor }}
                        className="flex h-15 w-15 shrink-0 items-center justify-center rounded-2xl text-xl font-bold text-white shadow-sm"
                      >
                        {company.logoText}
                      </div>

                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-xl font-bold text-slate-900">
                            {company.name}
                          </h2>
                          {company.isTopEmployer && (
                            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                              Top Employer
                            </span>
                          )}
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-500">
                          <span className="inline-flex items-center gap-1 font-bold text-amber-600">
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                            {company.rating.toFixed(1)} / 5.0
                          </span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1">
                            <Building2 className="h-3.5 w-3.5 text-slate-400" />
                            {company.industry}
                          </span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-slate-400" />
                            {company.city}, {company.country}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <p className="mt-4 text-sm leading-relaxed text-slate-600">
                    {company.description}
                  </p>

                  {/* Metadata Badges: Size, Working Days, OT Policy */}
                  <div className="mt-4 flex flex-wrap gap-2.5 text-xs">
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-medium text-slate-700">
                      <Users className="h-3.5 w-3.5 text-indigo-500" />
                      {company.companySize}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-medium text-slate-700">
                      <Calendar className="h-3.5 w-3.5 text-indigo-500" />
                      {company.workingDays}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 font-semibold text-emerald-800">
                      <Clock className="h-3.5 w-3.5 text-emerald-600" />
                      {company.overtimePolicy}
                    </span>
                  </div>

                  {/* Tech Stack Pills */}
                  <div className="mt-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      {isVi ? "Tech Stack Trọng tâm" : "Core Tech Stack"}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {techStack.map((skill) => (
                        <Link
                          key={`${company.id}-${skill}`}
                          href={buildJobSearchUrl({
                            query: skill,
                            searchBySkill: true,
                          })}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 transition-colors hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-700"
                        >
                          {skill}
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Open Jobs List for this Company (5 cols) */}
                <div className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4.5 lg:col-span-5">
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                        {isVi
                          ? `Vị trí Đang tuyển (${company.jobs.length})`
                          : `Open Positions (${company.jobs.length})`}
                      </h3>
                      <Link
                        href={`/it-jobs?q=${encodeURIComponent(company.slug)}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-500"
                      >
                        <span>
                          {isVi ? "Lọc tất cả" : "Filter on board"}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>

                    <div className="mt-3 space-y-2.5">
                      {company.jobs.map((job) => (
                        <div
                          key={job.id}
                          className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs transition-colors hover:border-indigo-300"
                        >
                          <Link
                            href={`/it-jobs/${job.slug}`}
                            className="block text-sm font-bold text-slate-900 hover:text-indigo-600"
                          >
                            {job.title}
                          </Link>

                          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="inline-flex items-center gap-0.5 font-bold text-emerald-700">
                              <DollarSign className="h-3.5 w-3.5" />
                              {formatSalaryRange(
                                job.salaryMin,
                                job.salaryMax,
                                job.currency,
                              )}
                            </span>
                            <span className="text-slate-500">
                              {job.city} · {job.workMode}
                            </span>
                          </div>

                          <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
                            <Link
                              href={`/it-jobs/${job.slug}`}
                              className="font-semibold text-slate-600 hover:text-indigo-600"
                            >
                              {isVi ? "Chi tiết" : "View role"}
                            </Link>
                            <Link
                              href={`/career-gap?job=${encodeURIComponent(job.slug)}`}
                              className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-500"
                            >
                              <Sparkles className="h-3 w-3 text-emerald-500" />
                              <span>
                                {isVi ? "Phân tích Gap" : "Analyze Gap"}
                              </span>
                            </Link>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
