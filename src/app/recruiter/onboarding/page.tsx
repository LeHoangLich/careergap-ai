import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { Building2, ShieldAlert } from "lucide-react";
import { RecruiterOnboardingClient } from "@/components/RecruiterOnboardingClient";
import { getAuthenticatedUser } from "@/lib/auth-cookie";
import { prisma } from "@/lib/db";
import { LOCALE_COOKIE, parseLocaleCookie } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Recruiter Onboarding & Verification | CareerGap AI",
  description:
    "Declare your company and upload your business license to verify your employer account.",
};

export default async function RecruiterOnboardingPage() {
  const [user, cookieStore] = await Promise.all([
    getAuthenticatedUser(),
    cookies(),
  ]);
  const isVi = parseLocaleCookie(cookieStore.get(LOCALE_COOKIE)?.value) === "vi";

  const company =
    user?.role === "recruiter" && user.companyId
      ? await prisma.company.findUnique({
          where: { id: user.companyId },
          select: {
            id: true,
            name: true,
            taxCode: true,
            city: true,
            verificationStatus: true,
            rejectionReason: true,
          },
        })
      : null;

  const latestVerification = company
    ? await prisma.companyVerificationRequest.findFirst({
        where: { companyId: company.id },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          documentName: true,
          status: true,
          createdAt: true,
        },
      })
    : null;

  const joinRequest =
    user?.role === "recruiter" && !user.companyId
      ? await prisma.companyJoinRequest.findFirst({
          where: { requesterId: user.id },
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            status: true,
            company: { select: { name: true } },
          },
        })
      : null;

  return (
    <div className="min-h-screen bg-surface pb-16">
      <section className="border-b border-brand-800 bg-brand-700 py-10 text-white">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
            <Building2 className="h-3.5 w-3.5 text-accent-400" />
            {isVi ? "Thiết lập Nhà tuyển dụng" : "Recruiter Onboarding"}
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            {isVi
              ? "Xác minh & Thiết lập Công ty"
              : "Company Verification & Setup"}
          </h1>
        </div>
      </section>

      <div className="mx-auto mt-8 max-w-4xl px-4 sm:px-6 lg:px-8">
        {!user || user.role !== "recruiter" ? (
          <div className="rounded-2xl border border-line bg-card p-8 text-center shadow-2xs">
            <ShieldAlert className="mx-auto h-10 w-10 text-brand-700" />
            <h2 className="mt-3 text-lg font-bold text-ink">
              {!user
                ? isVi
                  ? "Vui lòng đăng nhập bằng tài khoản Nhà tuyển dụng"
                  : "Please sign in with a Recruiter account"
                : isVi
                  ? "Yêu cầu tài khoản Nhà tuyển dụng"
                  : "Recruiter account required"}
            </h2>
            <p className="mt-1.5 text-sm text-muted">
              {isVi
                ? "Đăng nhập bằng tài khoản nhà tuyển dụng để khai báo thông tin công ty và gửi giấy tờ xác minh."
                : "Sign in with a recruiter account to declare your company and submit verification documents."}
            </p>
            <div className="mt-5">
              <Link
                href="/it-jobs"
                className="inline-flex rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-800"
              >
                {isVi ? "Khám phá Việc làm IT" : "Browse IT Jobs"}
              </Link>
            </div>
          </div>
        ) : (
          <RecruiterOnboardingClient
            accountStatus={user.accountStatus}
            initialCompany={company}
            initialVerification={
              latestVerification
                ? {
                    ...latestVerification,
                    createdAt: latestVerification.createdAt.toISOString(),
                  }
                : null
            }
            initialJoinRequest={
              joinRequest
                ? {
                    id: joinRequest.id,
                    status: joinRequest.status,
                    companyName: joinRequest.company.name,
                  }
                : null
            }
          />
        )}
      </div>
    </div>
  );
}
