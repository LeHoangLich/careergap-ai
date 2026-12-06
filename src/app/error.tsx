"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";

export default function GlobalAppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { locale } = useLanguage();
  const isVi = locale === "vi";

  useEffect(() => {
    console.error("[app-error-boundary]", error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center bg-surface px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-line bg-card p-6 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-danger-soft text-danger-ink">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-ink">
          {isVi ? "Đã xảy ra sự cố không mong muốn" : "Something went wrong"}
        </h2>
        <p className="mt-2 text-sm text-body">
          {isVi
            ? "Hệ thống gặp lỗi tạm thời khi tải dữ liệu. Vui lòng thử lại hoặc quay về trang chủ."
            : "An unexpected error occurred while loading this page. Please try again or return home."}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-800"
          >
            <RotateCcw className="h-4 w-4" />
            <span>{isVi ? "Thử lại" : "Try again"}</span>
          </button>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl border border-line bg-card px-4 py-2.5 text-sm font-semibold text-body transition-colors hover:border-brand-600 hover:text-brand-700"
          >
            <Home className="h-4 w-4" />
            <span>{isVi ? "Trang chủ" : "Home"}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
