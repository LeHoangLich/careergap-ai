"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Mail,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";

type VerifyState =
  | { status: "no_token" }
  | { status: "loading" }
  | { status: "success"; email: string }
  | { status: "error"; kind: "invalid_token" | "network"; serverMessage?: string };

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const { locale } = useLanguage();
  const isVi = locale === "vi";
  const token = searchParams.get("token") ?? "";
  const [state, setState] = useState<VerifyState>(() =>
    token ? { status: "loading" } : { status: "no_token" },
  );
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);
  const [devVerifyUrl, setDevVerifyUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setState({ status: "no_token" });
      return;
    }

    setState({ status: "loading" });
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
            kind: "invalid_token",
            serverMessage: data?.error,
          });
          return;
        }

        setState({ status: "success", email: data.email ?? "" });
      } catch {
        if (active) {
          setState({ status: "error", kind: "network" });
        }
      }
    }

    void verify();
    return () => {
      active = false;
    };
  }, [token]);

  const handleResendVerification = async () => {
    if (resending) return;
    setResending(true);
    setResendMessage(null);
    setResendError(null);
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        devVerificationUrl?: string;
      } | null;

      if (!res.ok || !data?.ok) {
        setResendError(
          data?.error ||
            (isVi
              ? "Không thể gửi lại email xác thực. Vui lòng đảm bảo bạn đang đăng nhập bằng tài khoản nhà tuyển dụng chưa xác thực."
              : "Could not resend verification email. Please make sure you are signed in with an unverified recruiter account."),
        );
        return;
      }

      setResendMessage(
        isVi
          ? "Đã gửi lại liên kết xác thực! Vui lòng kiểm tra hộp thư của bạn."
          : "Verification link resent! Please check your email inbox.",
      );
      if (data.devVerificationUrl) {
        setDevVerifyUrl(data.devVerificationUrl);
      }
    } catch {
      setResendError(
        isVi
          ? "Lỗi kết nối khi gửi lại email xác thực."
          : "Network error while resending verification email.",
      );
    } finally {
      setResending(false);
    }
  };

  const renderResendBox = () => (
    <div className="mt-2 flex w-full flex-col items-center gap-3">
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => void handleResendVerification()}
          disabled={resending}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-800 disabled:opacity-60"
        >
          {resending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Mail className="h-4 w-4" />
          )}
          <span>
            {isVi ? "Gửi lại email xác thực" : "Resend Verification Email"}
          </span>
        </button>
        <Link
          href="/"
          className="inline-flex h-11 items-center justify-center rounded-xl border border-line-strong bg-card px-5 text-sm font-semibold text-ink transition-colors hover:bg-chip"
        >
          {isVi ? "Về trang chủ" : "Back to Home"}
        </Link>
      </div>
      {resendMessage && (
        <p className="rounded-xl bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700">
          {resendMessage}
        </p>
      )}
      {devVerifyUrl && (
        <Link
          href={devVerifyUrl}
          className="text-xs font-semibold text-brand-700 underline hover:text-brand-800"
        >
          {isVi
            ? "Mở liên kết xác thực (Dev Preview)"
            : "Open Verification Link (Dev Preview)"}
        </Link>
      )}
      {resendError && (
        <p className="rounded-xl bg-danger-soft px-3.5 py-2 text-xs font-semibold text-danger-ink">
          {resendError}
        </p>
      )}
    </div>
  );

  const errorMessage =
    state.status === "error"
      ? state.serverMessage ||
        (state.kind === "network"
          ? isVi
            ? "Không thể xác thực email lúc này. Vui lòng thử lại."
            : "Unable to verify email right now. Please try again."
          : isVi
            ? "Liên kết xác thực không hợp lệ hoặc đã hết hạn."
            : "Verification link is invalid or expired.")
      : "";

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-lg items-center justify-center px-4 py-12">
      <div className="w-full rounded-2xl border border-line bg-card p-6 text-center shadow-sm sm:p-8">
        {state.status === "loading" && (
          <div className="flex flex-col items-center gap-3 py-6">
            <Loader2 className="h-10 w-10 animate-spin text-brand-700" />
            <h1 className="text-xl font-bold text-ink">
              {isVi ? "Đang xác thực email..." : "Verifying your email..."}
            </h1>
            <p className="text-sm text-body">
              {isVi
                ? "Vui lòng đợi trong giây lát."
                : "Please wait a moment."}
            </p>
          </div>
        )}

        {state.status === "no_token" && (
          <div className="flex flex-col items-center gap-4 py-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-700">
              <Mail className="h-7 w-7" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-ink">
                {isVi
                  ? "Kiểm tra hộp thư để xác thực email"
                  : "Check your inbox to verify your email"}
              </h1>
              <p className="mt-2 text-sm text-body">
                {isVi
                  ? "Mở liên kết xác thực đã được gửi tới email của bạn, hoặc nhấn nút bên dưới để nhận liên kết mới."
                  : "Open the verification link sent to your email address, or click below to request a new link."}
              </p>
            </div>
            {renderResendBox()}
          </div>
        )}

        {state.status === "success" && (
          <div className="flex flex-col items-center gap-4 py-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-ink">
                {isVi
                  ? "Xác thực email thành công!"
                  : "Email verified successfully!"}
              </h1>
              <p className="mt-2 text-sm text-body">
                {isVi
                  ? `Tài khoản ${state.email} đã được xác thực. Hãy tiếp tục khai báo thông tin công ty để hoàn tất hồ sơ nhà tuyển dụng.`
                  : `Your email ${state.email} is verified. Continue to company setup to complete your recruiter onboarding.`}
              </p>
            </div>
            <Link
              href="/recruiter/onboarding"
              className="mt-2 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-800"
            >
              <span>
                {isVi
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
                {isVi
                  ? "Xác thực email thất bại"
                  : "Email verification failed"}
              </h1>
              <p className="mt-2 text-sm text-body">{errorMessage}</p>
            </div>
            {renderResendBox()}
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
