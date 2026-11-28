import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Clock,
  Sparkles,
  Star,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { LOCALE_COOKIE, parseLocaleCookie } from "@/lib/i18n";
import { formatDisplayDate } from "@/lib/job-filters";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "IT Career Insights & Engineering Blog | CareerGap AI",
  description:
    "Read bilingual guides on AI skill roadmaps, Vietnam IT salary benchmarks, system design interviews, and modern cloud engineering.",
};

export default async function BlogPage() {
  const [cookieStore, articles] = await Promise.all([
    cookies(),
    prisma.article.findMany({
      orderBy: [{ featured: "desc" }, { publishedAt: "desc" }],
    }),
  ]);

  const locale = parseLocaleCookie(cookieStore.get(LOCALE_COOKIE)?.value);
  const isVi = locale === "vi";

  const heroArticle = articles.find((item) => item.featured) ?? articles[0];
  const remainingArticles = heroArticle
    ? articles.filter((item) => item.id !== heroArticle.id)
    : [];

  const categories = Array.from(
    new Set(articles.map((article) => article.category)),
  );

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      {/* Blog Header */}
      <section className="border-b border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 py-12 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/20 px-3 py-1 text-xs font-semibold text-indigo-200 ring-1 ring-inset ring-indigo-400/30">
            <BookOpen className="h-3.5 w-3.5 text-emerald-400" />
            {isVi
              ? "Cẩm nang Phát triển Sự nghiệp IT"
              : "Developer Career & Architecture Journal"}
          </span>

          <h1 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            {isVi
              ? "Góc nhìn Kỹ thuật, Báo cáo Lương & Lộ trình AI"
              : "IT Career Insights, Salary Benchmarks & AI Playbooks"}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
            {isVi
              ? "Tổng hợp phân tích thực chiến giúp lập trình viên Việt Nam nắm bắt xu hướng tuyển dụng, nâng cấp tư duy thiết kế hệ thống và thu hẹp khoảng cách kỹ năng."
              : "Actionable guides helping software engineers benchmark compensation, master system design interviews, and close critical skill gaps."}
          </p>

          {/* Category Pills */}
          <div className="mt-6 flex flex-wrap items-center gap-2">
            {categories.map((category) => (
              <span
                key={category}
                className="rounded-full border border-slate-700 bg-slate-800/80 px-3 py-1 text-xs font-medium text-slate-200"
              >
                {category}
              </span>
            ))}
          </div>
        </div>
      </section>

      <div className="mx-auto mt-10 max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Featured Hero Post */}
        {heroArticle && (
          <article
            id={heroArticle.slug}
            className="scroll-mt-24 overflow-hidden rounded-3xl border border-indigo-200/80 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-7 text-white shadow-xl sm:p-10"
          >
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-3 py-1 font-bold uppercase tracking-wide text-slate-950">
                <Star className="h-3.5 w-3.5 fill-slate-950" />
                {isVi ? "Tiêu điểm" : "Featured"}
              </span>
              <span className="rounded-full bg-white/10 px-3 py-1 font-semibold text-emerald-300 ring-1 ring-inset ring-white/15">
                {heroArticle.category}
              </span>
              <span className="inline-flex items-center gap-1 text-slate-300">
                <Clock className="h-3.5 w-3.5 text-indigo-300" />
                {heroArticle.readTimeMinutes}{" "}
                {isVi ? "phút đọc" : "min read"}
              </span>
              <span className="inline-flex items-center gap-1 text-slate-400">
                <Calendar className="h-3.5 w-3.5" />
                {formatDisplayDate(heroArticle.publishedAt, locale)}
              </span>
            </div>

            <h2 className="mt-5 max-w-3xl text-2xl font-bold leading-tight text-white sm:text-3xl">
              {isVi ? heroArticle.titleVi : heroArticle.title}
            </h2>

            <p className="mt-4 max-w-3xl text-sm leading-relaxed text-slate-200 sm:text-base">
              {isVi ? heroArticle.excerptVi : heroArticle.excerpt}
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                href="/career-gap"
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-sm transition-colors hover:bg-emerald-400"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {isVi
                    ? "Áp dụng ngay với AI Career Gap"
                    : "Test Your CV Against 2026 Roles"}
                </span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/it-jobs"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:border-slate-500 hover:bg-slate-800"
              >
                <span>
                  {isVi ? "Xem việc làm liên quan" : "Browse Matching IT Jobs"}
                </span>
              </Link>
            </div>
          </article>
        )}

        {/* Remaining Articles Grid */}
        <div className="mt-10">
          <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            {isVi
              ? "Tất cả Bài viết Chuyên sâu"
              : "Latest Engineering & Career Guides"}
          </h2>

          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {remainingArticles.map((article) => {
              const title = isVi ? article.titleVi : article.title;
              const excerpt = isVi ? article.excerptVi : article.excerpt;

              return (
                <article
                  key={article.id}
                  id={article.slug}
                  className="scroll-mt-24 flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="rounded-full bg-indigo-50 px-3 py-1 font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-600/15">
                        {article.category}
                      </span>
                      {article.featured && (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                          {isVi ? "Nổi bật" : "Featured"}
                        </span>
                      )}
                    </div>

                    <h3 className="mt-4 text-lg font-bold leading-snug text-slate-900">
                      {title}
                    </h3>

                    <p className="mt-3 text-sm leading-relaxed text-slate-600">
                      {excerpt}
                    </p>
                  </div>

                  <div className="mt-6 border-t border-slate-100 pt-4">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        {article.readTimeMinutes}{" "}
                        {isVi ? "phút đọc" : "min read"}
                      </span>
                      <span>
                        {formatDisplayDate(article.publishedAt, locale)}
                      </span>
                    </div>

                    <Link
                      href="/career-gap"
                      className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 transition-colors hover:text-indigo-500"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
                      <span>
                        {isVi
                          ? "Đánh giá kỹ năng của bạn với AI"
                          : "Benchmark your skills with AI"}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
