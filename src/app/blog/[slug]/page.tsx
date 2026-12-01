import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Calendar, Clock, Sparkles } from "lucide-react";
import { prisma } from "@/lib/db";
import { LOCALE_COOKIE, parseLocaleCookie } from "@/lib/i18n";
import { formatDisplayDate } from "@/lib/job-filters";

export const dynamic = "force-dynamic";

export interface BlogDetailPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: BlogDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const article = await prisma.article.findUnique({ where: { slug } });
  if (!article) {
    return { title: "Article Not Found | CareerGap AI" };
  }
  return {
    title: `${article.title} | CareerGap AI`,
    description: article.excerpt,
  };
}

export default async function BlogDetailPage({ params }: BlogDetailPageProps) {
  const [{ slug }, cookieStore] = await Promise.all([params, cookies()]);
  const locale = parseLocaleCookie(cookieStore.get(LOCALE_COOKIE)?.value);
  const isVi = locale === "vi";

  const article = await prisma.article.findUnique({ where: { slug } });
  if (!article) {
    notFound();
  }

  const related = await prisma.article.findMany({
    where: { NOT: { id: article.id } },
    orderBy: { publishedAt: "desc" },
    take: 3,
  });

  const title = isVi ? article.titleVi : article.title;
  const excerpt = isVi ? article.excerptVi : article.excerpt;
  const bodyText = isVi
    ? article.contentVi || article.excerptVi
    : article.content || article.excerpt;
  const paragraphs = bodyText.split(/\n\n+/).filter(Boolean);

  return (
    <div className="min-h-screen bg-surface pb-16">
      <section className="border-b border-brand-800 bg-brand-700 py-10 text-white">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <Link
            href="/blog"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/80 hover:text-accent-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{isVi ? "Quay lại Cẩm nang IT" : "Back to Career Blog"}</span>
          </Link>

          <div className="mt-4 flex flex-wrap items-center gap-2.5 text-xs">
            <span className="rounded-full bg-white/15 px-3 py-1 font-semibold text-white">
              {article.category}
            </span>
            <span className="inline-flex items-center gap-1 text-white/80">
              <Clock className="h-3.5 w-3.5 text-accent-400" />
              {article.readTimeMinutes} {isVi ? "phút đọc" : "min read"}
            </span>
            <span className="inline-flex items-center gap-1 text-white/75">
              <Calendar className="h-3.5 w-3.5" />
              {formatDisplayDate(article.publishedAt, locale)}
            </span>
          </div>

          <h1 className="mt-4 text-2xl font-bold leading-tight text-white sm:text-4xl">
            {title}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-white/85 sm:text-base">
            {excerpt}
          </p>
        </div>
      </section>

      <article className="mx-auto mt-8 max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="space-y-5 rounded-2xl border border-line bg-card p-6 text-sm leading-relaxed text-body shadow-2xs sm:p-9 sm:text-base">
          {paragraphs.map((para, idx) => (
            <p key={idx}>{para}</p>
          ))}

          <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-line pt-6">
            <Link
              href="/career-gap"
              className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-800"
            >
              <Sparkles className="h-4 w-4" />
              <span>
                {isVi
                  ? "Phân tích Career Gap ngay"
                  : "Analyze Your Career Gap"}
              </span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/it-jobs"
              className="inline-flex items-center gap-1.5 rounded-xl border border-line-strong bg-surface px-4 py-2.5 text-sm font-semibold text-ink hover:bg-chip"
            >
              <span>{isVi ? "Khám phá Việc làm IT" : "Browse IT Jobs"}</span>
            </Link>
          </div>
        </div>

        {related.length > 0 && (
          <section className="mt-10">
            <h2 className="text-lg font-bold text-ink">
              {isVi ? "Bài viết liên quan" : "Related Guides"}
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {related.map((item) => (
                <Link
                  key={item.id}
                  href={`/blog/${item.slug}`}
                  className="rounded-2xl border border-line bg-card p-4 shadow-2xs transition-colors hover:border-brand-300"
                >
                  <span className="text-[11px] font-semibold text-brand-700">
                    {item.category}
                  </span>
                  <h3 className="mt-1.5 line-clamp-2 text-sm font-bold text-ink">
                    {isVi ? item.titleVi : item.title}
                  </h3>
                </Link>
              ))}
            </div>
          </section>
        )}
      </article>
    </div>
  );
}
