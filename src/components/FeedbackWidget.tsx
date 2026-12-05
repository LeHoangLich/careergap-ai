"use client";

import React, { useEffect, useRef, useState } from "react";
import { useModalA11y } from "@/lib/use-modal-a11y";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Star,
  X,
} from "lucide-react";
import {
  FEEDBACK_TOPICS,
  validateFeedbackInput,
  type FeedbackTopic,
  type FeedbackValidationErrors,
} from "@/lib/ui-helpers";
import { useLanguage } from "@/components/LanguageProvider";

const TOPIC_LABELS_VI: Record<FeedbackTopic, string> = {
  "Bug Report": "Báo lỗi",
  "Feature Request": "Đề xuất tính năng",
  "AI Accuracy": "Độ chính xác AI",
  General: "Chung",
};

export function FeedbackWidget() {
  const { locale, t } = useLanguage();

  const [isOpen, setIsOpen] = useState(false);
  const [topic, setTopic] = useState<FeedbackTopic>("General");
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [email, setEmail] = useState<string>("");
  const [detail, setDetail] = useState<string>("");
  const [errors, setErrors] = useState<FeedbackValidationErrors>({});
  const [serverError, setServerError] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitted, setSubmitted] = useState<boolean>(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useModalA11y(isOpen, dialogRef);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    const handleAuthChanged = (event: Event) => {
      const customEvent = event as CustomEvent<{ email?: string } | null>;
      const nextEmail = customEvent.detail?.email;
      if (nextEmail) {
        setEmail((prev) => (prev.trim().length === 0 ? nextEmail : prev));
      }
    };

    window.addEventListener("cg-auth-changed", handleAuthChanged);
    return () => {
      window.removeEventListener("cg-auth-changed", handleAuthChanged);
    };
  }, []);

  const resetForm = () => {
    setTopic("General");
    setRating(5);
    setHoverRating(0);
    setDetail("");
    setErrors({});
    setServerError("");
    setSubmitted(false);
  };

  const handleOpen = () => {
    setServerError("");
    setErrors({});
    setIsOpen(true);
  };

  const handleClose = () => {
    setIsOpen(false);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setServerError("");

    const validation = validateFeedbackInput(
      { topic, email, rating, detail },
      locale,
    );

    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    setSubmitting(true);

    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          email: email.trim(),
          rating,
          detail: detail.trim(),
        }),
      });

      if (response.status === 201 || response.ok) {
        setSubmitted(true);
        return;
      }

      const payload = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;
      setServerError(
        payload?.error ??
          (locale === "vi"
            ? "Không thể gửi góp ý lúc này. Vui lòng thử lại."
            : "Unable to submit feedback right now. Please try again."),
      );
    } catch {
      setServerError(
        locale === "vi"
          ? "Lỗi kết nối mạng. Vui lòng thử lại."
          : "Network error while sending feedback. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const activeStars = hoverRating || rating;

  return (
    <>
      {/* Vertical Floating Feedback Tab */}
      <button
        type="button"
        onClick={handleOpen}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        className="fixed top-1/2 right-0 z-40 flex -translate-y-1/2 items-center gap-1.5 rounded-l-xl bg-brand-700 px-2.5 py-3.5 text-xs font-semibold tracking-wide text-white shadow-lg transition-all [writing-mode:vertical-rl] rotate-180 hover:bg-brand-800 hover:pr-3 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:ring-offset-2"
      >
        <MessageSquare className="h-3.5 w-3.5 rotate-90 text-white" />
        <span>{t.feedback.tabLabel}</span>
      </button>

      {/* Accessible Feedback Modal */}
      {isOpen && (
        <div
          onClick={handleClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4 backdrop-blur-xs"
        >
          <div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="feedback-modal-title"
            onClick={(event) => event.stopPropagation()}
            className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-card p-6 text-ink shadow-2xl sm:p-7"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="inline-flex items-center rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
                  CareerGap AI
                </span>
                <h2
                  id="feedback-modal-title"
                  className="mt-1.5 text-xl font-bold text-ink"
                >
                  {t.feedback.modalTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label={locale === "vi" ? "Đóng hộp thoại" : "Close modal"}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-chip hover:text-ink"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {submitted ? (
              <div className="py-8 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-success-soft text-success">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <p className="mt-4 text-base font-semibold text-ink">
                  {t.feedback.thankYou}
                </p>
                <p className="mt-1.5 text-sm text-muted">
                  {locale === "vi"
                    ? "Ý kiến của bạn giúp chúng tôi nâng cấp trải nghiệm tìm việc IT và phân tích kỹ năng AI."
                    : "Your input directly helps us improve IT job matching and AI roadmap accuracy."}
                </p>
                <div className="mt-6 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={resetForm}
                    className="rounded-xl border border-line px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-brand-50"
                  >
                    {locale === "vi" ? "Gửi góp ý khác" : "Send Another"}
                  </button>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="rounded-xl bg-brand-700 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-800"
                  >
                    {locale === "vi" ? "Hoàn tất" : "Done"}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
                {serverError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger-ink"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{serverError}</span>
                  </div>
                )}

                {/* Topic Pills */}
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-body">
                    {locale === "vi" ? "Chủ đề" : "Topic"}
                  </label>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {FEEDBACK_TOPICS.map((item) => {
                      const selected = topic === item;
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => setTopic(item)}
                          aria-pressed={selected}
                          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                            selected
                              ? "bg-brand-700 text-white shadow-xs"
                              : "border border-line-strong bg-card text-ink-2 hover:bg-brand-50"
                          }`}
                        >
                          {locale === "vi" ? TOPIC_LABELS_VI[item] : item}
                        </button>
                      );
                    })}
                  </div>
                  {errors.topic && (
                    <p className="mt-1 text-xs font-medium text-danger-ink">
                      {errors.topic}
                    </p>
                  )}
                </div>

                {/* Star Rating (1-5) */}
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-body">
                    {locale === "vi" ? "Mức độ hài lòng" : "Rating"}
                  </label>
                  <div
                    className="mt-1.5 flex items-center gap-1.5"
                    onMouseLeave={() => setHoverRating(0)}
                  >
                    {[1, 2, 3, 4, 5].map((star) => {
                      const filled = star <= activeStars;
                      return (
                        <button
                          key={star}
                          type="button"
                          onMouseEnter={() => setHoverRating(star)}
                          onClick={() => setRating(star)}
                          aria-label={`${star} ${star === 1 ? "star" : "stars"}`}
                          aria-pressed={rating === star}
                          className="rounded-lg p-1 transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:ring-offset-2"
                        >
                          <Star
                            className={`h-6 w-6 transition-colors ${
                              filled
                                ? "fill-accent-500 text-accent-500"
                                : "text-line-strong"
                            }`}
                          />
                        </button>
                      );
                    })}
                    <span className="ml-2 text-xs font-medium text-muted">
                      {rating}/5
                    </span>
                  </div>
                  {errors.rating && (
                    <p className="mt-1 text-xs font-medium text-danger-ink">
                      {errors.rating}
                    </p>
                  )}
                </div>

                {/* Email Input */}
                <div>
                  <label
                    htmlFor="feedback-email"
                    className="block text-xs font-semibold uppercase tracking-wider text-body"
                  >
                    Email
                  </label>
                  <input
                    id="feedback-email"
                    type="email"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      if (errors.email) {
                        setErrors((prev) => ({ ...prev, email: undefined }));
                      }
                    }}
                    placeholder="developer@example.com"
                    className="mt-1.5 h-11 w-full rounded-xl border border-line-strong bg-card px-3.5 text-sm text-ink placeholder:text-muted focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:ring-offset-2"
                  />
                  {errors.email && (
                    <p className="mt-1 text-xs font-medium text-danger-ink">
                      {errors.email}
                    </p>
                  )}
                </div>

                {/* Detail Textarea */}
                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="feedback-detail"
                      className="block text-xs font-semibold uppercase tracking-wider text-body"
                    >
                      {locale === "vi" ? "Chi tiết góp ý" : "Details"}
                    </label>
                    <span className="text-xs text-muted">
                      {detail.trim().length}/1000
                    </span>
                  </div>
                  <textarea
                    id="feedback-detail"
                    rows={4}
                    value={detail}
                    onChange={(event) => {
                      setDetail(event.target.value);
                      if (errors.detail) {
                        setErrors((prev) => ({ ...prev, detail: undefined }));
                      }
                    }}
                    placeholder={
                      locale === "vi"
                        ? "Chia sẻ trải nghiệm hoặc đề xuất cải thiện (tối thiểu 5 ký tự)..."
                        : "Tell us what worked well or how we can improve (min 5 characters)..."
                    }
                    className="mt-1.5 w-full rounded-xl border border-line-strong bg-card p-3.5 text-sm text-ink placeholder:text-muted focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:ring-offset-2"
                  />
                  {errors.detail && (
                    <p className="mt-1 text-xs font-medium text-danger-ink">
                      {errors.detail}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={handleClose}
                    className="rounded-xl border border-line px-4 py-2.5 text-sm font-medium text-body transition-colors hover:bg-brand-50"
                  >
                    {locale === "vi" ? "Hủy" : "Cancel"}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-800 disabled:opacity-60"
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>{t.feedback.submitBtn}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
