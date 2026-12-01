import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { AdminVerificationsClient } from "@/components/AdminVerificationsClient";
import { getAuthenticatedUser } from "@/lib/auth-cookie";
import { LOCALE_COOKIE, parseLocaleCookie } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin Verification Review | CareerGap AI",
  description:
    "Review recruiter company verification documents and manage recruiter accounts.",
};

export default async function AdminVerificationsPage() {
  const [user, cookieStore] = await Promise.all([
    getAuthenticatedUser(),
    cookies(),
  ]);
  const locale = parseLocaleCookie(cookieStore.get(LOCALE_COOKIE)?.value);
  const isVi = locale === "vi";

  return (
    <div className="min-h-screen bg-surface pb-16">
      <section className="border-b border-brand-800 bg-brand-700 py-10 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
            <ShieldCheck className="h-3.5 w-3.5 text-accent-400" />
            {isVi ? "Quản trị Hệ thống" : "Admin Console"}
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            {isVi
              ? "Duyệt Doanh nghiệp & Quản lý Nhà tuyển dụng"
              : "Company Verification & Recruiter Review"}
          </h1>
        </div>
      </section>

      <div className="mx-auto mt-8 max-w-6xl px-4 sm:px-6 lg:px-8">
        {user?.role !== "admin" ? (
          <div className="rounded-2xl border border-border bg-card p-8 text-center shadow-xs">
            <ShieldAlert className="mx-auto h-10 w-10 text-danger" />
            <h2 className="mt-3 text-lg font-bold text-ink">
              {isVi
                ? "403 — Yêu cầu quyền Quản trị viên"
                : "403 — Admin Access Required"}
            </h2>
            <p className="mt-1.5 text-sm text-ink-muted">
              {user
                ? isVi
                  ? "Tài khoản hiện tại không có quyền truy cập trang quản trị."
                  : "Your current account does not have permission to view this page."
                : isVi
                  ? "Vui lòng đăng nhập bằng tài khoản Admin để tiếp tục."
                  : "Please sign in with an Admin account to continue."}
            </p>
            <Link
              href="/"
              className="mt-5 inline-flex rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800"
            >
              {isVi ? "Về trang chủ" : "Back to Home"}
            </Link>
          </div>
        ) : (
          <AdminVerificationsClient
            isVi={isVi}
            adminTier={user.adminTier ?? "moderator"}
          />
        )}
      </div>
    </div>
  );
}
