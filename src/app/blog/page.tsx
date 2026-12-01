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
    <div className="min-h-screen bg-surface pb-16">
      {/* Blog Header */}
      <section className="border-b border-brand-800 bg-brand-700 py-12 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white ring-1 ring-inset ring-white/20">
            <BookOpen className="h-3.5 w-3.5 text-accent-400" />
            {isVi
              ? "Cẩm nang Phát triển Sự nghiệp IT"
              : "Developer Career & Architecture Journal"}
          </span>

          <h1 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            {isVi
              ? "Góc nhìn Kỹ thuật, Báo cáo Lương & Lộ trình AI"
              : "IT Career Insights, Salary Benchmarks & AI Playbooks"}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/80 sm:text-base">
            {isVi
              ? "Tổng hợp phân tích thực chiến giúp lập trình viên Việt Nam nắm bắt xu hướng tuyển dụng, nâng cấp tư duy thiết kế hệ thống và thu hẹp khoảng cách kỹ năng."
              : "Actionable guides helping software engineers benchmark compensation, master system design interviews, and close critical skill gaps."}
          </p>

          {/* Category Pills */}
          <div className="mt-6 flex flex-wrap items-center gap-2">
            {categories.map((category) => (
              <span
                key={category}
                className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-white"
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
            className="scroll-mt-24 overflow-hidden rounded-3xl border border-brand-800 bg-brand-700 p-7 text-white shadow-xl sm:p-10"
          >
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <span className="inline-flex items-center gap-1 rounded-full bg-accent-500 px-3 py-1 font-bold uppercase tracking-wide text-brand-950">
                <Star className="h-3.5 w-3.5 fill-brand-950" />
                {isVi ? "Tiêu điểm" : "Featured"}
              </span>
              <span className="rounded-full bg-white/10 px-3 py-1 font-semibold text-white ring-1 ring-inset ring-white/15">
                {heroArticle.category}
              </span>
              <span className="inline-flex items-center gap-1 text-white/80">
                <Clock className="h-3.5 w-3.5 text-accent-400" />
                {heroArticle.readTimeMinutes}{" "}
                {isVi ? "phút đọc" : "min read"}
              </span>
              <span className="inline-flex items-center gap-1 text-white/75">
                <Calendar className="h-3.5 w-3.5" />
                {formatDisplayDate(heroArticle.publishedAt, locale)}
              </span>
            </div>

            <h2 className="mt-5 max-w-3xl text-2xl font-bold leading-tight text-white sm:text-3xl">
              {isVi ? heroArticle.titleVi : heroArticle.title}
            </h2>

            <p className="mt-4 max-w-3xl text-sm leading-relaxed text-white/85 sm:text-base">
              {isVi ? heroArticle.excerptVi : heroArticle.excerpt}
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                href={`/blog/${heroArticle.slug}`}
                className="inline-flex items-center gap-2 rounded-xl bg-accent-500 px-5 py-2.5 text-sm font-bold text-brand-950 shadow-sm transition-colors hover:bg-accent-400"
              >
                <span>
                  {isVi ? "Đọc toàn văn bài viết" : "Read Full Guide"}
                </span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/career-gap"
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/20"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {isVi
                    ? "Áp dụng ngay với AI Career Gap"
                    : "Test Your CV Against 2026 Roles"}
                </span>
              </Link>
              <Link
                href="/it-jobs"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/20"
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
          <h2 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">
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
                  className="scroll-mt-24 flex flex-col justify-between rounded-2xl border border-line bg-card p-6 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-brand-700/40 hover:shadow-md"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="rounded-full bg-brand-50 px-3 py-1 font-semibold text-brand-700 ring-1 ring-inset ring-brand-700/15">
                        {article.category}
                      </span>
                      {article.featured && (
                        <span className="rounded-full bg-accent-50 px-2.5 py-0.5 text-[11px] font-bold text-accent-700">
                          {isVi ? "Nổi bật" : "Featured"}
                        </span>
                      )}
                    </div>

                    <h3 className="mt-4 text-lg font-bold leading-snug text-ink">
                      {title}
                    </h3>

                    <p className="mt-3 text-sm leading-relaxed text-body">
                      {excerpt}
                    </p>
                  </div>

                  <div className="mt-6 border-t border-line pt-4">
                    <div className="flex items-center justify-between text-xs text-muted">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-muted" />
                        {article.readTimeMinutes}{" "}
                        {isVi ? "phút đọc" : "min read"}
                      </span>
                      <span>
                        {formatDisplayDate(article.publishedAt, locale)}
                      </span>
                    </div>

                    <Link
                      href={`/blog/${article.slug}`}
                      className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 transition-colors hover:text-brand-800 hover:underline"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-brand-700" />
                      <span>
                        {isVi ? "Đọc chi tiết bài viết" : "Read full article"}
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
