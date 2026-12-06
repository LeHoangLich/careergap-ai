"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useModalA11y } from "@/lib/use-modal-a11y";
import {
  AlertCircle,
  CheckCircle2,
  FileUp,
  Loader2,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import type { DemoUser } from "@/components/Navbar";

export interface ApplyJobModalProps {
  isOpen: boolean;
  onClose: () => void;
  job: {
    id: string;
    slug: string;
    title: string;
    companyName: string;
  };
  initialCvText?: string;
  initialAnalysisId?: string | null;
  initialMatchScore?: number | null;
  onSubmitted?: (result: { updated: boolean }) => void;
}

interface HistoryItem {
  id: string;
  jobId: string | null;
  cvText?: string | null;
  matchScore?: number | null;
}

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function ApplyJobModal({
  isOpen,
  onClose,
  job,
  initialCvText = "",
  initialAnalysisId = null,
  initialMatchScore = null,
  onSubmitted,
}: ApplyJobModalProps) {
  const { locale, t } = useLanguage();
  const isVi = locale === "vi";
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useModalA11y(isOpen, dialogRef);

  const [user, setUser] = useState<DemoUser | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [cvText, setCvText] = useState(initialCvText);
  const [coverNote, setCoverNote] = useState("");
  const [analysisId, setAnalysisId] = useState<string | null>(initialAnalysisId);
  const [matchScore, setMatchScore] = useState<number | null>(initialMatchScore);
  const [analyzedCvText, setAnalyzedCvText] = useState(
    initialAnalysisId ? initialCvText.trim() : "",
  );
  const [detachedNotice, setDetachedNotice] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedResult, setSubmittedResult] = useState<{
    updated: boolean;
  } | null>(null);

  const busy = uploading || submitting;

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, busy, onClose]);

  useEffect(() => {
    if (!isOpen) return;

    setCvText(initialCvText);
    setCoverNote("");
    setAnalysisId(initialAnalysisId);
    setMatchScore(initialMatchScore);
    setAnalyzedCvText(initialAnalysisId ? initialCvText.trim() : "");
    setDetachedNotice(false);
    setError(null);
    setSubmittedResult(null);

    let active = true;
    setAuthLoading(true);

    async function loadCandidateContext() {
      try {
        const authRes = await fetch("/api/auth/demo", {
          method: "GET",
          cache: "no-store",
        });
        if (!authRes.ok) {
          if (active) setUser(null);
          return;
        }
        const authData = (await authRes.json()) as { user?: DemoUser | null };
        const loadedUser = authData.user ?? null;
        if (!active) return;
        setUser(loadedUser);

        if (loadedUser?.role === "candidate" && !initialCvText) {
          const histRes = await fetch("/api/career-gap/history", {
            method: "GET",
            cache: "no-store",
          });
          if (!histRes.ok || !active) return;
          const histData = (await histRes.json()) as { history?: HistoryItem[] };
          const items = Array.isArray(histData.history) ? histData.history : [];
          if (!active || items.length === 0) return;

          const latestCv = items.find((item) => item.cvText?.trim())?.cvText?.trim();
          const matchingAnalysis = !initialAnalysisId
            ? items.find((item) => item.jobId === job.id)
            : undefined;

          if (matchingAnalysis) {
            const matchedCv = matchingAnalysis.cvText?.trim() ?? "";
            const resolvedCv = matchedCv || latestCv || "";
            if (resolvedCv) {
              setCvText(resolvedCv);
            }
            setAnalysisId(matchingAnalysis.id);
            setMatchScore(
              typeof matchingAnalysis.matchScore === "number"
                ? matchingAnalysis.matchScore
                : null,
            );
            setAnalyzedCvText(matchedCv);
          } else if (latestCv) {
            setCvText(latestCv);
          }
        }
      } catch {
        // Ignore passive fetch errors on open
      } finally {
        if (active) {
          setAuthLoading(false);
        }
      }
    }

    void loadCandidateContext();
    return () => {
      active = false;
    };
  }, [isOpen, job.id, initialCvText, initialAnalysisId, initialMatchScore]);

  if (!isOpen) {
    return null;
  }

  const handleCvTextChange = (nextText: string) => {
    setCvText(nextText);
    if (
      (analysisId || matchScore !== null) &&
      normalizeWhitespace(nextText) !== normalizeWhitespace(analyzedCvText)
    ) {
      setAnalysisId(null);
      setMatchScore(null);
      setDetachedNotice(true);
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || busy) return;

    setError(null);
    setUploading(true);

    try {
      if (file.size > 5 * 1024 * 1024) {
        setError(
          locale === "vi"
            ? "Tệp vượt quá giới hạn 5 MB."
            : "File exceeds the 5 MB limit.",
        );
        return;
      }

      const needsServerParse =
        /\.(pdf|docx|doc|png|jpe?g|webp)$/i.test(file.name) ||
        [
          "application/pdf",
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          "application/msword",
          "image/png",
          "image/jpeg",
          "image/webp",
        ].includes(file.type);

      if (needsServerParse) {
        const formData = new FormData();
        formData.append("file", file);
        const response = await fetch("/api/cv/parse-file", {
          method: "POST",
          body: formData,
        });
        const data = (await response.json().catch(() => null)) as {
          text?: string;
          ocrUnavailable?: boolean;
          code?: string;
          error?: string;
        } | null;

        if (!response.ok || typeof data?.text !== "string") {
          setError(
            data?.error ??
              (locale === "vi"
                ? "Không thể đọc tệp CV."
                : "Failed to parse CV file."),
          );
          return;
        }
        if (data.ocrUnavailable && data.text.trim().length === 0) {
          setError(
            locale === "vi"
              ? "Tệp là ảnh/PDF scan và OCR hiện chưa khả dụng. Vui lòng dán nội dung CV trực tiếp."
              : "This file is a scanned/image CV and OCR is currently unavailable. Please paste your CV text directly.",
          );
          return;
        }
        handleCvTextChange(data.text);
      } else {
        const text = await file.text();
        handleCvTextChange(text.slice(0, 20_000));
      }
    } catch {
      setError(
        locale === "vi"
          ? "Không thể đọc tệp đã chọn."
          : "Could not read the selected file.",
      );
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || user?.role !== "candidate") return;

    setError(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId: job.id,
          cvText,
          coverNote,
          analysisId,
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        updated?: boolean;
        error?: string;
      } | null;

      if (!response.ok) {
        setError(
          data?.error ??
            (locale === "vi"
              ? "Không thể gửi đơn ứng tuyển."
              : "Failed to submit application."),
        );
        return;
      }

      const result = { updated: Boolean(data?.updated) };
      setSubmittedResult(result);
      onSubmitted?.(result);
    } catch {
      setError(
        locale === "vi"
          ? "Lỗi kết nối khi gửi đơn ứng tuyển."
          : "Network error while submitting application.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      onClick={() => !busy && onClose()}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="apply-job-modal-title"
        onClick={(event) => event.stopPropagation()}
        className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-card p-6 text-ink shadow-2xl sm:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
              {job.companyName}
            </span>
            <h2
              id="apply-job-modal-title"
              className="mt-1.5 text-xl font-bold text-ink"
            >
              {t.applications.modalTitle}
            </h2>
            <p className="mt-0.5 text-sm font-medium text-body">{job.title}</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label={isVi ? "Đóng hộp thoại ứng tuyển" : "Close application dialog"}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-chip hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {authLoading ? (
          <div className="flex items-center justify-center py-12 text-muted">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : !user ? (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-xl border border-line bg-chip px-4 py-3.5 text-sm text-body"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
            <span>{t.applications.signInRequired}</span>
          </div>
        ) : user.role !== "candidate" ? (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-xl border border-danger/25 bg-danger-soft px-4 py-3.5 text-sm text-danger-ink"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{t.applications.recruiterNotice}</span>
          </div>
        ) : submittedResult ? (
          <div className="mt-6 space-y-5 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-ink">
                {submittedResult.updated
                  ? t.applications.updateBtn
                  : t.applications.successTitle}
              </h3>
              <p className="mt-1 text-sm text-body">
                {job.title} — {job.companyName}
              </p>
            </div>
            <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
              <Link
                href="/my-applications"
                onClick={onClose}
                className="inline-flex items-center justify-center rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
              >
                {t.applications.viewMyApplications}
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger-ink"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {matchScore !== null && (
              <div className="flex items-center justify-between rounded-xl border border-brand-200 bg-brand-50/70 px-3.5 py-2.5 text-xs font-semibold text-brand-700">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4" />
                  {t.applications.attachedAiScore}
                </span>
                <span className="rounded-full bg-brand-600 px-2.5 py-0.5 text-white">
                  {matchScore}%
                </span>
              </div>
            )}

            {detachedNotice && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl border border-amber-300/60 bg-amber-50/80 px-3.5 py-2.5 text-xs font-medium text-amber-900"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  {isVi
                    ? "Điểm phù hợp AI trước đó đã được gỡ vì nội dung CV đã thay đổi."
                    : "The previous AI match score was detached because your CV changed."}
                </span>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="apply-cv-text"
                  className="block text-xs font-semibold uppercase tracking-wider text-body"
                >
                  {t.applications.cvLabel}
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,.txt,.md"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-chip px-2.5 py-1 text-xs font-semibold text-ink transition-colors hover:bg-card disabled:opacity-60"
                >
                  {uploading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileUp className="h-3.5 w-3.5" />
                  )}
                  {t.applications.uploadPdf}
                </button>
              </div>
              <textarea
                id="apply-cv-text"
                required
                minLength={30}
                rows={7}
                value={cvText}
                onChange={(event) => handleCvTextChange(event.target.value)}
                placeholder={t.applications.cvPlaceholder}
                className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="apply-cover-note"
                className="block text-xs font-semibold uppercase tracking-wider text-body"
              >
                {t.applications.coverNoteLabel}
              </label>
              <textarea
                id="apply-cover-note"
                rows={3}
                maxLength={2000}
                value={coverNote}
                onChange={(event) => setCoverNote(event.target.value)}
                placeholder={t.applications.coverNotePlaceholder}
                className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>

            <button
              type="submit"
              disabled={busy || cvText.trim().length < 30}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              {t.applications.submitBtn}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
