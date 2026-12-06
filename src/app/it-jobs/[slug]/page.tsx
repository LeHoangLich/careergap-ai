import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  Flame,
  Gift,
  Laptop,
  MapPin,
  Sparkles,
  Star,
  Users,
} from "lucide-react";
import { parseJsonArray, prisma } from "@/lib/db";
import { JobApplyButton } from "@/components/JobApplyButton";
import { ReportJobButton } from "@/components/ReportJobButton";
import { dictionary, LOCALE_COOKIE, parseLocaleCookie } from "@/lib/i18n";
import { formatDisplayDate, formatSalaryRange } from "@/lib/job-filters";
import { buildJobSearchUrl } from "@/lib/seo-query";

export const dynamic = "force-dynamic";

export interface JobDetailPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: JobDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const job = await prisma.job.findUnique({
    where: { slug },
    include: { company: true },
  });

  if (!job || job.moderationStatus !== "approved") {
    return {
      title: "Job Not Found | CareerGap AI",
    };
  }

  return {
    title: `${job.title} at ${job.company.name} | CareerGap AI`,
    description: job.summary,
  };
}

export default async function JobDetailPage({ params }: JobDetailPageProps) {
  const [{ slug }, cookieStore] = await Promise.all([params, cookies()]);
  const locale = parseLocaleCookie(cookieStore.get(LOCALE_COOKIE)?.value);
  const t = dictionary[locale];
  const isVi = locale === "vi";

  const job = await prisma.job.findUnique({
    where: { slug },
    include: { company: true },
  });

  if (!job || job.moderationStatus !== "approved") {
    notFound();
  }

  const companyOpenJobsCount = await prisma.job.count({
    where: {
      companyId: job.companyId,
      isActive: true,
      moderationStatus: "approved",
    },
  });

  const skills = parseJsonArray(job.skills);
  const requirements = parseJsonArray(job.requirements);
  const benefits = parseJsonArray(job.benefits);
  const companySkills = parseJsonArray(job.company.skills);

  return (
    <div className="min-h-screen bg-surface pb-16">
      <section className="border-b border-brand-700 bg-gradient-to-br from-brand-800 via-brand-900 to-brand-950 py-10 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-400">
            <Link
              href="/it-jobs"
              className="inline-flex items-center gap-1.5 text-slate-300 transition-colors hover:text-emerald-400"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{t.nav.jobs}</span>
            </Link>
            <span>/</span>
            <Link
              href={`/companies#${job.company.slug}`}
              className="text-slate-300 transition-colors hover:text-emerald-400"
            >
              {job.company.name}
            </Link>
            <span>/</span>
            <span className="truncate text-slate-400">{job.title}</span>
          </div>

          <div className="mt-6 flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="flex items-start gap-4">
              <div
                style={{ backgroundColor: job.company.logoColor }}
                className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl text-xl font-bold text-white shadow-lg ring-1 ring-white/15"
              >
                {job.company.logoText}
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  {job.isHot && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-rose-300 ring-1 ring-inset ring-rose-400/30">
                      <Flame className="h-3.5 w-3.5 text-rose-400" />
                      HOT
                    </span>
                  )}
                  <span className="rounded-full bg-brand-500/20 px-2.5 py-0.5 text-xs font-semibold text-brand-200 ring-1 ring-inset ring-brand-400/30">
                    {job.level}
                  </span>
                </div>

                <h1 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  {job.title}
                </h1>

                <p className="mt-1 text-sm font-medium text-slate-300">
                  <Link
                    href={`/companies#${job.company.slug}`}
                    className="hover:text-emerald-400"
                  >
                    {job.company.name}
                  </Link>{" "}
                  · {job.company.industry}
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-slate-200 sm:text-sm">
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 px-3 py-1 font-bold text-emerald-300 ring-1 ring-inset ring-emerald-400/30">
                    <DollarSign className="h-4 w-4 text-emerald-400" />
                    {formatSalaryRange(
                      job.salaryMin,
                      job.salaryMax,
                      job.currency,
                    )}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-4 w-4 text-brand-400" />
                    {job.city}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Laptop className="h-4 w-4 text-emerald-400" />
                    {job.workMode}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-slate-300">
                    <Calendar className="h-4 w-4 text-slate-400" />
                    {isVi ? "Đăng ngày" : "Posted"}{" "}
                    {formatDisplayDate(job.createdAt, locale)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap gap-3">
              <JobApplyButton
                job={{
                  id: job.id,
                  slug: job.slug,
                  title: job.title,
                  companyName: job.company.name,
                }}
                isActive={job.isActive}
              />
              <ReportJobButton slug={job.slug} isVi={isVi} />
              <Link
                href={`/career-gap?job=${encodeURIComponent(job.slug)}`}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent-500 px-5 py-3 text-sm font-bold text-white shadow-lg transition-colors hover:bg-accent-600"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {isVi
                    ? "Phân tích Khoảng cách Kỹ năng cho Vị trí này"
                    : "Analyze My Career Gap for This Role"}
                </span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content + Company Sidebar */}
      <div className="mx-auto mt-8 grid max-w-6xl grid-cols-1 gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
        {/* Left Column (8 cols) */}
        <div className="space-y-6 lg:col-span-8">
          {/* Prominent AI Career Gap Hero CTA Card */}
          <div className="relative overflow-hidden rounded-2xl border border-brand-200 bg-gradient-to-r from-brand-700 via-brand-800 to-emerald-700 p-6 text-white shadow-md">
            <div className="relative z-10 flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
              <div className="max-w-xl">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-200 backdrop-blur-xs">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-300" />
                  {isVi
                    ? "Đánh giá Mức độ Phù hợp bằng AI"
                    : "AI Role-Readiness Check"}
                </span>
                <h2 className="mt-2.5 text-lg font-bold text-white sm:text-xl">
                  {isVi
                    ? "Phân tích Khoảng cách Kỹ năng của bạn cho vị trí này"
                    : "Analyze My Career Gap for This Role"}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-brand-100 sm:text-sm">
                  {isVi
                    ? `AI sẽ chấm điểm mức độ khớp CV (%) so với bộ kỹ năng yêu cầu (${skills.join(", ")}), chỉ rõ kỹ năng còn thiếu và tạo lộ trình học tập cá nhân hóa cho riêng bạn.`
                    : `CareerGap AI will score your CV match % against this role's exact required stack (${skills.join(", ")}) and generate a step-by-step learning roadmap to close every gap.`}
                </p>
              </div>

              <Link
                href={`/career-gap?job=${encodeURIComponent(job.slug)}`}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-brand-900 shadow-sm transition-transform hover:scale-[1.02] hover:bg-emerald-50"
              >
                <Sparkles className="h-4 w-4 text-brand-700" />
                <span>
                  {isVi ? "Bắt đầu Phân tích ngay" : "Start AI Gap Check"}
                </span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {/* Required Skill Tags */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <h2 className="text-base font-bold text-slate-900">
              {isVi
                ? "Kỹ năng Công nghệ Yêu cầu"
                : "Required Technical Skills"}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {isVi
                ? "Nhấn vào từng kỹ năng để khám phá thêm các vị trí tương tự."
                : "Click any skill tag to explore related developer positions."}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {skills.map((skill) => (
                <Link
                  key={skill}
                  href={buildJobSearchUrl({
                    query: skill,
                    searchBySkill: true,
                  })}
                  className="inline-flex items-center rounded-xl border border-brand-200 bg-brand-50/60 px-3.5 py-1.5 text-xs font-semibold text-brand-700 transition-colors hover:border-brand-400 hover:bg-brand-100"
                >
                  {skill}
                </Link>
              ))}
            </div>
          </section>

          {/* Job Overview & Description */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <h2 className="text-lg font-bold text-slate-900">
              {isVi ? "Tổng quan Công việc" : "Job Overview"}
            </h2>
            <p className="mt-3 rounded-xl border border-slate-100 bg-slate-50 p-4 text-sm font-medium leading-relaxed text-slate-700">
              {job.summary}
            </p>
            <p className="mt-4 text-sm leading-relaxed text-slate-600">
              {job.description}
            </p>
          </section>

          {/* Key Requirements */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <h2 className="text-lg font-bold text-slate-900">
              {isVi
                ? "Yêu cầu Chuyên môn & Kinh nghiệm"
                : "Key Skills & Experience"}
            </h2>
            <ul className="mt-4 space-y-3">
              {requirements.map((item, idx) => (
                <li
                  key={`${job.id}-req-${idx}`}
                  className="flex items-start gap-3 text-sm leading-relaxed text-slate-700"
                >
                  <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0 text-brand-600" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Why You'll Love Working Here / Benefits */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <div className="flex items-center gap-2">
              <Gift className="h-5 w-5 text-emerald-600" />
              <h2 className="text-lg font-bold text-slate-900">
                {isVi
                  ? "Quyền lợi & Đãi ngộ Nổi bật"
                  : "Why You'll Love Working Here"}
              </h2>
            </div>
            <ul className="mt-4 space-y-3">
              {benefits.map((benefit, idx) => (
                <li
                  key={`${job.id}-ben-${idx}`}
                  className="flex items-start gap-3 text-sm leading-relaxed text-slate-700"
                >
                  <Award className="mt-0.5 h-4.5 w-4.5 shrink-0 text-emerald-600" />
                  <span>{benefit}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Right Column: Sticky Company Profile & Gap Action Sidebar (4 cols) */}
        <aside className="space-y-6 lg:col-span-4">
          <div className="sticky top-24 space-y-6">
            {/* Company Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
              <div className="flex items-center gap-3.5">
                <div
                  style={{ backgroundColor: job.company.logoColor }}
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl text-lg font-bold text-white shadow-xs"
                >
                  {job.company.logoText}
                </div>
                <div className="min-w-0">
                  <Link
                    href={`/companies#${job.company.slug}`}
                    className="block truncate text-base font-bold text-slate-900 hover:text-brand-600"
                  >
                    {job.company.name}
                  </Link>
                  <div className="mt-1 flex items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 font-bold text-amber-600">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                      {job.company.rating.toFixed(1)}
                    </span>
                    {job.company.isTopEmployer && (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                        {isVi ? "Nhà tuyển dụng Hàng đầu" : "Top Employer"}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <p className="mt-4 text-xs leading-relaxed text-slate-600">
                {job.company.description}
              </p>

              <dl className="mt-5 space-y-3 border-t border-slate-100 pt-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="inline-flex items-center gap-1.5 text-slate-500">
                    <Building2 className="h-3.5 w-3.5 text-slate-400" />
                    {isVi ? "Lĩnh vực" : "Industry"}
                  </dt>
                  <dd className="font-semibold text-slate-800">
                    {job.company.industry}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <dt className="inline-flex items-center gap-1.5 text-slate-500">
                    <Users className="h-3.5 w-3.5 text-slate-400" />
                    {isVi ? "Quy mô" : "Company size"}
                  </dt>
                  <dd className="font-semibold text-slate-800">
                    {job.company.companySize}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <dt className="inline-flex items-center gap-1.5 text-slate-500">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    {isVi ? "Ngày làm việc" : "Working days"}
                  </dt>
                  <dd className="font-semibold text-slate-800">
                    {job.company.workingDays}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <dt className="inline-flex items-center gap-1.5 text-slate-500">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    {isVi ? "Chính sách OT" : "Overtime policy"}
                  </dt>
                  <dd className="font-semibold text-emerald-700">
                    {job.company.overtimePolicy}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <dt className="inline-flex items-center gap-1.5 text-slate-500">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    {isVi ? "Địa điểm" : "Headquarters"}
                  </dt>
                  <dd className="font-semibold text-slate-800">
                    {job.company.city}, {job.company.country}
                  </dd>
                </div>
              </dl>

              <div className="mt-4 flex flex-wrap gap-1.5">
                {companySkills.map((skill) => (
                  <Link
                    key={`comp-${skill}`}
                    href={buildJobSearchUrl({
                      query: skill,
                      searchBySkill: true,
                    })}
                    className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-brand-50 hover:text-brand-700"
                  >
                    {skill}
                  </Link>
                ))}
              </div>

              <div className="mt-5 flex flex-col gap-2 border-t border-slate-100 pt-4">
                <Link
                  href={`/it-jobs?q=${encodeURIComponent(job.company.slug)}`}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
                >
                  <span>
                    {isVi
                      ? `Xem ${companyOpenJobsCount} việc làm tại ${job.company.name}`
                      : `View ${companyOpenJobsCount} open jobs at ${job.company.name}`}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>

                <Link
                  href={`/companies#${job.company.slug}`}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-brand-300 hover:text-brand-700"
                >
                  <span>{t.sections.viewCompany}</span>
                </Link>
              </div>
            </div>

            {/* Sticky Quick Gap Reminder */}
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                {isVi ? "Sẵn sàng ứng tuyển?" : "Ready to apply with confidence?"}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-emerald-900/80">
                {isVi
                  ? "Kiểm tra ngay những kỹ năng bạn đã đáp ứng và nhận lộ trình học tập từng tuần trước buổi phỏng vấn."
                  : "See which requirements your CV already covers and get a milestone roadmap before your technical interview."}
              </p>
              <Link
                href={`/career-gap?job=${encodeURIComponent(job.slug)}`}
                className="mt-3.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-brand-600"
              >
                <Sparkles className="h-3.5 w-3.5 text-emerald-300" />
                <span>{t.sections.analyzeGapCta}</span>
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
