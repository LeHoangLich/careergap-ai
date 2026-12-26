"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  DollarSign,
  FileText,
  Flame,
  Laptop,
  Loader2,
  MapPin,
  RotateCcw,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import type { ParsedCvProfile } from "@/lib/cv-parser";
import { formatSalaryRange } from "@/lib/job-filters";
import type { JobRecommendation } from "@/lib/job-recommender";
import { SAMPLE_IT_CVS, type SampleCvItem } from "@/lib/sample-cvs";
import { buildJobSearchUrl } from "@/lib/seo-query";

export const CV_HANDOFF_STORAGE_KEY = "careergap_handoff_cv";

export interface CvJobBoardItem {
  id: string;
  slug: string;
  title: string;
  city: string;
  workMode: string;
  level: string;
  salaryMin: number;
  salaryMax: number;
  currency: string;
  summary: string;
  skills: string[];
  isHot: boolean;
  company: {
    slug: string;
    name: string;
    logoText: string;
    logoColor: string;
    industry: string;
  };
}

export interface CvJobMatcherProps {
  jobs: CvJobBoardItem[];
  citySlug: string;
  analyzeGapCta: string;
}

function getTierStyles(tier: JobRecommendation["fitTier"]) {
  if (tier === "strong") {
    return {
      pill: "bg-emerald-50 text-emerald-700 ring-emerald-200",
      bar: "bg-emerald-500",
      labelVi: "Phù hợp cao",
      labelEn: "Strong Fit",
    };
  }
  if (tier === "potential") {
    return {
      pill: "bg-amber-50 text-amber-800 ring-amber-200",
      bar: "bg-amber-500",
      labelVi: "Khá phù hợp",
      labelEn: "Potential Fit",
    };
  }
  return {
    pill: "bg-rose-50 text-rose-700 ring-rose-200",
    bar: "bg-rose-400",
    labelVi: "Cần bổ sung",
    labelEn: "Needs Upskilling",
  };
}

