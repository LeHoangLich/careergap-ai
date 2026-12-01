import Link from "next/link";
import { cookies } from "next/headers";
import { ArrowLeft, Briefcase, FileQuestion } from "lucide-react";
import { LOCALE_COOKIE, parseLocaleCookie } from "@/lib/i18n";

export default async function NotFound() {
  const cookieStore = await cookies();
  const locale = parseLocaleCookie(cookieStore.get(LOCALE_COOKIE)?.value);
  const isVi = locale === "vi";

  return (
    <div className="flex min-h-[calc(100vh-12rem)] items-center justify-center bg-surface px-4 py-16">
      <div className="w-full max-w-lg rounded-2xl border border-line bg-card p-8 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
          <FileQuestion className="h-7 w-7" />
        </div>

        <span className="mt-4 inline-flex items-center rounded-full bg-brand-50 px-3 py-1 text-xs font-bold tracking-wider text-brand-700">
          404
        </span>

        <h1 className="mt-3 text-2xl font-bold tracking-tight text-ink">
          {isVi ? "Không tìm thấy trang" : "Page Not Found"}
        </h1>

        <p className="mt-2 text-sm leading-relaxed text-body">
          {isVi
            ? "Đường dẫn bạn truy cập không tồn tại, đã bị xóa hoặc đã được chuyển sang địa chỉ khác."
            : "The page you are looking for does not exist, was removed, or has moved to a different URL."}
        </p>

        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-800"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{isVi ? "Về trang chủ" : "Back to Home"}</span>
          </Link>

          <Link
            href="/it-jobs"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-line-strong bg-surface px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-chip"
          >
            <Briefcase className="h-4 w-4" />
            <span>{isVi ? "Khám phá việc làm IT" : "Browse IT Jobs"}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
