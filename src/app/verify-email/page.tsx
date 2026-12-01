"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertCircle, ArrowRight, CheckCircle2, Loader2 } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";

type VerifyState =
  | { status: "loading" }
  | { status: "success"; email: string }
  | { status: "error"; message: string };

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const { locale } = useLanguage();
  const token = searchParams.get("token") ?? "";
  const [state, setState] = useState<VerifyState>(() =>
    token ? { status: "loading" } : { status: "error", message: "" },
  );

  useEffect(() => {
    if (!token) {
      setState({
        status: "error",
        message:
          locale === "vi"
            ? "Liên kết xác thực không hợp lệ hoặc đã hết hạn."
            : "Verification link is invalid or expired.",
      });
      return;
    }

    let active = true;
    async function verify() {
      try {
        const res = await fetch("/api/auth/verify-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          email?: string;
          error?: string;
        } | null;

        if (!active) return;

        if (!res.ok || !data?.ok) {
          setState({
            status: "error",
            message:
              data?.error ||
              (locale === "vi"
                ? "Liên kết xác thực không hợp lệ hoặc đã hết hạn."
                : "Verification link is invalid or expired."),
          });
          return;
        }

        setState({ status: "success", email: data.email ?? "" });
      } catch {
        if (active) {
          setState({
            status: "error",
            message:
              locale === "vi"
                ? "Không thể xác thực email lúc này. Vui lòng thử lại."
                : "Unable to verify email right now. Please try again.",
          });
        }
      }
    }

    void verify();
    return () => {
      active = false;
    };
  }, [token, locale]);

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-lg items-center justify-center px-4 py-12">
      <div className="w-full rounded-2xl border border-line bg-card p-6 text-center shadow-sm sm:p-8">
        {state.status === "loading" && (
          <div className="flex flex-col items-center gap-3 py-6">
            <Loader2 className="h-10 w-10 animate-spin text-brand-700" />
            <h1 className="text-xl font-bold text-ink">
              {locale === "vi"
                ? "Đang xác thực email..."
                : "Verifying your email..."}
            </h1>
            <p className="text-sm text-body">
              {locale === "vi"
                ? "Vui lòng đợi trong giây lát."
                : "Please wait a moment."}
            </p>
          </div>
        )}

        {state.status === "success" && (
          <div className="flex flex-col items-center gap-4 py-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-ink">
                {locale === "vi"
                  ? "Xác thực email thành công!"
                  : "Email verified successfully!"}
              </h1>
              <p className="mt-2 text-sm text-body">
                {locale === "vi"
                  ? `Tài khoản ${state.email} đã được xác thực. Hãy tiếp tục khai báo thông tin công ty để hoàn tất hồ sơ nhà tuyển dụng.`
                  : `Your email ${state.email} is verified. Continue to company setup to complete your recruiter onboarding.`}
              </p>
            </div>
            <Link
              href="/recruiter/onboarding"
              className="mt-2 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-800"
            >
              <span>
                {locale === "vi"
                  ? "Tiếp tục khai báo công ty"
                  : "Continue to Company Setup"}
              </span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}

        {state.status === "error" && (
          <div className="flex flex-col items-center gap-4 py-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-danger-soft text-danger-ink">
              <AlertCircle className="h-7 w-7" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-ink">
                {locale === "vi"
                  ? "Xác thực email thất bại"
                  : "Email verification failed"}
              </h1>
              <p className="mt-2 text-sm text-body">{state.message}</p>
            </div>
            <Link
              href="/"
              className="mt-2 inline-flex h-11 items-center justify-center rounded-xl border border-line-strong bg-card px-5 text-sm font-semibold text-ink transition-colors hover:bg-chip"
            >
              {locale === "vi" ? "Về trang chủ" : "Back to Home"}
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex min-h-[70vh] max-w-lg items-center justify-center px-4 py-12">
          <Loader2 className="h-8 w-8 animate-spin text-brand-700" />
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