export function CvJobMatcher({
  jobs,
  citySlug,
  analyzeGapCta,
}: CvJobMatcherProps) {
  const { locale } = useLanguage();
  const isVi = locale === "vi";

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pastedCv, setPastedCv] = useState("");
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [extractionNotice, setExtractionNotice] = useState<string | null>(null);

  const [parsedCv, setParsedCv] = useState<ParsedCvProfile | null>(null);
  const [activeCvText, setActiveCvText] = useState<string>("");
  const [recommendations, setRecommendations] = useState<
    JobRecommendation[] | null
  >(null);

  const saveHandoff = (cvText: string, profile: ParsedCvProfile | null) => {
    try {
      sessionStorage.setItem(
        CV_HANDOFF_STORAGE_KEY,
        JSON.stringify({ cvText, parsedCv: profile }),
      );
    } catch {
      // Ignore storage quota errors in restricted browsing modes
    }
  };

  const handleRecommendResponse = async (res: Response) => {
    const data = (await res.json()) as {
      parsedCv?: ParsedCvProfile;
      cvText?: string;
      recommendations?: JobRecommendation[];
      extractionNotice?: string | null;
      error?: string;
    };

    if (!res.ok || !data.recommendations || !data.parsedCv) {
      setError(
        data.error ??
          (isVi
            ? "Không thể phân tích CV. Vui lòng thử lại."
            : "Could not analyze CV. Please try again."),
      );
      return;
    }

    setParsedCv(data.parsedCv);
    setActiveCvText(data.cvText ?? "");
    setRecommendations(data.recommendations);
    setExtractionNotice(data.extractionNotice ?? null);
    saveHandoff(data.cvText ?? "", data.parsedCv);
  };

  const handleFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file || loading) return;

    setLoading(true);
    setError(null);
    setExtractionNotice(null);
    setUploadedFileName(file.name);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("locale", locale);

      const res = await fetch("/api/jobs/recommend", {
        method: "POST",
        body: formData,
      });
      await handleRecommendResponse(res);
    } catch {
      setError(
        isVi
          ? "Lỗi kết nối khi tải CV lên hệ thống."
          : "Network error while uploading your CV.",
      );
    } finally {
      setLoading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleAnalyzePastedCv = async () => {
    if (pastedCv.trim().length < 30 || loading) {
      setError(
        isVi
          ? "Vui lòng dán nội dung CV tối thiểu 30 ký tự."
          : "Please paste at least 30 characters of your CV.",
      );
      return;
    }

    setLoading(true);
    setError(null);
    setExtractionNotice(null);
    setUploadedFileName(null);

    try {
      const res = await fetch("/api/jobs/recommend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cvText: pastedCv.trim(), locale }),
      });
      await handleRecommendResponse(res);
    } catch {
      setError(
        isVi
          ? "Lỗi kết nối khi phân tích CV."
          : "Network error while analyzing your CV.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSelectSampleCv = async (sample: SampleCvItem) => {
    if (loading) return;
    const text = isVi ? sample.cvTextVi : sample.cvTextEn;
    setLoading(true);
    setError(null);
    setExtractionNotice(null);
    setUploadedFileName(sample.fileName);

    try {
      const res = await fetch("/api/jobs/recommend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cvText: text, locale }),
      });
      await handleRecommendResponse(res);
    } catch {
      setError(
        isVi
          ? "Lỗi kết nối khi phân tích CV mẫu."
          : "Network error while analyzing sample CV.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setParsedCv(null);
    setRecommendations(null);
    setActiveCvText("");
    setUploadedFileName(null);
    setError(null);
    setExtractionNotice(null);
  };

  const recBySlug = useMemo(() => {
    if (!recommendations) return null;
    const map = new Map<string, JobRecommendation>();
    for (const rec of recommendations) {
      map.set(rec.slug, rec);
    }
    return map;
  }, [recommendations]);

  const orderedJobs = useMemo(() => {
    if (!recBySlug) return jobs;
    return [...jobs].sort((a, b) => {
      const scoreA = recBySlug.get(a.slug)?.matchScore ?? -1;
      const scoreB = recBySlug.get(b.slug)?.matchScore ?? -1;
      if (scoreB !== scoreA) return scoreB - scoreA;
      return a.title.localeCompare(b.title);
    });
  }, [jobs, recBySlug]);

  return (
    <>
      {/* AI CV Job Matcher Panel */}
      <section className="mt-5 rounded-2xl border border-brand-200 bg-gradient-to-br from-brand-50/70 via-card to-card p-5 shadow-2xs">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-brand-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-brand-800">
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                {isVi ? "Đề xuất việc làm từ CV" : "AI CV Job Matching"}
              </span>
            </div>
            <h2 className="mt-1.5 text-base font-bold text-ink sm:text-lg">
              {isVi
                ? "Tải CV lên để xếp hạng độ phù hợp (%) cho toàn bộ việc làm"
                : "Upload your CV to rank all open jobs by match percentage"}
            </h2>
            <p className="mt-0.5 text-xs text-body sm:text-sm">
              {isVi
                ? "AI bóc tách kỹ năng & số năm kinh nghiệm 1 lần duy nhất, sau đó xếp hạng tất cả công việc từ cao đến thấp."
                : "AI parses your skills and actual experience once, then ranks every open IT role from highest to lowest fit."}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={handleFileChange}
              className="hidden"
              aria-label={isVi ? "Tải lên tệp CV" : "Upload CV file"}
            />
            <button
              type="button"
              disabled={loading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-brand-800 disabled:opacity-60 sm:text-sm"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              <span>
                {loading
                  ? isVi
                    ? "Đang phân tích CV..."
                    : "Analyzing CV..."
                  : isVi
                    ? "Tải CV (.pdf / .docx)"
                    : "Upload CV (.pdf / .docx)"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowPasteBox((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-line-strong bg-card px-3.5 py-2.5 text-xs font-semibold text-ink transition-colors hover:bg-brand-50 sm:text-sm"
            >
              <FileText className="h-4 w-4 text-brand-700" />
              <span>{isVi ? "Hoặc dán CV" : "Or paste CV"}</span>
            </button>

            {recommendations && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 rounded-xl border border-line bg-card px-3 py-2.5 text-xs font-semibold text-muted transition-colors hover:text-danger-ink"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{isVi ? "Đặt lại" : "Reset"}</span>
              </button>
            )}
          </div>
        </div>

        {/* 5 Humanized Sample IT CVs Quick-Picker */}
        <div className="mt-3.5 flex flex-wrap items-center gap-1.5 border-t border-brand-200/70 pt-3">
          <span className="mr-1 text-[11px] font-bold text-muted">
            {isVi ? "Thử nhanh 5 CV IT mẫu:" : "Try 5 realistic IT CVs:"}
          </span>
          {SAMPLE_IT_CVS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              disabled={loading}
              onClick={() => handleSelectSampleCv(sample)}
              title={isVi ? sample.contextVi : sample.contextEn}
              className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-card px-2.5 py-1 text-[11px] font-semibold text-ink-2 transition-colors hover:border-brand-700/40 hover:bg-brand-50 hover:text-brand-700 disabled:opacity-50"
            >
              <span>{sample.candidateName}</span>
              <span className="rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-bold text-brand-700">
                {isVi ? sample.badgeVi : sample.badgeEn}
              </span>
            </button>
          ))}
        </div>

        {showPasteBox && (
          <div className="mt-4 rounded-xl border border-line bg-card p-3.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="cv-matcher-textarea"
                className="text-xs font-semibold text-ink"
              >
                {isVi
                  ? "Dán nội dung CV của bạn (tối thiểu 30 ký tự)"
                  : "Paste your CV text (minimum 30 characters)"}
              </label>
              <button
                type="button"
                onClick={() => setShowPasteBox(false)}
                className="rounded p-1 text-muted hover:bg-chip hover:text-ink"
                aria-label={isVi ? "Đóng" : "Close"}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <textarea
              id="cv-matcher-textarea"
              rows={4}
              value={pastedCv}
              onChange={(e) => setPastedCv(e.target.value)}
              placeholder={
                isVi
                  ? "Dán tóm tắt kinh nghiệm, kỹ năng, dự án hoặc thời gian làm việc..."
                  : "Paste your work experience, skills, projects, and employment dates..."
              }
              className="mt-2 w-full rounded-lg border border-line-strong bg-slate-50/50 p-2.5 text-xs text-ink outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-700/15 sm:text-sm"
            />
            <div className="mt-2.5 flex justify-end">
              <button
                type="button"
                disabled={loading || pastedCv.trim().length < 30}
                onClick={handleAnalyzePastedCv}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-brand-800 disabled:opacity-50"
              >
                {loading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>
                  {isVi ? "Xếp hạng việc làm phù hợp" : "Rank Matching Jobs"}
                </span>
              </button>
            </div>
          </div>
        )}

        {error && (
          <p className="mt-3 rounded-xl bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger-ink ring-1 ring-inset ring-danger/20">
            {error}
          </p>
        )}

        {extractionNotice && (
          <p className="mt-3 rounded-xl bg-warning-soft px-3.5 py-2 text-xs font-medium text-warning-ink ring-1 ring-inset ring-warning/25">
            {extractionNotice}
          </p>
        )}

        {/* Parsed CV Summary Banner */}
        {parsedCv && recommendations && (
          <div className="mt-4 rounded-xl border border-brand-200 bg-card p-3.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                {isVi
                  ? `Đã xếp hạng ${orderedJobs.length} việc làm theo CV`
                  : `Ranked ${orderedJobs.length} jobs for your CV`}
                {uploadedFileName ? ` (${uploadedFileName})` : ""}
              </span>
              {parsedCv.candidateName && (
                <span className="rounded-full bg-chip px-2.5 py-0.5 font-semibold text-ink">
                  {parsedCv.candidateName}
                </span>
              )}
              <span className="rounded-full bg-brand-50 px-2.5 py-0.5 font-bold text-brand-800 ring-1 ring-inset ring-brand-200">
                {parsedCv.totalYearsExperience}{" "}
                {isVi ? "năm kinh nghiệm thực tế" : "actual yrs exp"}
              </span>
              {parsedCv.experienceBreakdown &&
                parsedCv.experienceBreakdown.overlappedMonths > 0 && (
                  <span className="rounded-full bg-warning-soft px-2.5 py-0.5 font-semibold text-warning-ink ring-1 ring-inset ring-warning/25">
                    {isVi
                      ? `Đã loại trừ ${parsedCv.experienceBreakdown.overlappedMonths} tháng làm song song`
                      : `Excluded ${parsedCv.experienceBreakdown.overlappedMonths} overlapping months`}
                  </span>
                )}
              <span className="text-muted">
                · {parsedCv.skills.length}{" "}
                {isVi ? "kỹ năng nhận diện" : "skills detected"}
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Job Cards List */}
      <div className="mt-6 space-y-4">
        {orderedJobs.map((job, idx) => {
          const rec = recBySlug?.get(job.slug);
          const tierStyle = rec ? getTierStyles(rec.fitTier) : null;
          const matchedSet = new Set(
            (rec?.matchedSkills ?? []).map((s) => s.toLowerCase()),
          );

          return (
            <article
              key={job.id}
              className={`group rounded-2xl border bg-card p-5 shadow-2xs transition-all hover:shadow-md sm:p-6 ${
                rec && idx === 0
                  ? "border-emerald-300 ring-1 ring-emerald-200/70"
                  : "border-line hover:border-brand-700/40"
              }`}
            >
              {/* Match Percentage Header Bar when CV is analyzed */}
              {rec && tierStyle && (
                <div className="mb-4 flex flex-col gap-2 rounded-xl border border-line bg-slate-50/70 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex h-6 min-w-7 items-center justify-center rounded-md bg-ink px-1.5 text-xs font-bold text-white">
                      #{idx + 1}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ${tierStyle.pill}`}
                    >
                      {rec.matchScore}% ·{" "}
                      {isVi ? tierStyle.labelVi : tierStyle.labelEn}
                    </span>
                    <span className="text-xs text-muted">
                      {isVi
                        ? `Khớp ${rec.matchedSkills.length}/${rec.matchedSkills.length + rec.missingSkills.length} kỹ năng`
                        : `Matched ${rec.matchedSkills.length}/${rec.matchedSkills.length + rec.missingSkills.length} skills`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 sm:w-44">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full rounded-full transition-all ${tierStyle.bar}`}
                        style={{ width: `${rec.matchScore}%` }}
                      />
                    </div>
                    <span className="w-9 text-right text-xs font-bold text-ink">
                      {rec.matchScore}%
                    </span>
                  </div>
                </div>
              )}

              <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-start">
                {/* Left & Main Details */}
                <div className="flex min-w-0 flex-1 items-start gap-4">
                  <div
                    style={{ backgroundColor: job.company.logoColor }}
                    className="flex h-13 w-13 shrink-0 items-center justify-center rounded-xl text-base font-bold text-white shadow-xs"
                  >
                    {job.company.logoText}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {job.isHot && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-danger-soft px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-danger-ink ring-1 ring-inset ring-danger/20">
                          <Flame className="h-3 w-3 fill-danger text-danger" />
                          HOT
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          job.level === "Lead"
                            ? "bg-brand-700 text-white"
                            : job.level === "Senior"
                              ? "bg-brand-200 text-brand-900"
                              : job.level === "Mid-Senior"
                                ? "bg-brand-100 text-brand-900"
                                : job.level === "Fresher"
                                  ? "bg-sky-50 text-sky-800"
                                  : job.level === "Intern"
                                    ? "bg-teal-50 text-teal-800"
                                    : "bg-brand-50 text-brand-900"
                        }`}
                      >
                        {job.level}
                      </span>
                      <span className="text-xs font-medium text-muted">
                        {job.company.industry}
                      </span>
                    </div>

                    <h2 className="mt-1.5 text-lg font-bold text-ink transition-colors group-hover:text-brand-700 sm:text-xl">
                      <Link href={`/it-jobs/${job.slug}`}>{job.title}</Link>
                    </h2>

                    <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-body sm:text-sm">
                      <Link
                        href={`/companies#${job.company.slug}`}
                        className="font-semibold text-ink hover:text-brand-700 hover:underline"
                      >
                        {job.company.name}
                      </Link>
                      <span className="inline-flex items-center gap-1 font-bold text-success">
                        <DollarSign className="h-4 w-4 text-success" />
                        {formatSalaryRange(
                          job.salaryMin,
                          job.salaryMax,
                          job.currency,
                        )}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Laptop className="h-3.5 w-3.5 text-brand-700" />
                        {job.workMode}
                      </span>
                      <span className="inline-flex items-center gap-1 text-muted">
                        <MapPin className="h-3.5 w-3.5 text-muted" />
                        {job.city}
                      </span>
                    </div>

                    <p className="mt-3 text-sm leading-relaxed text-body">
                      {job.summary}
                    </p>

                    <div className="mt-4 flex flex-wrap gap-2">
                      {job.skills.map((skill) => {
                        const isMatched =
                          rec !== undefined &&
                          matchedSet.has(skill.toLowerCase());
                        const isMissing = rec !== undefined && !isMatched;

                        return (
                          <Link
                            key={`${job.id}-${skill}`}
                            href={buildJobSearchUrl({
                              query: skill,
                              city: citySlug || undefined,
                              searchBySkill: true,
                            })}
                            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                              isMatched
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                : isMissing
                                  ? "border-rose-200/80 bg-rose-50/60 text-rose-700 hover:bg-rose-100/70"
                                  : "border-line bg-chip text-ink-2 hover:border-brand-700/40 hover:bg-brand-50 hover:text-brand-700"
                            }`}
                          >
                            {isMatched ? `✓ ${skill}` : skill}
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Right Actions */}
                <div className="flex shrink-0 flex-row items-center gap-2.5 border-t border-line pt-4 lg:w-52 lg:flex-col lg:items-stretch lg:border-t-0 lg:pt-0">
                  <Link
                    href={`/career-gap?job=${encodeURIComponent(job.slug)}`}
                    onClick={() => {
                      if (activeCvText) {
                        saveHandoff(activeCvText, parsedCv);
                      }
                    }}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-brand-800 sm:text-sm lg:flex-none"
                  >
                    <Sparkles className="h-4 w-4 shrink-0 text-white" />
                    <span>
                      {rec
                        ? isVi
                          ? "Phân tích sâu bằng AI"
                          : "Deep AI Analysis"
                        : analyzeGapCta}
                    </span>
                  </Link>

                  <Link
                    href={`/it-jobs/${job.slug}`}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-line bg-card px-4 py-2.5 text-xs font-semibold text-ink transition-colors hover:bg-brand-50 sm:text-sm lg:flex-none"
                  >
                    <span>{isVi ? "Xem chi tiết" : "View Details"}</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
