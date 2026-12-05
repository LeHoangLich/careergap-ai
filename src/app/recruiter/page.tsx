import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { Building2, ShieldAlert } from "lucide-react";
import { RecruiterDashboard } from "@/components/RecruiterDashboard";
import { getAuthenticatedUser } from "@/lib/auth-cookie";
import { prisma } from "@/lib/db";
import { LOCALE_COOKIE, parseLocaleCookie } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Recruiter Portal | CareerGap AI",
  description:
    "Manage your company IT job postings and review AI-ranked candidate applications.",
};

export default async function RecruiterPage() {
  const [user, cookieStore] = await Promise.all([
    getAuthenticatedUser(),
    cookies(),
  ]);
  const locale = parseLocaleCookie(cookieStore.get(LOCALE_COOKIE)?.value);
  const isVi = locale === "vi";

  const company =
    user?.role === "recruiter" && user.companyId
      ? await prisma.company.findUnique({
          where: { id: user.companyId },
          select: {
            id: true,
            name: true,
            slug: true,
            city: true,
            verificationStatus: true,
            rejectionReason: true,
            ownerId: true,
          },
        })
      : null;

  return (
    <div className="min-h-screen bg-surface pb-16">
      <section className="border-b border-brand-800 bg-brand-700 py-10 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
            <Building2 className="h-3.5 w-3.5 text-accent-400" />
            {isVi ? "Cổng Nhà tuyển dụng" : "Recruiter Workspace"}
          </span>

          <h1 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            {company
              ? company.name
              : isVi
                ? "Quản lý Tuyển dụng & Hồ sơ AI"
                : "Recruiter Portal & AI Candidate Review"}
          </h1>

          {company?.slug === "careergap-sandbox" && (
            <span className="mt-2 inline-flex rounded-full bg-accent-500 px-3 py-0.5 text-xs font-bold text-brand-950">
              {isVi ? "Môi trường Demo Sandbox" : "Sandbox Demo Environment"}
            </span>
          )}
        </div>
      </section>

      <div className="mx-auto mt-8 max-w-6xl px-4 sm:px-6 lg:px-8">
        {!user || user.role !== "recruiter" ? (
          <div className="rounded-2xl border border-line bg-card p-8 text-center shadow-2xs">
            <ShieldAlert className="mx-auto h-10 w-10 text-brand-700" />
            <h2 className="mt-3 text-lg font-bold text-ink">
              {!user
                ? isVi
                  ? "Vui lòng đăng nhập bằng tài khoản Nhà tuyển dụng"
                  : "Please sign in with a Recruiter account"
                : isVi
                  ? "Trang này chỉ dành cho tài khoản Nhà tuyển dụng"
                  : "Recruiter account required"}
            </h2>
            <p className="mt-1.5 text-sm text-muted">
              {isVi
                ? "Bạn có thể nhấn Sign In trên thanh điều hướng và chọn Demo Recruiter (Sandbox) để trải nghiệm ngay."
                : "Use Sign In in the top bar and select Demo Recruiter (Sandbox) to explore."}
            </p>
            <div className="mt-5">
              <Link
                href="/it-jobs"
                className="inline-flex rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-800"
              >
                {isVi ? "Xem việc làm IT" : "Browse IT Jobs"}
              </Link>
            </div>
          </div>
        ) : user.accountStatus === "registered" ? (
          <div className="rounded-2xl border border-line bg-card p-8 text-center shadow-2xs">
            <ShieldAlert className="mx-auto h-10 w-10 text-amber-600" />
            <h2 className="mt-3 text-lg font-bold text-ink">
              {isVi
                ? "Vui lòng xác thực email trước khi tiếp tục"
                : "Please verify your email first"}
            </h2>
            <p className="mt-1.5 text-sm text-muted">
              {isVi
                ? "Tài khoản nhà tuyển dụng của bạn cần xác thực email trước khi thiết lập hoặc quản lý công ty. Mở liên kết trong email hoặc nhấn nút bên dưới để gửi lại."
                : "Your recruiter account needs email verification before you can set up or manage a company. Open the link in your inbox or click below to resend it."}
            </p>
            <div className="mt-5">
              <Link
                href="/verify-email"
                className="inline-flex rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-800"
              >
                {isVi ? "Xác thực / Gửi lại Email" : "Verify / Resend Email"}
              </Link>
            </div>
          </div>
        ) : !company ? (
          <div className="rounded-2xl border border-line bg-card p-8 text-center shadow-2xs">
            <Building2 className="mx-auto h-10 w-10 text-brand-700" />
            <h2 className="mt-3 text-lg font-bold text-ink">
              {isVi
                ? "Hoàn tất thiết lập hồ sơ công ty"
                : "Complete your company onboarding"}
            </h2>
            <p className="mt-1.5 text-sm text-muted">
              {isVi
                ? "Tạo công ty mới hoặc gửi yêu cầu tham gia công ty hiện có để bắt đầu đăng tin tuyển dụng."
                : "Create a new company profile or request to join an existing company to start posting jobs."}
            </p>
            <div className="mt-5">
              <Link
                href="/recruiter/onboarding"
                className="inline-flex rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-800"
              >
                {isVi ? "Đi tới thiết lập công ty" : "Go to Company Onboarding"}
              </Link>
            </div>
          </div>
        ) : (
          <RecruiterDashboard
            verificationStatus={company.verificationStatus}
            rejectionReason={company.rejectionReason}
            isOwner={company.ownerId === user.id}
          />
        )}
      </div>
    </div>
  );
}
