"use client";

import React, { useEffect, useRef, useState } from "react";
import { Flag, X } from "lucide-react";
import { useModalA11y } from "@/lib/use-modal-a11y";

const REPORT_REASONS = [
  {
    en: "Fake job / Scam / Upfront fee",
    vi: "Tin giả / Lừa đảo / Thu phí",
  },
  {
    en: "Inaccurate or misleading details",
    vi: "Thông tin sai sự thật",
  },
  {
    en: "Spam / Duplicate posting",
    vi: "Spam / Trùng lặp",
  },
  {
    en: "Inappropriate content",
    vi: "Nội dung không phù hợp",
  },
];

export function ReportJobButton({
  slug,
  isVi,
}: {
  slug: string;
  isVi: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(
    isVi ? REPORT_REASONS[0].vi : REPORT_REASONS[0].en,
  );
  const [detail, setDetail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useModalA11y(open, dialogRef);

  useEffect(() => {
    setReason(isVi ? REPORT_REASONS[0].vi : REPORT_REASONS[0].en);
  }, [isVi]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, submitting]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/jobs/${encodeURIComponent(slug)}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, detail }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(
          data.error ||
            (isVi ? "Không thể gửi báo cáo." : "Failed to submit report."),
        );
        return;
      }
      setMessage(
        isVi
          ? "Đã gửi báo cáo. Cảm ơn bạn!"
          : "Report submitted. Thank you!",
      );
      setDetail("");
      setTimeout(() => {
        setOpen(false);
        setMessage(null);
      }, 1200);
    } catch {
      setError(isVi ? "Lỗi kết nối." : "Network error.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-3 text-sm font-medium text-slate-200 transition-colors hover:border-rose-500/60 hover:text-rose-300"
      >
        <Flag className="h-4 w-4" />
        <span>{isVi ? "Báo cáo tin" : "Report Job"}</span>
      </button>

      {open && (
        <div
          onClick={() => !submitting && setOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-job-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 id="report-job-modal-title" className="text-base font-bold">
                {isVi ? "Báo cáo tin tuyển dụng" : "Report Job Posting"}
              </h3>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={
                  isVi ? "Đóng hộp thoại báo cáo" : "Close report dialog"
                }
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {isVi ? "Lý do" : "Reason"}
                </label>
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {REPORT_REASONS.map((r) => {
                    const label = isVi ? r.vi : r.en;
                    return (
                      <option key={r.en} value={label}>
                        {label}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {isVi ? "Chi tiết thêm (tuỳ chọn)" : "Details (optional)"}
                </label>
                <textarea
                  rows={3}
                  value={detail}
                  onChange={(e) => setDetail(e.target.value)}
                  placeholder={
                    isVi
                      ? "Mô tả dấu hiệu vi phạm..."
                      : "Describe the issue..."
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              {error && <p className="text-xs text-rose-600">{error}</p>}
              {message && <p className="text-xs text-emerald-600">{message}</p>}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {isVi ? "Huỷ" : "Cancel"}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  {submitting
                    ? isVi
                      ? "Đang gửi..."
                      : "Submitting..."
                    : isVi
                      ? "Gửi báo cáo"
                      : "Submit Report"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
