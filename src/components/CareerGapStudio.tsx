"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Briefcase,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Cpu,
  DatabaseZap,
  Download,
  ExternalLink,
  FileText,
  History,
  Layers,
  Loader2,
  Plus,
  Quote,
  RotateCcw,
  Sparkles,
  Target,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Upload,
  Wand2,
  X,
  XCircle,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { ApplyJobModal } from "@/components/ApplyJobModal";
import type { GapAnalysisResult, RoadmapMilestone } from "@/lib/gap-analyzer";
import type { CvBulletSuggestion } from "@/lib/cv-rewriter";
import type { SkillAssessment } from "@/lib/scoring-engine";
import { formatDisplayDate, formatSalaryRange } from "@/lib/job-filters";
import {
  buildExportFilename,
  formatAnalysisMarkdown,
} from "@/lib/roadmap-export";
import { mergePendingCustomSkills } from "@/lib/ui-helpers";
import {
  CAREER_LEVELS,
  normalizeCareerLevel,
  type CareerLevel,
} from "@/lib/rubric";
import { CV_HANDOFF_STORAGE_KEY } from "@/components/CvJobMatcher";
import type { ParsedCvProfile } from "@/lib/cv-parser";
import { SAMPLE_IT_CVS } from "@/lib/sample-cvs";
import {
  COMPANY_TYPE_OPTIONS,
  DEFAULT_ROADMAP_CONTEXT,
  HOURS_PER_WEEK_OPTIONS,
  TARGET_WEEKS_OPTIONS,
  getRoadmapBudgetHours,
  type RoadmapContext,
} from "@/lib/roadmap-context";
import { CHART } from "@/lib/chart-colors";
import { computeGapDiff } from "@/lib/gap-diff";

export { mergePendingCustomSkills };

export interface StudioJobOption {
  id: string;
  slug: string;
  title: string;
  level: string;
  skills: string[];
  city?: string;
  salaryMin?: number;
  salaryMax?: number;
  currency?: string;
  company: {
    name: string;
    logoText?: string;
    logoColor?: string;
  };
}

export interface StudioAnalysisRecord
  extends Omit<GapAnalysisResult, "skillAssessments" | "totalGapHours"> {
  id: string;
  targetRole: string;
  targetLevel?: string | null;
  roadmapContext?: RoadmapContext | null;
  currentSkills: string[];
  completedActions?: string[];
  cvText?: string;
  jdText?: string;
  skillAssessments?: SkillAssessment[];
  totalGapHours?: number;
  cached?: boolean;
  jobId: string | null;
  job: {
    title: string;
    slug: string;
    company: {
      name: string;
    };
  } | null;
  createdAt: string;
}

export interface CareerGapStudioProps {
  jobs: StudioJobOption[];
  popularSkills: string[];
  initialJobSlug?: string;
}

type TargetMode = "job" | "custom";

const SAMPLE_CV_EN = `NGUYEN MINH KHOA — Full-Stack & Cloud Software Engineer
Ho Chi Minh City, Vietnam | demo@careergapai.vn

PROFESSIONAL SUMMARY
Software Engineer with 4+ years of production experience building web applications and distributed backends with TypeScript, React, Next.js, and Node.js. Strong hands-on expertise in PostgreSQL schema optimization, REST API architecture, Docker containerization, and automated CI/CD pipelines. Familiar with AWS cloud infrastructure and basic Kubernetes deployments; currently learning Python for AI/LLM workflows.

EXPERIENCE
• Senior Full-Stack Engineer — Architected customer-facing portals in React, Next.js, TypeScript, and Tailwind CSS serving 250k+ monthly users.
• Backend Developer — Built resilient Node.js microservices backed by PostgreSQL, SQL, and Redis with Git-based CI/CD automation.`;

const SAMPLE_CV_VI = `NGUYỄN MINH KHOA — Kỹ sư Phần mềm Full-Stack & Cloud
TP. Hồ Chí Minh, Việt Nam | demo@careergapai.vn

TÓM TẮT CHUYÊN MÔN
Kỹ sư phần mềm với hơn 4 năm kinh nghiệm phát triển ứng dụng web và hệ thống backend phân tán bằng TypeScript, React, Next.js và Node.js. Thành thạo thiết kế cơ sở dữ liệu PostgreSQL, xây dựng REST API, đóng gói dịch vụ với Docker và vận hành CI/CD. Đang làm quen với hạ tầng AWS và cấu hình Kubernetes cơ bản; mới học Python để tích hợp các tác vụ AI/LLM.

KINH NGHIỆM LÀM VIỆC
• Senior Full-Stack Engineer — Phát triển nền tảng giao diện hiệu năng cao với React, Next.js, TypeScript và Tailwind CSS.
• Backend Developer — Xây dựng hệ thống Microservices trên Node.js, PostgreSQL, SQL, Redis và quản lý mã nguồn bằng Git.`;

export { extractReadablePdfText } from "@/lib/pdf-client-fallback";

function getScoreTheme(score: number) {
  if (score >= 75) {
    return {
      level: "high" as const,
      stroke: CHART.level.high,
      track: CHART.track,
      badgeBg: "bg-success-soft text-success ring-success/20",
      scoreText: "text-success",
      labelEn: "Strong Role Fit",
      labelVi: "Độ phù hợp Cao",
    };
  }
  if (score >= 50) {
    return {
      level: "mid" as const,
      stroke: CHART.level.mid,
      track: CHART.track,
      badgeBg: "bg-warning-soft text-warning-ink ring-warning/25",
      scoreText: "text-warning-ink",
      labelEn: "Promising Fit — Actionable Gaps",
      labelVi: "Khá phù hợp — Có thể bứt phá",
    };
  }
  return {
    level: "low" as const,
    stroke: CHART.level.low,
    track: CHART.track,
    badgeBg: "bg-danger-soft text-danger-ink ring-danger/25",
    scoreText: "text-danger-ink",
    labelEn: "High Growth Opportunity",
    labelVi: "Cần bổ sung Kỹ năng Trọng tâm",
  };
}

function getProviderLabel(
  provider: "deepseek" | "gemini" | "openai" | "mock",
  isVi = false,
): string {
  if (provider === "deepseek") return "DeepSeek AI";
  if (provider === "gemini") return "Gemini AI";
  if (provider === "openai") return "OpenAI";
  return isVi ? "Ước lượng Offline" : "Offline Estimate";
}

function getPriorityStyle(priority: RoadmapMilestone["priority"]): string {
  if (priority === "High") {
    return "bg-danger text-white ring-danger";
  }
  if (priority === "Medium") {
    return "bg-warning-soft text-warning-ink ring-warning/25";
  }
  return "bg-chip text-ink-2 ring-line-strong";
}

function completedListToMap(list?: string[]): Record<string, boolean> {
  if (!Array.isArray(list)) return {};
  const map: Record<string, boolean> = {};
  for (const key of list) {
    if (typeof key === "string" && key.trim()) {
      map[key] = true;
    }
  }
  return map;
}

function checkedMapToList(map: Record<string, boolean>): string[] {
  return Object.entries(map)
    .filter(([, checked]) => Boolean(checked))
    .map(([key]) => key);
}

export function CareerGapStudio({
  jobs,
  popularSkills,
  initialJobSlug,
}: CareerGapStudioProps) {
  const { locale, t } = useLanguage();
  const isVi = locale === "vi";

  const matchedInitialJob = useMemo(() => {
    if (!initialJobSlug) return undefined;
    return jobs.find(
      (job) => job.slug === initialJobSlug || job.id === initialJobSlug,
    );
  }, [jobs, initialJobSlug]);

  const [targetMode, setTargetMode] = useState<TargetMode>(() =>
    jobs.length > 0 ? "job" : "custom",
  );
  const [selectedJobSlug, setSelectedJobSlug] = useState<string>(
    () => matchedInitialJob?.slug ?? jobs[0]?.slug ?? "",
  );
  const [customRole, setCustomRole] = useState<string>("");
  const [targetLevel, setTargetLevel] = useState<CareerLevel>("Mid");
  const [jdText, setJdText] = useState<string>("");
  const [isParsingJd, setIsParsingJd] = useState<boolean>(false);
  const [jdParseError, setJdParseError] = useState<string | null>(null);
  const [mustHaveSkills, setMustHaveSkills] = useState<string[]>([]);
  const [niceToHaveSkills, setNiceToHaveSkills] = useState<string[]>([]);
  const [minYearsExperience, setMinYearsExperience] = useState<number | null>(
    null,
  );
  const [newMustHaveInput, setNewMustHaveInput] = useState<string>("");
  const [newNiceToHaveInput, setNewNiceToHaveInput] = useState<string>("");

  const [cvText, setCvText] = useState<string>("");
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [parsedCv, setParsedCv] = useState<ParsedCvProfile | null>(null);
  const [isParsingCv, setIsParsingCv] = useState<boolean>(false);
  const [cvParseError, setCvParseError] = useState<string | null>(null);
  const [applyModalOpen, setApplyModalOpen] = useState<boolean>(false);
  const [roadmapContext, setRoadmapContext] = useState<RoadmapContext>(
    DEFAULT_ROADMAP_CONTEXT,
  );

  const [currentSkills, setCurrentSkills] = useState<string[]>([]);
  const [customSkillInput, setCustomSkillInput] = useState<string>("");

  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [analysisStep, setAnalysisStep] = useState<0 | 1 | 2>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(CV_HANDOFF_STORAGE_KEY);
      if (!raw) return;
      const handoff = JSON.parse(raw) as {
        cvText?: string;
        parsedCv?: ParsedCvProfile | null;
      };
      if (handoff.cvText && handoff.cvText.trim().length > 0) {
        setCvText(handoff.cvText);
      }
      if (handoff.parsedCv) {
        setParsedCv(handoff.parsedCv);
        if (handoff.parsedCv.skills.length > 0) {
          setCurrentSkills((prev) =>
            prev.length > 0 ? prev : handoff.parsedCv!.skills,
          );
        }
      }
      sessionStorage.removeItem(CV_HANDOFF_STORAGE_KEY);
    } catch {
      // Ignore malformed or restricted storage
    }
  }, []);

  useEffect(() => {
    if (!isAnalyzing) {
      setAnalysisStep(0);
      return;
    }
    setAnalysisStep(0);
    const t1 = window.setTimeout(() => setAnalysisStep(1), 2000);
    const t2 = window.setTimeout(() => setAnalysisStep(2), 4600);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [isAnalyzing]);

  const [activeAnalysis, setActiveAnalysis] =
    useState<StudioAnalysisRecord | null>(null);
  const [history, setHistory] = useState<StudioAnalysisRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(true);
  const [rateLimit, setRateLimit] = useState<{
    limit: number;
    remaining: number;
    retryAfterSeconds: number;
  } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [checkedActions, setCheckedActions] = useState<Record<string, boolean>>(
    {},
  );
  const [compareAnalysisId, setCompareAnalysisId] = useState<string>("");
  const [rewriteSuggestions, setRewriteSuggestions] = useState<CvBulletSuggestion[]>([]);
  const [isRewritingCv, setIsRewritingCv] = useState<boolean>(false);
  const [rewriteError, setRewriteError] = useState<string | null>(null);
  const [rewriteProvider, setRewriteProvider] = useState<string | null>(null);
  const [copiedBulletIdx, setCopiedBulletIdx] = useState<number | null>(null);
  const [appliedBulletIdx, setAppliedBulletIdx] = useState<number | null>(null);
  const [aiFeedbackById, setAiFeedbackById] = useState<
    Record<string, "helpful" | "inaccurate" | "submitting">
  >({});

  useEffect(() => {
    setRewriteSuggestions([]);
    setRewriteError(null);
    setRewriteProvider(null);
    setCopiedBulletIdx(null);
    setAppliedBulletIdx(null);
  }, [activeAnalysis?.id]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const formTopRef = useRef<HTMLFormElement | null>(null);
  const resultsTopRef = useRef<HTMLDivElement | null>(null);
  const analyzeAbortRef = useRef<AbortController | null>(null);
  const userEditedSkillsRef = useRef<boolean>(false);
  const checkedActionsRef = useRef<Record<string, boolean>>({});
  const saveQueueRef = useRef<Record<string, Promise<void>>>({});
  const activeAnalysisIdRef = useRef<string | null>(null);

  useEffect(() => {
    activeAnalysisIdRef.current = activeAnalysis?.id ?? null;
  }, [activeAnalysis?.id]);

  const syncCheckedActions = useCallback((next: Record<string, boolean>) => {
    checkedActionsRef.current = next;
    setCheckedActions(next);
  }, []);

  // Sync default skills from signed-in user profile on mount and window focus
  useEffect(() => {
    let active = true;

    const syncProfileSkills = async () => {
      if (userEditedSkillsRef.current) return;
      try {
        let skills: string[] | undefined;
        const profileRes = await fetch("/api/profile", { cache: "no-store" });
        if (profileRes.ok) {
          const profileData = (await profileRes.json()) as {
            user?: { skills?: string[] } | null;
          };
          skills = profileData?.user?.skills;
        } else {
          const demoRes = await fetch("/api/auth/demo", { cache: "no-store" });
          if (demoRes.ok) {
            const demoData = (await demoRes.json()) as {
              user?: { skills?: string[] } | null;
            };
            skills = demoData?.user?.skills;
          }
        }

        if (!active || userEditedSkillsRef.current || !Array.isArray(skills)) {
          return;
        }
        setCurrentSkills(skills);
      } catch {
        // Ignore transient errors during profile skill sync
      }
    };

    void syncProfileSkills();
    window.addEventListener("focus", syncProfileSkills);
    return () => {
      active = false;
      window.removeEventListener("focus", syncProfileSkills);
    };
  }, []);

  const compareCandidates = useMemo(
    () =>
      activeAnalysis
        ? history.filter((item) => item.id !== activeAnalysis.id)
        : [],
    [history, activeAnalysis],
  );

  const selectedCompareRecord = useMemo(() => {
    if (compareCandidates.length === 0 || !activeAnalysis) return null;
    if (compareAnalysisId) {
      const found = compareCandidates.find((c) => c.id === compareAnalysisId);
      if (found) return found;
    }
    const activeRole = activeAnalysis.targetRole.trim().toLowerCase();
    return (
      compareCandidates.find(
        (c) => c.targetRole.trim().toLowerCase() === activeRole,
      ) ?? null
    );
  }, [compareCandidates, compareAnalysisId, activeAnalysis]);

  const gapDiff = useMemo(() => {
    if (!activeAnalysis || !selectedCompareRecord) return null;
    return computeGapDiff(selectedCompareRecord, activeAnalysis);
  }, [activeAnalysis, selectedCompareRecord]);

  // Sync pre-selected job when initialJobSlug prop changes via navigation
  useEffect(() => {
    if (!initialJobSlug) return;
    const matched = jobs.find(
      (job) => job.slug === initialJobSlug || job.id === initialJobSlug,
    );
    if (matched) {
      setTargetMode("job");
      setSelectedJobSlug(matched.slug);
    }
  }, [initialJobSlug, jobs]);

  const selectedJob = useMemo(
    () => jobs.find((job) => job.slug === selectedJobSlug) ?? jobs[0] ?? null,
    [jobs, selectedJobSlug],
  );

  const fetchHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const response = await fetch("/api/career-gap/history", {
        method: "GET",
        cache: "no-store",
      });
      if (!response.ok) return;
      const data = (await response.json()) as {
        history?: StudioAnalysisRecord[];
        rateLimit?: {
          limit: number;
          remaining: number;
          retryAfterSeconds: number;
        };
      };
      if (Array.isArray(data.history)) {
        setHistory(data.history);
      }
      if (data.rateLimit) {
        setRateLimit(data.rateLimit);
      }
    } catch {
      // Keep studio usable even if background history fetch fails
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchHistory();
  }, [fetchHistory]);

  // Refresh Analysis History automatically when Navbar Demo Sign In / Sign Out fires
  useEffect(() => {
    const handleAuthChanged = () => {
      void fetchHistory();
    };
    window.addEventListener("cg-auth-changed", handleAuthChanged);
    return () => {
      window.removeEventListener("cg-auth-changed", handleAuthChanged);
    };
  }, [fetchHistory]);

  const isSkillSelected = useCallback(
    (skill: string) => {
      const lower = skill.trim().toLowerCase();
      return currentSkills.some((item) => item.toLowerCase() === lower);
    },
    [currentSkills],
  );

  const toggleSkill = (skill: string) => {
    const trimmed = skill.trim();
    if (!trimmed) return;
    userEditedSkillsRef.current = true;
    setErrorMessage(null);
    setCurrentSkills((prev) => {
      const exists = prev.some(
        (item) => item.toLowerCase() === trimmed.toLowerCase(),
      );
      if (exists) {
        return prev.filter(
          (item) => item.toLowerCase() !== trimmed.toLowerCase(),
        );
      }
      return [...prev, trimmed];
    });
  };

  const handleAddCustomSkill = () => {
    const raw = customSkillInput.trim();
    if (!raw) return;

    const merged = mergePendingCustomSkills(currentSkills, raw);
    if (merged.length === currentSkills.length && raw.replace(/,/g, "").trim() === "") {
      return;
    }

    userEditedSkillsRef.current = true;
    setErrorMessage(null);
    setCurrentSkills(merged);
    setCustomSkillInput("");
  };

  const handleCustomSkillKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (event.key === "Enter") {
      event.preventDefault();
      handleAddCustomSkill();
    }
  };

  const handleLoadSampleCv = () => {
    setErrorMessage(null);
    setCvText(isVi ? SAMPLE_CV_VI : SAMPLE_CV_EN);
    setUploadedFileName(
      isVi ? "CV-Mau-Developer.txt" : "Sample-Developer-CV.txt",
    );
    setUploadNotice(
      isVi
        ? "Đã tải CV mẫu thành công! Nhấn “Phân tích Khoảng cách Kỹ năng” để xem kết quả ngay."
        : "Sample Developer CV loaded! Click “Analyze My Career Gap” to test immediately.",
    );
    setCurrentSkills((prev) => {
      if (prev.length > 0) return prev;
      userEditedSkillsRef.current = true;
      return ["TypeScript", "React", "Docker"];
    });
  };

  const handleFileUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setErrorMessage(null);
    setUploadedFileName(file.name);

    try {
      const maxFileBytes = 5 * 1024 * 1024;
      if (file.size > maxFileBytes) {
        setErrorMessage(
          isVi
            ? `Tệp ${file.name} vượt quá giới hạn 5 MB. Vui lòng chọn tệp nhỏ hơn hoặc dán nội dung CV.`
            : `${file.name} exceeds the 5 MB limit. Please choose a smaller file or paste your CV text.`,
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
        const res = await fetch("/api/cv/parse-file", {
          method: "POST",
          body: formData,
        });
        const data = (await res.json().catch(() => null)) as {
          text?: string;
          method?: string;
          isLikelyScanned?: boolean;
          ocrUnavailable?: boolean;
          wasTruncated?: boolean;
          notice?: string;
          code?: string;
          error?: string;
        } | null;

        if (!res.ok) {
          if (data?.code === "PDF_PASSWORD_PROTECTED") {
            setErrorMessage(
              isVi
                ? "Tệp PDF này có mật khẩu bảo vệ. Vui lòng gỡ mật khẩu trước khi tải lên."
                : "This PDF is password-protected. Please remove the password and upload again.",
            );
          } else if (data?.code === "LEGACY_DOC_UNSUPPORTED") {
            setErrorMessage(
              isVi
                ? "Định dạng Word .doc cũ chưa được hỗ trợ. Vui lòng lưu lại thành .docx hoặc .pdf."
                : "Legacy Word .doc format is not supported. Please save as .docx or .pdf.",
            );
          } else {
            setErrorMessage(
              data?.error ??
                (isVi
                  ? "Không thể đọc tệp CV này. Vui lòng dán nội dung CV trực tiếp."
                  : "Could not parse this CV file. Please paste your CV text directly."),
            );
          }
          return;
        }

        const extracted = typeof data?.text === "string" ? data.text.trim() : "";
        if (extracted.length > 0 && !data?.isLikelyScanned) {
          setCvText(extracted);
          const isOcr = data?.method?.startsWith("vision-");
          const baseNotice = isOcr
            ? isVi
              ? `Đã nhận diện OCR thành công từ ${file.name}. Vui lòng kiểm tra lại nội dung bên dưới.`
              : `Successfully OCR-extracted text from ${file.name}. Please review the content below.`
            : isVi
              ? `Đã trích xuất văn bản từ ${file.name}. Bạn có thể kiểm tra hoặc chỉnh sửa bên dưới.`
              : `Extracted readable text from ${file.name}. Review or edit your CV content below.`;
          const truncationNote = data?.wasTruncated
            ? isVi
              ? " (Lưu ý: văn bản dài đã được tự động cắt gọn ở 20.000 ký tự.)"
              : " (Note: long content was automatically truncated to 20,000 characters.)"
            : "";
          setUploadNotice(`${baseNotice}${truncationNote}`);
        } else {
          if (extracted.length > 0) {
            setCvText(extracted);
          }
          setUploadNotice(
            isVi
              ? `Tệp ${file.name} là ảnh/PDF scan và OCR hiện chưa khả dụng — vui lòng dán nội dung CV trực tiếp vào ô bên dưới để AI phân tích chính xác.`
              : `${file.name} appears to be a scanned/image CV and OCR is currently unavailable — please paste your CV text directly below for accurate AI analysis.`,
          );
        }
      } else {
        const rawText = await file.text();
        const wasTruncated = rawText.length > 20_000;
        const text = wasTruncated ? rawText.slice(0, 20_000) : rawText;
        setCvText(text);
        setUploadNotice(
          isVi
            ? `Đã đọc tệp ${file.name} (${text.length.toLocaleString()} ký tự).${wasTruncated ? " (Đã tự động cắt gọn ở 20.000 ký tự.)" : ""}`
            : `Loaded ${file.name} (${text.length.toLocaleString()} characters).${wasTruncated ? " (Truncated to 20,000 characters.)" : ""}`,
        );
      }
    } catch {
      setErrorMessage(
        isVi
          ? "Không thể đọc tệp đã chọn. Vui lòng thử tệp .txt, .md hoặc dán trực tiếp nội dung CV."
          : "Could not read the uploaded file. Please try a .txt/.md file or paste your CV text directly.",
      );
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleParseJd = async () => {
    if (isParsingJd) return;

    const trimmedJd = jdText.trim();
    if (trimmedJd.length < 30) {
      setJdParseError(
        isVi
          ? "Vui lòng dán mô tả công việc (tối thiểu 30 ký tự)."
          : "Please paste a job description (at least 30 characters).",
      );
      return;
    }

    setJdParseError(null);
    setIsParsingJd(true);

    try {
      const response = await fetch("/api/career-gap/parse-jd", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          jdText: trimmedJd,
          locale,
        }),
      });

      const data = (await response.json()) as {
        parsed?: {
          roleTitle?: string | null;
          detectedLevel?: string | null;
          mustHaveSkills?: string[];
          niceToHaveSkills?: string[];
          minYearsExperience?: number | null;
        };
        error?: string;
      };

      if (!response.ok || !data.parsed) {
        setJdParseError(
          data.error ??
            (isVi
              ? "Không thể bóc tách JD. Vui lòng thử lại."
              : "Could not parse the job description. Please try again."),
        );
        return;
      }

      if (data.parsed.roleTitle && data.parsed.roleTitle.trim()) {
        setCustomRole(data.parsed.roleTitle.trim());
      }
      setTargetLevel(normalizeCareerLevel(data.parsed.detectedLevel));
      setMustHaveSkills(
        Array.isArray(data.parsed.mustHaveSkills)
          ? data.parsed.mustHaveSkills
          : [],
      );
      setNiceToHaveSkills(
        Array.isArray(data.parsed.niceToHaveSkills)
          ? data.parsed.niceToHaveSkills
          : [],
      );
      setMinYearsExperience(
        typeof data.parsed.minYearsExperience === "number"
          ? data.parsed.minYearsExperience
          : null,
      );
    } catch {
      setJdParseError(
        isVi
          ? "Lỗi kết nối khi bóc tách JD. Vui lòng thử lại."
          : "Network error while parsing JD. Please try again.",
      );
    } finally {
      setIsParsingJd(false);
    }
  };

  const handleParseCv = async () => {
    if (isParsingCv) return;

    const trimmedCv = cvText.trim();
    if (trimmedCv.length < 30) {
      setCvParseError(
        isVi
          ? "Vui lòng nhập nội dung CV (tối thiểu 30 ký tự)."
          : "Please enter CV content (at least 30 characters).",
      );
      return;
    }

    setCvParseError(null);
    setIsParsingCv(true);

    try {
      const response = await fetch("/api/career-gap/parse-cv", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          cvText: trimmedCv,
          locale,
        }),
      });

      const data = (await response.json()) as {
        parsed?: ParsedCvProfile;
        error?: string;
      };

      if (!response.ok || !data.parsed) {
        setCvParseError(
          data.error ??
            (isVi
              ? "Không thể chuẩn hóa CV. Vui lòng thử lại."
              : "Could not structure the CV. Please try again."),
        );
        return;
      }

      setParsedCv(data.parsed);
    } catch {
      setCvParseError(
        isVi
          ? "Lỗi kết nối khi chuẩn hóa CV. Vui lòng thử lại."
          : "Network error while structuring CV. Please try again.",
      );
    } finally {
      setIsParsingCv(false);
    }
  };

  const handleApplyParsedCvSkills = () => {
    if (!parsedCv || parsedCv.skills.length === 0) return;
    userEditedSkillsRef.current = true;
    setErrorMessage(null);
    setCurrentSkills((prev) =>
      mergePendingCustomSkills(prev, parsedCv.skills.join(", ")),
    );
  };

  const handleAddMustHaveSkill = () => {
    const trimmed = newMustHaveInput.trim();
    if (!trimmed) return;
    setMustHaveSkills((prev) =>
      prev.some((s) => s.toLowerCase() === trimmed.toLowerCase())
        ? prev
        : [...prev, trimmed],
    );
    setNewMustHaveInput("");
  };

  const handleRemoveMustHaveSkill = (skillToRemove: string) => {
    setMustHaveSkills((prev) => prev.filter((s) => s !== skillToRemove));
  };

  const handleAddNiceToHaveSkill = () => {
    const trimmed = newNiceToHaveInput.trim();
    if (!trimmed) return;
    setNiceToHaveSkills((prev) =>
      prev.some((s) => s.toLowerCase() === trimmed.toLowerCase())
        ? prev
        : [...prev, trimmed],
    );
    setNewNiceToHaveInput("");
  };

  const handleRemoveNiceToHaveSkill = (skillToRemove: string) => {
    setNiceToHaveSkills((prev) => prev.filter((s) => s !== skillToRemove));
  };

  const handleAnalyzeSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isAnalyzing) return;

    const effectiveSkills = mergePendingCustomSkills(
      currentSkills,
      customSkillInput,
    );
    if (customSkillInput.trim()) {
      userEditedSkillsRef.current = true;
      setCurrentSkills(effectiveSkills);
      setCustomSkillInput("");
    }

    setErrorMessage(null);
    setIsAnalyzing(true);
    const abortController = new AbortController();
    analyzeAbortRef.current = abortController;

    const payload =
      targetMode === "job" && selectedJob
        ? {
            jobSlug: selectedJob.slug,
            targetRole: selectedJob.title,
            targetLevel: normalizeCareerLevel(selectedJob.level),
            cvText,
            currentSkills: effectiveSkills,
            roadmapContext,
            ...(parsedCv ? { parsedCv } : {}),
            locale,
          }
        : {
            targetRole: customRole.trim(),
            targetLevel,
            jdText,
            mustHaveSkills,
            niceToHaveSkills,
            minYearsExperience,
            cvText,
            currentSkills: effectiveSkills,
            roadmapContext,
            ...(parsedCv ? { parsedCv } : {}),
            locale,
          };

    try {
      const response = await fetch("/api/career-gap/analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        signal: abortController.signal,
        body: JSON.stringify(payload),
      });

      const data = (await response.json()) as {
        analysis?: StudioAnalysisRecord;
        rateLimit?: {
          limit: number;
          remaining: number;
          retryAfterSeconds: number;
        };
        error?: string;
      };

      if (data.rateLimit) {
        setRateLimit(data.rateLimit);
      }

      if (!response.ok || !data.analysis) {
        if (response.status === 429) {
          setErrorMessage(
            data.error ??
              (isVi
                ? "Bạn đã đạt giới hạn phân tích AI trong ngày. Bạn vẫn có thể xem lại các phân tích đã lưu hoặc đã lưu đệm bên dưới."
                : "You have reached the daily AI analysis limit. You can still review your cached or saved analyses below."),
          );
          return;
        }
        setErrorMessage(
          data.error ??
            (isVi
              ? "Vui lòng kiểm tra thông tin đầu vào và thử lại."
              : "Please check your inputs and try again."),
        );
        return;
      }

      setActiveAnalysis(data.analysis);
      setCompareAnalysisId("");
      syncCheckedActions(completedListToMap(data.analysis.completedActions));
      void fetchHistory();

      if (
        typeof window !== "undefined" &&
        window.innerWidth < 1024 &&
        resultsTopRef.current
      ) {
        resultsTopRef.current.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setErrorMessage(
        isVi
          ? "Không thể kết nối máy chủ phân tích AI. Vui lòng thử lại."
          : "Network error while analyzing your career gap. Please try again.",
      );
    } finally {
      analyzeAbortRef.current = null;
      setIsAnalyzing(false);
    }
  };

  const handleSelectHistoryItem = (item: StudioAnalysisRecord) => {
    setActiveAnalysis(item);
    setCompareAnalysisId("");
    syncCheckedActions(completedListToMap(item.completedActions));
    setErrorMessage(null);
    if (resultsTopRef.current) {
      resultsTopRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  };

  const handleEditFromHistory = (item: StudioAnalysisRecord) => {
    setErrorMessage(null);
    setParsedCv(null);
    setCvParseError(null);
    if (typeof item.cvText === "string") {
      setCvText(item.cvText);
    }
    if (Array.isArray(item.currentSkills)) {
      userEditedSkillsRef.current = true;
      setCurrentSkills(item.currentSkills);
    }
    if (item.roadmapContext) {
      setRoadmapContext(item.roadmapContext);
    }

    const matchedJob = item.jobId
      ? jobs.find((j) => j.id === item.jobId || j.slug === item.job?.slug)
      : undefined;
    if (matchedJob) {
      setTargetMode("job");
      setSelectedJobSlug(matchedJob.slug);
    } else {
      setTargetMode("custom");
      setCustomRole(item.targetRole);
      setTargetLevel(normalizeCareerLevel(item.targetLevel));
      setJdText(item.jdText ?? "");
    }

    formTopRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  const handleAiFeedback = async (
    analysis: StudioAnalysisRecord,
    sentiment: "helpful" | "inaccurate",
  ) => {
    const current = aiFeedbackById[analysis.id];
    if (current) return;

    setAiFeedbackById((prev) => ({ ...prev, [analysis.id]: "submitting" }));
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: "AI Analysis Quality",
          email: "ai-feedback@careergapai.vn",
          rating: sentiment === "helpful" ? 5 : 1,
          detail: `[analysis:${analysis.id}] ${analysis.targetRole} (${analysis.provider}, ${analysis.matchScore}%) - ${sentiment}`,
        }),
      });
      if (res.ok) {
        setAiFeedbackById((prev) => ({ ...prev, [analysis.id]: sentiment }));
      } else {
        setAiFeedbackById((prev) => {
          const next = { ...prev };
          delete next[analysis.id];
          return next;
        });
      }
    } catch {
      setAiFeedbackById((prev) => {
        const next = { ...prev };
        delete next[analysis.id];
        return next;
      });
    }
  };

  const toggleActionItem = (key: string) => {
    if (!activeAnalysis) return;
    const analysisId = activeAnalysis.id;

    const nextChecked = {
      ...checkedActionsRef.current,
      [key]: !checkedActionsRef.current[key],
    };
    const nextList = checkedMapToList(nextChecked);

    syncCheckedActions(nextChecked);
    setActiveAnalysis((prev) =>
      prev && prev.id === analysisId
        ? { ...prev, completedActions: nextList }
        : prev,
    );
    setHistory((current) =>
      current.map((item) =>
        item.id === analysisId
          ? { ...item, completedActions: nextList }
          : item,
      ),
    );

    const prevQueue = saveQueueRef.current[analysisId] ?? Promise.resolve();
    const nextQueue = prevQueue
      .catch(() => {})
      .then(async () => {
        const latestList =
          activeAnalysisIdRef.current === analysisId
            ? checkedMapToList(checkedActionsRef.current)
            : nextList;
        const res = await fetch(`/api/career-gap/history/${analysisId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ completedActions: latestList }),
        });
        if (!res.ok) {
          throw new Error("Failed to save progress");
        }
      })
      .catch(() => {
        setErrorMessage(
          isVi
            ? "Không thể lưu tiến độ lộ trình. Vui lòng thử lại."
            : "Could not save roadmap progress. Please try again.",
        );
      });

    saveQueueRef.current[analysisId] = nextQueue;
  };

  const handleDeleteHistoryItem = async (id: string) => {
    if (deletingId) return;
    setDeletingId(id);
    setErrorMessage(null);

    try {
      const res = await fetch(`/api/career-gap/history/${id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        setErrorMessage(
          isVi
            ? "Không thể xóa bản ghi lịch sử. Vui lòng thử lại."
            : "Could not delete analysis record. Please try again.",
        );
        return;
      }

      setHistory((prev) => prev.filter((item) => item.id !== id));
      setConfirmDeleteId((cur) => (cur === id ? null : cur));
      if (activeAnalysis?.id === id) {
        setActiveAnalysis(null);
        setCompareAnalysisId("");
        syncCheckedActions({});
      }
    } catch {
      setErrorMessage(
        isVi
          ? "Lỗi kết nối khi xóa bản ghi. Vui lòng thử lại."
          : "Network error while deleting analysis record.",
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportMarkdown = () => {
    if (!activeAnalysis) return;
    const markdown = formatAnalysisMarkdown(
      activeAnalysis,
      checkedMapToList(checkedActions),
      locale,
    );
    const blob = new Blob([markdown], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = buildExportFilename(activeAnalysis.targetRole);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleRewriteCv = async () => {
    if (!activeAnalysis || isRewritingCv) return;
    const sourceCv = (activeAnalysis.cvText || cvText || "").trim();
    if (sourceCv.length < 30) {
      setRewriteError(
        isVi
          ? "Vui lòng nhập nội dung CV tối thiểu 30 ký tự để AI gợi ý sửa câu."
          : "Please provide at least 30 characters of CV text to generate rewrite suggestions.",
      );
      return;
    }

    setIsRewritingCv(true);
    setRewriteError(null);
    try {
      const res = await fetch("/api/career-gap/rewrite-cv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cvText: sourceCv,
          targetRole: activeAnalysis.targetRole,
          weakSkills: activeAnalysis.weakSkills,
          missingSkills: activeAnalysis.missingSkills,
          matchedSkills: activeAnalysis.matchedSkills,
          locale,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        suggestions?: CvBulletSuggestion[];
        provider?: string;
        error?: string;
      } | null;

      if (!res.ok || !data?.suggestions) {
        setRewriteError(
          data?.error ??
            (isVi
              ? "Không thể tạo gợi ý nâng cấp CV lúc này."
              : "Failed to generate CV rewrite suggestions."),
        );
        return;
      }
      setRewriteSuggestions(data.suggestions);
      setRewriteProvider(data.provider ?? null);
    } catch {
      setRewriteError(
        isVi
          ? "Lỗi kết nối khi gọi AI gợi ý sửa CV."
          : "Network error while generating CV suggestions.",
      );
    } finally {
      setIsRewritingCv(false);
    }
  };

  const handleApplyBulletToCv = (text: string, idx: number) => {
    const clean = text.trim();
    if (!clean) return;
    setCvText((prev) => {
      if (prev.includes(clean)) return prev;
      const prefix = prev.trim().length > 0 ? `${prev.trimEnd()}\n` : "";
      return `${prefix}• ${clean}`;
    });
    setAppliedBulletIdx(idx);
    window.setTimeout(() => {
      setAppliedBulletIdx((cur) => (cur === idx ? null : cur));
    }, 2000);
  };

  const handleCopyBullet = async (text: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedBulletIdx(idx);
      window.setTimeout(() => {
        setCopiedBulletIdx((cur) => (cur === idx ? null : cur));
      }, 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const customOnlySkills = useMemo(() => {
    const popularLower = new Set(popularSkills.map((s) => s.toLowerCase()));
    return currentSkills.filter((s) => !popularLower.has(s.toLowerCase()));
  }, [currentSkills, popularSkills]);

  const totalRoadmapHours = useMemo(() => {
    if (!activeAnalysis) return 0;
    return activeAnalysis.roadmap.reduce(
      (sum, milestone) => sum + (milestone.estimatedHours || 0),
      0,
    );
  }, [activeAnalysis]);

  const roadmapProgress = useMemo(() => {
    if (!activeAnalysis) {
      return { total: 0, completed: 0, percent: 0 };
    }
    let total = 0;
    let completed = 0;
    activeAnalysis.roadmap.forEach((milestone, idx) => {
      milestone.actionItems.forEach((_, actionIdx) => {
        total += 1;
        if (checkedActions[`${idx}-${actionIdx}`]) {
          completed += 1;
        }
      });
    });
    const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, percent };
  }, [activeAnalysis, checkedActions]);

  // SVG Ring Constants
  const ringRadius = 54;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const clampedScore = activeAnalysis
    ? Math.max(0, Math.min(100, activeAnalysis.matchScore))
    : 0;
  const ringOffset =
    ringCircumference - (clampedScore / 100) * ringCircumference;
  const scoreTheme = getScoreTheme(clampedScore);

  const resolvedApplyJob = useMemo(() => {
    if (!activeAnalysis?.jobId) return null;
    const matched = jobs.find((item) => item.id === activeAnalysis.jobId);
    if (matched) {
      return {
        id: matched.id,
        slug: matched.slug,
        title: matched.title,
        companyName: matched.company.name,
      };
    }
    if (activeAnalysis.job) {
      return {
        id: activeAnalysis.jobId,
        slug: activeAnalysis.job.slug,
        title: activeAnalysis.job.title,
        companyName: activeAnalysis.job.company.name,
      };
    }
    return null;
  }, [activeAnalysis, jobs]);

  return (
    <div className="min-h-screen bg-surface pb-20">
      {/* Studio Hero Banner */}
      <section className="border-b border-brand-800 bg-brand-700 py-10 text-white sm:py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/15 px-3.5 py-1 text-xs font-semibold text-white">
                <Sparkles className="h-3.5 w-3.5 text-accent-400" />
                <span>
                  {isVi
                    ? "AI Skill Gap Engine 2.0 • Chấm điểm CV & Lộ trình Học tập"
                    : "AI Skill Gap Engine 2.0 • Real-Time CV Scoring & Roadmap"}
                </span>
              </div>

              <h1 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-4xl">
                {t.careerGap.title}
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-white/80 sm:text-base">
                {t.careerGap.subtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleLoadSampleCv}
                className="inline-flex items-center gap-2 rounded-xl bg-accent-500 px-4 py-2.5 text-xs font-bold text-brand-950 shadow-xs transition-colors hover:bg-accent-400 sm:text-sm"
              >
                <Wand2 className="h-4 w-4 text-brand-950" />
                <span>
                  {isVi ? "Thử ngay với CV Mẫu" : "Load Sample Developer CV"}
                </span>
              </button>
              <Link
                href="/it-jobs"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/20 sm:text-sm"
              >
                <Briefcase className="h-4 w-4 text-white" />
                <span>
                  {isVi
                    ? `${jobs.length} Việc làm IT`
                    : `${jobs.length} Open IT Jobs`}
                </span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Main Two-Column Interactive Workspace */}
      <div className="mx-auto mt-8 max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          {/* LEFT PANEL: Candidate Profile & Target Role Input (5 cols) */}
          <form
            ref={formTopRef}
            onSubmit={handleAnalyzeSubmit}
            noValidate
            className="space-y-6 lg:col-span-5"
          >
            {/* 1. Target Mode Switch & Role Selector */}
            <section className="rounded-2xl border border-line bg-card p-5 shadow-2xs sm:p-6">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-700 text-white">
                  <Target className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-ink">
                    {t.careerGap.targetJobLabel}
                  </h2>
                  <p className="text-xs text-muted">
                    {isVi
                      ? "Chọn vị trí thực tế đang tuyển hoặc tự nhập vai trò mơ ước"
                      : "Benchmark against an open IT job or define a custom target role"}
                  </p>
                </div>
              </div>

              {/* Segmented Target Mode Switch */}
              <div
                role="tablist"
                aria-label="Target role mode"
                className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl bg-chip p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={targetMode === "job"}
                  onClick={() => {
                    setTargetMode("job");
                    setErrorMessage(null);
                  }}
                  disabled={jobs.length === 0}
                  className={`rounded-lg px-3 py-2 text-xs font-bold transition-all sm:text-sm ${
                    targetMode === "job"
                      ? "bg-card text-brand-700 shadow-xs"
                      : "text-body hover:text-ink"
                  } disabled:opacity-50`}
                >
                  {isVi ? "Chọn Việc làm IT mở" : "Select an Open IT Job"}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={targetMode === "custom"}
                  onClick={() => {
                    setTargetMode("custom");
                    setErrorMessage(null);
                  }}
                  className={`rounded-lg px-3 py-2 text-xs font-bold transition-all sm:text-sm ${
                    targetMode === "custom"
                      ? "bg-card text-brand-700 shadow-xs"
                      : "text-body hover:text-ink"
                  }`}
                >
                  {isVi ? "Tự nhập Vị trí" : "Custom Target Role"}
                </button>
              </div>

              {targetMode === "job" && selectedJob ? (
                <div className="mt-4 space-y-3.5">
                  <div>
                    <label
                      htmlFor="studio-job-select"
                      className="sr-only"
                    >
                      {t.careerGap.targetJobLabel}
                    </label>
                    <select
                      id="studio-job-select"
                      value={selectedJob.slug}
                      onChange={(e) => {
                        setSelectedJobSlug(e.target.value);
                        setErrorMessage(null);
                      }}
                      className="w-full rounded-xl border border-line-strong bg-card px-3.5 py-2.5 text-sm font-semibold text-ink shadow-2xs transition-colors focus:border-brand-600 focus:ring-2 focus:ring-brand-600 focus:ring-offset-2 focus:outline-none"
                    >
                      {jobs.map((job) => (
                        <option key={job.id} value={job.slug}>
                          {job.title} — {job.company.name} ({job.level})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Selected Job Required Skill Preview Card */}
                  <div className="rounded-xl border border-brand-200 bg-brand-50 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-ink">
                          {selectedJob.title}
                        </p>
                        <p className="mt-0.5 text-xs font-medium text-body">
                          {selectedJob.company.name}
                          {selectedJob.city ? ` • ${selectedJob.city}` : ""}
                          {typeof selectedJob.salaryMin === "number" &&
                          typeof selectedJob.salaryMax === "number"
                            ? ` • ${formatSalaryRange(
                                selectedJob.salaryMin,
                                selectedJob.salaryMax,
                                selectedJob.currency,
                              )}`
                            : ""}
                        </p>
                      </div>
                      <Link
                        href={`/it-jobs/${selectedJob.slug}`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-card px-2.5 py-1 text-xs font-semibold text-brand-700 ring-1 ring-inset ring-brand-200 transition-colors hover:bg-brand-100"
                      >
                        <span>{isVi ? "Xem JD" : "View JD"}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>

                    <div className="mt-3">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-brand-900">
                        {isVi ? "Kỹ năng Yêu cầu:" : "Required Stack:"}
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {selectedJob.skills.map((skill) => (
                          <span
                            key={`${selectedJob.id}-${skill}`}
                            className="rounded-md bg-card px-2 py-0.5 text-xs font-semibold text-ink-2 ring-1 ring-inset ring-line"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-4 space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="custom-target-role-input"
                      className="block text-xs font-semibold text-ink-2"
                    >
                      {isVi
                        ? "Chức danh / Vị trí Mục tiêu"
                        : "Target Engineering Role"}
                    </label>
                    <input
                      id="custom-target-role-input"
                      type="text"
                      value={customRole}
                      onChange={(e) => {
                        setCustomRole(e.target.value);
                        setErrorMessage(null);
                      }}
                      placeholder={
                        isVi
                          ? "VD: Senior AI Engineer, Lead DevOps Architect..."
                          : "e.g. Senior AI Engineer, Lead Cloud Architect..."
                      }
                      className="w-full rounded-xl border border-line-strong bg-card px-3.5 py-2.5 text-sm text-ink placeholder:text-muted focus:border-brand-600 focus:ring-2 focus:ring-brand-600 focus:ring-offset-2 focus:outline-none"
                    />
                    <p className="text-xs text-muted">
                      {isVi
                        ? "AI sẽ tự động suy luận bộ kỹ năng chuẩn công nghiệp cho vai trò bạn nhập."
                        : "CareerGap AI automatically infers industry-standard core skills for any custom role."}
                    </p>
                  </div>

                  {/* 6-Level Rubric Selector */}
                  <div className="space-y-1.5">
                    <span className="block text-xs font-semibold text-ink-2">
                      {isVi ? "Cấp độ Mục tiêu (Rubric)" : "Target Level (Rubric)"}
                    </span>
                    <div
                      role="radiogroup"
                      aria-label={isVi ? "Cấp độ mục tiêu" : "Target level"}
                      className="grid grid-cols-3 gap-1.5 rounded-xl bg-chip p-1 sm:grid-cols-6"
                    >
                      {CAREER_LEVELS.map((level) => {
                        const isSelected = targetLevel === level;
                        return (
                          <button
                            key={level}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            onClick={() => setTargetLevel(level)}
                            className={`rounded-lg px-2 py-1.5 text-xs font-bold transition-all ${
                              isSelected
                                ? "bg-brand-700 text-white shadow-xs"
                                : "text-body hover:bg-brand-50 hover:text-ink"
                            }`}
                          >
                            {level}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Paste Real Job Description (JD) & AI Parse */}
                  <div className="space-y-2 rounded-xl border border-line bg-surface p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="custom-jd-textarea"
                        className="text-xs font-semibold text-ink-2"
                      >
                        {isVi
                          ? "Dán Mô tả Công việc (JD thực tế)"
                          : "Paste Real Job Description (JD)"}
                      </label>
                      <button
                        type="button"
                        onClick={handleParseJd}
                        disabled={isParsingJd}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-brand-800 disabled:cursor-not-allowed disabled:bg-chip disabled:text-disabled"
                      >
                        {isParsingJd ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {isParsingJd
                            ? isVi
                              ? "Đang bóc tách..."
                              : "Parsing JD..."
                            : isVi
                              ? "Bóc tách JD bằng AI"
                              : "Parse JD with AI"}
                        </span>
                      </button>
                    </div>

                    <textarea
                      id="custom-jd-textarea"
                      rows={4}
                      value={jdText}
                      onChange={(e) => {
                        setJdText(e.target.value);
                        if (jdParseError) setJdParseError(null);
                      }}
                      placeholder={
                        isVi
                          ? "Dán toàn bộ JD (yêu cầu kỹ năng, số năm kinh nghiệm, quyền lợi...) để AI bóc tách Must-have / Nice-to-have..."
                          : "Paste the full JD (requirements, years of experience, stack...) to extract Must-have / Nice-to-have skills..."
                      }
                      className="w-full rounded-lg border border-line-strong bg-card px-3 py-2 text-xs leading-relaxed text-ink placeholder:text-muted focus:border-brand-600 focus:ring-2 focus:ring-brand-600 focus:ring-offset-2 focus:outline-none"
                    />

                    {jdParseError && (
                      <div className="flex items-start gap-2 rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-xs font-medium text-danger-ink">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{jdParseError}</span>
                      </div>
                    )}

                    {(mustHaveSkills.length > 0 ||
                      niceToHaveSkills.length > 0 ||
                      minYearsExperience !== null) && (
                      <div className="space-y-3 rounded-lg border border-brand-200 bg-card p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-brand-900">
                            {isVi
                              ? "Yêu cầu đã bóc tách (có thể chỉnh sửa)"
                              : "Extracted Requirements (Editable)"}
                          </span>
                          {minYearsExperience !== null && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-700 ring-1 ring-inset ring-brand-200">
                              <Clock className="h-3 w-3" />
                              <span>
                                {isVi
                                  ? `>= ${minYearsExperience} năm kinh nghiệm`
                                  : `${minYearsExperience}+ years exp`}
                              </span>
                            </span>
                          )}
                        </div>

                        {/* Must-have Skills */}
                        <div className="space-y-1.5">
                          <p className="text-[11px] font-bold text-ink-2">
                            {isVi
                              ? "Must-have (Điều kiện cần)"
                              : "Must-have (Required)"}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {mustHaveSkills.map((skill) => (
                              <span
                                key={`must-${skill}`}
                                className="inline-flex items-center gap-1 rounded-md bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-900 ring-1 ring-inset ring-brand-200"
                              >
                                <span>{skill}</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRemoveMustHaveSkill(skill)
                                  }
                                  aria-label={`Remove ${skill}`}
                                  className="rounded-xs text-brand-700 hover:text-brand-950"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </span>
                            ))}
                          </div>
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={newMustHaveInput}
                              onChange={(e) =>
                                setNewMustHaveInput(e.target.value)
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleAddMustHaveSkill();
                                }
                              }}
                              placeholder={
                                isVi
                                  ? "Thêm kỹ năng Must-have..."
                                  : "Add must-have skill..."
                              }
                              className="flex-1 rounded-lg border border-line-strong bg-surface px-2.5 py-1 text-xs text-ink placeholder:text-muted focus:border-brand-600 focus:bg-card focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={handleAddMustHaveSkill}
                              className="inline-flex items-center gap-1 rounded-lg bg-chip px-2.5 py-1 text-xs font-semibold text-ink-2 hover:bg-brand-50"
                            >
                              <Plus className="h-3 w-3" />
                              <span>{isVi ? "Thêm" : "Add"}</span>
                            </button>
                          </div>
                        </div>

                        {/* Nice-to-have Skills */}
                        <div className="space-y-1.5">
                          <p className="text-[11px] font-bold text-ink-2">
                            {isVi
                              ? "Nice-to-have (Điểm cộng)"
                              : "Nice-to-have (Bonus)"}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {niceToHaveSkills.map((skill) => (
                              <span
                                key={`nice-${skill}`}
                                className="inline-flex items-center gap-1 rounded-md bg-brand-100 px-2 py-0.5 text-xs font-semibold text-brand-900 ring-1 ring-inset ring-brand-200"
                              >
                                <span>{skill}</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRemoveNiceToHaveSkill(skill)
                                  }
                                  aria-label={`Remove ${skill}`}
                                  className="rounded-xs text-brand-700 hover:text-brand-950"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </span>
                            ))}
                          </div>
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={newNiceToHaveInput}
                              onChange={(e) =>
                                setNewNiceToHaveInput(e.target.value)
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleAddNiceToHaveSkill();
                                }
                              }}
                              placeholder={
                                isVi
                                  ? "Thêm kỹ năng Nice-to-have..."
                                  : "Add nice-to-have skill..."
                              }
                              className="flex-1 rounded-lg border border-line-strong bg-surface px-2.5 py-1 text-xs text-ink placeholder:text-muted focus:border-brand-600 focus:bg-card focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={handleAddNiceToHaveSkill}
                              className="inline-flex items-center gap-1 rounded-lg bg-chip px-2.5 py-1 text-xs font-semibold text-ink-2 hover:bg-brand-50"
                            >
                              <Plus className="h-3 w-3" />
                              <span>{isVi ? "Thêm" : "Add"}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* 2. CV Upload & Text Input (#upload deep-link target) */}
            <section
              id="upload"
              className="scroll-mt-24 rounded-2xl border border-line bg-card p-5 shadow-2xs sm:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-700 text-white">
                    <FileText className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-ink">
                      {t.careerGap.uploadCvLabel}
                    </h2>
                    <p className="text-xs text-muted">
                      {isVi
                        ? "Hỗ trợ .txt, .md, .json, .csv, .pdf hoặc dán trực tiếp"
                        : "Supports .txt, .md, .json, .csv, .pdf or direct text editing"}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleLoadSampleCv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-bold text-ink transition-colors hover:bg-brand-50"
                >
                  <Wand2 className="h-3.5 w-3.5 text-brand-700" />
                  <span>
                    {isVi ? "Tải CV Mẫu Developer" : "Load Sample Developer CV"}
                  </span>
                </button>
              </div>

              {/* 5 Humanized Vietnamese IT Sample CVs */}
              <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-xl border border-line bg-slate-50/70 px-3 py-2">
                <span className="mr-1 text-[11px] font-bold text-muted">
                  {isVi ? "5 CV IT ngữ cảnh thật:" : "5 Realistic IT CVs:"}
                </span>
                {SAMPLE_IT_CVS.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => {
                      setCvText(isVi ? sample.cvTextVi : sample.cvTextEn);
                      setUploadedFileName(sample.fileName);
                      setUploadNotice(null);
                      setParsedCv(null);
                      setCvParseError(null);
                    }}
                    title={isVi ? sample.contextVi : sample.contextEn}
                    className="inline-flex items-center gap-1 rounded-full border border-line-strong bg-card px-2.5 py-0.5 text-[11px] font-semibold text-ink-2 transition-colors hover:border-brand-700/40 hover:bg-brand-50 hover:text-brand-700"
                  >
                    <span>{sample.candidateName}</span>
                    <span className="rounded bg-brand-50 px-1 py-0.5 text-[9px] font-bold text-brand-700">
                      {isVi ? sample.badgeVi : sample.badgeEn}
                    </span>
                  </button>
                ))}
              </div>

              {/* Upload Drop / Action Bar */}
              <div className="mt-4">
                <input
                  ref={fileInputRef}
                  id="cv-file-upload"
                  type="file"
                  accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,.txt,.md,.json,.csv"
                  onChange={handleFileUpload}
                  className="sr-only"
                />
                <label
                  htmlFor="cv-file-upload"
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed border-line-strong bg-surface px-4 py-3 text-xs transition-colors hover:border-brand-700/40 hover:bg-brand-50"
                >
                  <span className="flex items-center gap-2.5 font-semibold text-ink-2">
                    <Upload className="h-4 w-4 text-brand-700" />
                    <span>
                      {uploadedFileName
                        ? uploadedFileName
                        : isVi
                          ? "Chọn tệp CV từ máy tính (.pdf, .docx, ảnh, .txt, .md)"
                          : "Choose CV file (.pdf, .docx, image, .txt, .md)"}
                    </span>
                  </span>
                  <span className="shrink-0 rounded-lg bg-card px-2.5 py-1 font-bold text-brand-700 shadow-2xs ring-1 ring-line">
                    {isVi ? "Chọn tệp" : "Browse"}
                  </span>
                </label>
              </div>

              {uploadNotice && (
                <p className="mt-2.5 rounded-lg bg-success-soft px-3 py-2 text-xs font-medium text-success ring-1 ring-inset ring-success/20">
                  {uploadNotice}
                </p>
              )}

              {/* Editable CV Textarea */}
              <div className="mt-3.5">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <label
                    htmlFor="cv-textarea"
                    className="font-semibold text-ink-2"
                  >
                    {isVi ? "Nội dung CV / Kinh nghiệm" : "CV Summary & Experience"}
                  </label>
                  {cvText.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setCvText("");
                        setUploadedFileName(null);
                        setUploadNotice(null);
                        setParsedCv(null);
                        setCvParseError(null);
                      }}
                      className="inline-flex items-center gap-1 font-medium text-muted hover:text-danger-ink"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>{isVi ? "Xóa CV" : "Clear"}</span>
                    </button>
                  )}
                </div>

                <textarea
                  id="cv-textarea"
                  rows={6}
                  value={cvText}
                  onChange={(e) => {
                    setCvText(e.target.value);
                    if (parsedCv) {
                      setParsedCv(null);
                    }
                    setErrorMessage(null);
                  }}
                  placeholder={t.careerGap.pasteCvPlaceholder}
                  className="w-full rounded-xl border border-line-strong bg-card p-3.5 text-xs leading-relaxed text-ink placeholder:text-muted focus:border-brand-600 focus:ring-2 focus:ring-brand-600 focus:ring-offset-2 focus:outline-none sm:text-sm"
                />

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleParseCv}
                    disabled={isParsingCv || cvText.trim().length < 30}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3.5 py-2 text-xs font-bold text-brand-700 transition-colors hover:bg-brand-100 disabled:cursor-not-allowed disabled:bg-chip disabled:text-disabled disabled:border-line"
                  >
                    {isParsingCv ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {isParsingCv
                        ? isVi
                          ? "Đang chuẩn hóa CV..."
                          : "Structuring CV..."
                        : isVi
                          ? "Chuẩn hóa & Xem trước CV"
                          : "Structure & Preview CV"}
                    </span>
                  </button>

                  {parsedCv && (
                    <span className="text-[11px] font-medium text-success">
                      {isVi
                        ? "Đã chuẩn hóa CV — xem trước dữ liệu AI sẽ phân tích từ CV của bạn."
                        : "CV structured — preview of what AI will analyze from your CV."}
                    </span>
                  )}
                </div>

                {cvParseError && (
                  <p className="mt-2 rounded-lg bg-danger-soft px-3 py-2 text-xs font-medium text-danger-ink ring-1 ring-inset ring-danger/20">
                    {cvParseError}
                  </p>
                )}

                {parsedCv && (
                  <div className="mt-3.5 rounded-xl border border-brand-200 bg-brand-50 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-ink">
                          {isVi ? "Xem trước CV đã chuẩn hóa" : "Structured CV Preview"}
                          {parsedCv.candidateName ? ` · ${parsedCv.candidateName}` : ""}
                        </p>
                        {parsedCv.summary && (
                          <p className="mt-0.5 line-clamp-2 text-xs text-body">
                            {parsedCv.summary}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setParsedCv(null)}
                        aria-label={isVi ? "Đóng xem trước CV" : "Dismiss CV preview"}
                        className="rounded-lg p-1 text-muted transition-colors hover:bg-chip hover:text-ink"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Total Years Experience (Read-only Preview) */}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-ink-2">
                        {isVi ? "Kinh nghiệm:" : "Experience:"}
                      </span>
                      <span className="inline-flex items-center rounded-lg border border-brand-200 bg-card px-2.5 py-1 text-xs font-bold text-ink">
                        {parsedCv.totalYearsExperience}
                      </span>
                      <span className="text-xs text-body">
                        {isVi ? "năm thực tế" : "actual years"}
                      </span>
                      <Link
                        href="/it-jobs"
                        className="ml-auto inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 hover:underline"
                      >
                        <span>
                          {isVi
                            ? "Xem xếp hạng tất cả việc làm →"
                            : "Rank all open jobs →"}
                        </span>
                      </Link>
                      {parsedCv.experienceBreakdown &&
                        parsedCv.experienceBreakdown.overlappedMonths > 0 && (
                          <span
                            title={parsedCv.experienceBreakdown.intervals
                              .map((iv) => `${iv.label}: ${iv.startYm} → ${iv.endYm}`)
                              .join(" | ")}
                            className="inline-flex items-center rounded-full bg-warning-soft px-2.5 py-0.5 text-[11px] font-semibold text-warning-ink ring-1 ring-inset ring-warning/25"
                          >
                            {isVi
                              ? `Đã loại trừ ${parsedCv.experienceBreakdown.overlappedMonths} tháng làm song song (tổng cộng dồn ${parsedCv.experienceBreakdown.rawSumYears} năm)`
                              : `Excluded ${parsedCv.experienceBreakdown.overlappedMonths} overlapping months (raw sum ${parsedCv.experienceBreakdown.rawSumYears} yrs)`}
                          </span>
                        )}
                      {parsedCv.experienceBreakdown &&
                        parsedCv.experienceBreakdown.overlappedMonths === 0 &&
                        parsedCv.experienceBreakdown.calculationMethod ===
                          "interval_merge" &&
                        parsedCv.experienceBreakdown.intervals.length > 0 && (
                          <span className="inline-flex items-center rounded-full bg-card px-2.5 py-0.5 text-[11px] font-medium text-muted ring-1 ring-inset ring-line">
                            {isVi
                              ? `Tính từ ${parsedCv.experienceBreakdown.intervals.length} mốc công việc (bỏ qua Học vấn)`
                              : `Computed from ${parsedCv.experienceBreakdown.intervals.length} work intervals (education excluded)`}
                          </span>
                        )}
                    </div>

                    {/* Extracted Skills + Apply Button */}
                    {parsedCv.skills.length > 0 && (
                      <div className="mt-3 border-t border-brand-200 pt-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-body">
                            {isVi
                              ? `Kỹ năng trích xuất (${parsedCv.skills.length})`
                              : `Extracted Skills (${parsedCv.skills.length})`}
                          </span>
                          <button
                            type="button"
                            onClick={handleApplyParsedCvSkills}
                            className="inline-flex items-center gap-1 rounded-lg bg-brand-700 px-2.5 py-1 text-[11px] font-bold text-white shadow-2xs transition-colors hover:bg-brand-800"
                          >
                            <Check className="h-3 w-3" />
                            <span>
                              {isVi ? "Áp dụng kỹ năng" : "Apply skills"}
                            </span>
                          </button>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {parsedCv.skills.map((skill) => (
                            <span
                              key={`parsed-skill-${skill}`}
                              className="inline-flex items-center rounded-full border border-line bg-card px-2.5 py-0.5 text-[11px] font-semibold text-ink-2"
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Experiences List */}
                    {parsedCv.experiences.length > 0 && (
                      <div className="mt-3 border-t border-brand-200 pt-3">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-body">
                          {isVi ? "Kinh nghiệm làm việc" : "Experiences"}
                        </p>
                        <ul className="mt-1.5 space-y-1.5">
                          {parsedCv.experiences.map((exp, idx) => (
                            <li
                              key={`parsed-exp-${idx}`}
                              className="rounded-lg bg-card px-2.5 py-1.5 text-xs text-ink-2 ring-1 ring-line"
                            >
                              <div className="flex flex-wrap items-baseline justify-between gap-1">
                                <span className="font-semibold text-ink">
                                  {exp.role || (isVi ? "Vị trí" : "Role")}
                                  {exp.company ? ` · ${exp.company}` : ""}
                                </span>
                                {exp.period && (
                                  <span className="text-[11px] text-muted">
                                    {exp.period}
                                  </span>
                                )}
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Projects List */}
                    {parsedCv.projects.length > 0 && (
                      <div className="mt-3 border-t border-brand-200 pt-3">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-body">
                          {isVi ? "Dự án nổi bật" : "Projects"}
                        </p>
                        <ul className="mt-1.5 space-y-1.5">
                          {parsedCv.projects.map((proj, idx) => (
                            <li
                              key={`parsed-proj-${idx}`}
                              className="rounded-lg bg-card px-2.5 py-1.5 text-xs text-ink-2 ring-1 ring-line"
                            >
                              <p className="font-semibold text-ink">
                                {proj.name}
                              </p>
                              {proj.techStack.length > 0 && (
                                <div className="mt-1 flex flex-wrap gap-1">
                                  {proj.techStack.map((tech) => (
                                    <span
                                      key={`proj-${idx}-tech-${tech}`}
                                      className="rounded-md bg-chip px-1.5 py-0.5 text-[10px] font-medium text-ink-2"
                                    >
                                      {tech}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* 3. Interactive Current Skills Selector */}
            <section className="rounded-2xl border border-line bg-card p-5 shadow-2xs sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-200">
                    <Layers className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-ink">
                      {t.careerGap.currentSkillsLabel}
                    </h2>
                    <p className="text-xs text-muted">
                      {isVi
                        ? "Bấm chọn nhanh hoặc nhập kỹ năng riêng (Enter để thêm)"
                        : "Toggle popular skills or add custom tags (Enter to add)"}
                    </p>
                  </div>
                </div>

                {currentSkills.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      userEditedSkillsRef.current = true;
                      setCurrentSkills([]);
                    }}
                    className="text-xs font-semibold text-muted hover:text-danger-ink"
                  >
                    {isVi
                      ? `Bỏ chọn (${currentSkills.length})`
                      : `Clear (${currentSkills.length})`}
                  </button>
                )}
              </div>

              {/* Popular Skill Pills */}
              <div className="mt-4 flex flex-wrap gap-1.5">
                {popularSkills.map((skill) => {
                  const active = isSkillSelected(skill);
                  return (
                    <button
                      key={skill}
                      type="button"
                      onClick={() => toggleSkill(skill)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                        active
                          ? "bg-brand-700 text-white shadow-2xs ring-1 ring-brand-700"
                          : "border border-line-strong bg-card text-ink-2 hover:bg-brand-50"
                      }`}
                    >
                      {active && <Check className="h-3 w-3 text-white" />}
                      <span>{skill}</span>
                    </button>
                  );
                })}
              </div>

              {/* Custom-Added Skill Pills */}
              {customOnlySkills.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5 border-t border-line pt-3">
                  {customOnlySkills.map((skill) => (
                    <button
                      key={`custom-${skill}`}
                      type="button"
                      onClick={() => toggleSkill(skill)}
                      className="inline-flex items-center gap-1 rounded-full bg-brand-700 px-3 py-1 text-xs font-semibold text-white shadow-2xs hover:bg-brand-800"
                    >
                      <span>{skill}</span>
                      <X className="h-3 w-3" />
                    </button>
                  ))}
                </div>
              )}

              {/* Custom Skill Input */}
              <div className="mt-4 flex gap-2">
                <input
                  type="text"
                  value={customSkillInput}
                  onChange={(e) => setCustomSkillInput(e.target.value)}
                  onKeyDown={handleCustomSkillKeyDown}
                  placeholder={
                    isVi
                      ? "Thêm kỹ năng khác (VD: GraphQL, Redis, Rust)..."
                      : "Add custom skill (e.g. GraphQL, Redis, Rust)..."
                  }
                  aria-label="Custom skill tag"
                  className="min-w-0 flex-1 rounded-xl border border-line-strong bg-card px-3.5 py-2 text-xs text-ink placeholder:text-muted focus:border-brand-600 focus:ring-2 focus:ring-brand-600 focus:ring-offset-2 focus:outline-none sm:text-sm"
                />
                <button
                  type="button"
                  onClick={handleAddCustomSkill}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-line bg-card px-3.5 py-2 text-xs font-bold text-ink transition-colors hover:bg-brand-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{isVi ? "Thêm" : "Add"}</span>
                </button>
              </div>
            </section>

            {/* 4. Roadmap Context Card */}
            <section className="rounded-2xl border border-line bg-card p-5 shadow-2xs sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-200">
                    <Clock className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-ink">
                      {isVi ? "Ngữ cảnh Lộ trình Học" : "Roadmap Context"}
                    </h2>
                    <p className="text-xs text-muted">
                      {isVi
                        ? "Điều chỉnh thời lượng và mục tiêu công ty để tối ưu lộ trình"
                        : "Tune weekly hours, timeline, and target company style"}
                    </p>
                  </div>
                </div>

                <span className="inline-flex items-center rounded-full bg-brand-50 px-3 py-1 text-xs font-bold text-brand-700 ring-1 ring-inset ring-brand-200">
                  {(() => {
                    const budget = getRoadmapBudgetHours(roadmapContext);
                    return isVi
                      ? `Ngân sách: ${budget}h trong ${roadmapContext.targetWeeks} tuần`
                      : `Budget: ${budget}h over ${roadmapContext.targetWeeks} weeks`;
                  })()}
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {/* Hours / week */}
                <div>
                  <p className="mb-1.5 text-xs font-semibold text-ink-2">
                    {isVi ? "Thời gian học mỗi tuần" : "Hours/week"}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {HOURS_PER_WEEK_OPTIONS.map((hours) => {
                      const active = roadmapContext.hoursPerWeek === hours;
                      return (
                        <button
                          key={`hours-${hours}`}
                          type="button"
                          onClick={() =>
                            setRoadmapContext((prev) => ({
                              ...prev,
                              hoursPerWeek: hours,
                            }))
                          }
                          aria-pressed={active}
                          className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                            active
                              ? "bg-brand-700 text-white shadow-2xs ring-1 ring-brand-700"
                              : "border border-line-strong bg-card text-ink-2 hover:bg-brand-50"
                          }`}
                        >
                          {hours}h
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Target timeline */}
                <div>
                  <p className="mb-1.5 text-xs font-semibold text-ink-2">
                    {isVi ? "Mốc phỏng vấn" : "Target timeline"}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {TARGET_WEEKS_OPTIONS.map((weeks) => {
                      const active = roadmapContext.targetWeeks === weeks;
                      return (
                        <button
                          key={`weeks-${weeks}`}
                          type="button"
                          onClick={() =>
                            setRoadmapContext((prev) => ({
                              ...prev,
                              targetWeeks: weeks,
                            }))
                          }
                          aria-pressed={active}
                          className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                            active
                              ? "bg-brand-700 text-white shadow-2xs ring-1 ring-brand-700"
                              : "border border-line-strong bg-card text-ink-2 hover:bg-brand-50"
                          }`}
                        >
                          {isVi ? `${weeks} tuần` : `${weeks}w`}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Company type */}
                <div>
                  <p className="mb-1.5 text-xs font-semibold text-ink-2">
                    {isVi ? "Loại hình công ty" : "Company type"}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {COMPANY_TYPE_OPTIONS.map((companyType) => {
                      const active = roadmapContext.companyType === companyType;
                      return (
                        <button
                          key={`company-${companyType}`}
                          type="button"
                          onClick={() =>
                            setRoadmapContext((prev) => ({
                              ...prev,
                              companyType,
                            }))
                          }
                          aria-pressed={active}
                          className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                            active
                              ? "bg-brand-700 text-white shadow-2xs ring-1 ring-brand-700"
                              : "border border-line-strong bg-card text-ink-2 hover:bg-brand-50"
                          }`}
                        >
                          {companyType}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>

            {/* 5. Validation Error Alert & Submit CTA */}
            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-danger/25 bg-danger-soft p-4 text-xs font-semibold text-danger-ink sm:text-sm"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
                <span>{errorMessage}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isAnalyzing}
              className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-brand-700 px-6 py-4 text-sm font-bold text-white shadow-md transition-all hover:bg-brand-800 hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-brand-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-chip disabled:text-disabled sm:text-base"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin text-brand-700" />
                  <span>
                    {isVi
                      ? "Đang phân tích CV & tạo lộ trình AI..."
                      : "Analyzing Career Gap & Generating Roadmap..."}
                  </span>
                </>
              ) : (
                <>
                  <Sparkles className="h-5 w-5 text-white" />
                  <span>
                    {isVi
                      ? "Phân tích Khoảng cách Kỹ năng"
                      : "Analyze My Career Gap"}
                  </span>
                </>
              )}
            </button>

            {isAnalyzing && (
              <div
                aria-live="polite"
                className="rounded-2xl border border-brand-200 bg-brand-50/70 p-4 shadow-2xs"
              >
                <div className="space-y-2.5">
                  {(isVi
                    ? [
                        "1. Trích xuất & đối chiếu bằng chứng kỹ năng từ CV",
                        "2. Chấm điểm năng lực theo thang Rubric 1–5",
                        "3. Tối ưu lộ trình học tập theo quỹ thời gian",
                      ]
                    : [
                        "1. Extracting & verifying CV skill evidence",
                        "2. Scoring capabilities against 1–5 Rubric",
                        "3. Building time-budgeted learning roadmap",
                      ]
                  ).map((label, idx) => {
                    const done = idx < analysisStep;
                    const active = idx === analysisStep;
                    return (
                      <div
                        key={label}
                        className={`flex items-center gap-2.5 text-xs font-semibold ${
                          done
                            ? "text-emerald-700"
                            : active
                              ? "text-brand-800"
                              : "text-muted"
                        }`}
                      >
                        {done ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                        ) : active ? (
                          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-brand-700" />
                        ) : (
                          <Clock className="h-4 w-4 shrink-0 text-muted/70" />
                        )}
                        <span>{label}</span>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-3 flex justify-end">
                  <button
                    type="button"
                    onClick={() => analyzeAbortRef.current?.abort()}
                    className="inline-flex items-center gap-1 rounded-lg border border-line bg-card px-2.5 py-1 text-[11px] font-semibold text-body hover:border-danger hover:text-danger-ink"
                  >
                    <X className="h-3 w-3" />
                    <span>{isVi ? "Hủy" : "Cancel"}</span>
                  </button>
                </div>
              </div>
            )}

            {rateLimit && (
              <p className="text-center text-xs text-muted">
                {isVi ? (
                  <>
                    Còn{" "}
                    <span
                      className={`font-bold ${
                        rateLimit.remaining === 0
                          ? "text-danger-ink"
                          : "text-brand-700"
                      }`}
                    >
                      {rateLimit.remaining}/{rateLimit.limit}
                    </span>{" "}
                    lượt phân tích hôm nay (mỗi lần nhấn phân tích trừ 1 lượt)
                  </>
                ) : (
                  <>
                    <span
                      className={`font-bold ${
                        rateLimit.remaining === 0
                          ? "text-danger-ink"
                          : "text-brand-700"
                      }`}
                    >
                      {rateLimit.remaining}/{rateLimit.limit}
                    </span>{" "}
                    analyses left today (each analysis uses 1 turn)
                  </>
                )}
              </p>
            )}
          </form>

          {/* RIGHT PANEL: AI Analysis Results, Roadmap & History (7 cols) */}
          <div ref={resultsTopRef} className="space-y-6 lg:col-span-7">
            {activeAnalysis ? (
              <>
                {/* 1. Match Score Card */}
                <section className="overflow-hidden rounded-2xl border border-line bg-card shadow-sm">
                  <div className="border-b border-brand-800 bg-brand-700 px-6 py-4 text-white">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-accent-400">
                          {t.careerGap.matchScore}
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="truncate text-lg font-bold text-white sm:text-xl">
                            {activeAnalysis.targetRole}
                          </h2>
                          {activeAnalysis.targetLevel && (
                            <span className="inline-flex shrink-0 items-center rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 text-xs font-bold text-white">
                              {activeAnalysis.targetLevel}
                            </span>
                          )}
                          {activeAnalysis.roadmapContext && (
                            <span className="inline-flex shrink-0 items-center rounded-full border border-white/20 bg-brand-800 px-2.5 py-0.5 text-xs font-semibold text-white">
                              {activeAnalysis.roadmapContext.hoursPerWeek}h/
                              {isVi ? "tuần" : "wk"} ·{" "}
                              {activeAnalysis.roadmapContext.targetWeeks}
                              {isVi ? "t" : "w"} ·{" "}
                              {activeAnalysis.roadmapContext.companyType}
                            </span>
                          )}
                        </div>
                        {activeAnalysis.job && (
                          <Link
                            href={`/it-jobs/${activeAnalysis.job.slug}`}
                            className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-white/80 hover:text-white hover:underline"
                          >
                            <span>{activeAnalysis.job.company.name}</span>
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Link>
                        )}
                      </div>

                      {/* AI Provider Badge & Export Markdown */}
                      <div className="flex flex-wrap items-center gap-2">
                        {activeAnalysis.cached === true && (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/15 px-3 py-1 text-xs font-bold text-white">
                            <DatabaseZap className="h-3.5 w-3.5 text-accent-400" />
                            <span>{isVi ? "Đã lưu đệm" : "Cached"}</span>
                          </span>
                        )}
                        <span
                          title={
                            activeAnalysis.provider === "mock"
                              ? activeAnalysis.fallbackReason === "provider_error"
                                ? isVi
                                  ? "AI provider tạm thời gián đoạn — đang dùng bộ chấm điểm xác định theo Rubric."
                                  : "AI provider temporarily unavailable — using deterministic rubric engine."
                                : isVi
                                  ? "Chế độ ước lượng xác định theo Rubric (không gọi LLM ngoài)."
                                  : "Deterministic rubric mode (offline estimate)."
                              : undefined
                          }
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                            activeAnalysis.provider === "mock"
                              ? "border border-amber-300/60 bg-amber-100 text-amber-950"
                              : "bg-accent-500 text-brand-950"
                          }`}
                        >
                          <Cpu className="h-3.5 w-3.5" />
                          <span>
                            {getProviderLabel(activeAnalysis.provider, isVi)}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={handleExportMarkdown}
                          className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-white/20"
                        >
                          <Download className="h-3.5 w-3.5 text-white" />
                          <span>
                            {isVi ? "Xuất báo cáo (.md)" : "Export (.md)"}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="p-6">
                    {activeAnalysis.provider === "mock" && (
                      <div
                        role="status"
                        className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/70 bg-amber-50 px-4 py-3 text-xs text-amber-950"
                      >
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                          <span>
                            {activeAnalysis.fallbackReason === "provider_error"
                              ? isVi
                                ? "AI provider tạm thời gián đoạn — kết quả này đang dùng bộ chấm điểm xác định theo Rubric."
                                : "AI provider was temporarily unavailable — showing deterministic Rubric fallback."
                              : isVi
                                ? "Đang chạy chế độ Ước lượng Offline theo Rubric (chưa cấu hình LLM API key)."
                                : "Running in Offline Deterministic Rubric mode (no external LLM key configured)."}
                          </span>
                        </div>
                        {activeAnalysis.fallbackReason === "provider_error" && (
                          <button
                            type="button"
                            onClick={() => formTopRef.current?.requestSubmit()}
                            disabled={isAnalyzing}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-900 px-3 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-amber-800 disabled:opacity-50"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>
                              {isVi ? "Thử lại với AI" : "Retry with AI"}
                            </span>
                          </button>
                        )}
                      </div>
                    )}

                    <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center">
                      {/* Circular SVG Progress Ring (0-100%) */}
                      <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
                        <svg
                          className="h-36 w-36 -rotate-90"
                          viewBox="0 0 128 128"
                          role="img"
                          aria-label={`${t.careerGap.matchScore}: ${clampedScore}%`}
                        >
                          <circle
                            cx="64"
                            cy="64"
                            r={ringRadius}
                            fill="none"
                            stroke={scoreTheme.track}
                            strokeWidth="10"
                          />
                          <circle
                            cx="64"
                            cy="64"
                            r={ringRadius}
                            fill="none"
                            stroke={scoreTheme.stroke}
                            strokeWidth="10"
                            strokeLinecap="round"
                            strokeDasharray={ringCircumference}
                            strokeDashoffset={ringOffset}
                            className="transition-all duration-700 ease-out"
                          />
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                          <span
                            className={`text-3xl font-bold tracking-tight ${scoreTheme.scoreText}`}
                          >
                            {clampedScore}%
                          </span>
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                            {isVi ? "Độ khớp" : "Match"}
                          </span>
                        </div>
                      </div>

                      {/* Executive Summary & Readiness Pill */}
                      <div className="flex-1 text-center sm:text-left">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ring-1 ring-inset ${scoreTheme.badgeBg}`}
                        >
                          {scoreTheme.level === "high" ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          ) : scoreTheme.level === "mid" ? (
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 shrink-0" />
                          )}
                          <span>
                            {isVi ? scoreTheme.labelVi : scoreTheme.labelEn}
                          </span>
                        </span>
                        <p className="mt-3 text-sm leading-relaxed text-ink-2">
                          {activeAnalysis.summary}
                        </p>

                        <div className="mt-4 flex flex-wrap justify-center gap-2 text-xs sm:justify-start">
                          <span className="inline-flex items-center gap-1 rounded-lg bg-success-soft px-2.5 py-1 font-semibold text-success">
                            <Check className="h-3 w-3" />
                            <span>
                              {activeAnalysis.matchedSkills.length}{" "}
                              {isVi ? "đáp ứng" : "matched"}
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-lg bg-warning-soft px-2.5 py-1 font-semibold text-warning-ink">
                            <AlertTriangle className="h-3 w-3" />
                            <span>
                              {activeAnalysis.weakSkills.length}{" "}
                              {isVi ? "cần củng cố" : "to deepen"}
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-lg bg-danger-soft px-2.5 py-1 font-semibold text-danger-ink">
                            <X className="h-3 w-3" />
                            <span>
                              {activeAnalysis.missingSkills.length}{" "}
                              {isVi ? "còn thiếu" : "missing"}
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2.5 py-1 font-semibold text-brand-700">
                            <Clock className="h-3 w-3" />
                            <span>
                              ~{totalRoadmapHours}h{" "}
                              {isVi ? "lộ trình" : "roadmap"}
                            </span>
                          </span>
                        </div>

                        {activeAnalysis && resolvedApplyJob && (
                          <div className="mt-4 flex justify-center sm:justify-start">
                            <button
                              type="button"
                              onClick={() => setApplyModalOpen(true)}
                              className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-brand-700"
                            >
                              <Briefcase className="h-3.5 w-3.5" />
                              <span>{t.applications.applyWithAi}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-xs">
                      <span className="font-medium text-muted">
                        {isVi
                          ? "Đánh giá AI này có chính xác & hữu ích với bạn không?"
                          : "Was this AI analysis accurate and helpful?"}
                      </span>
                      {aiFeedbackById[activeAnalysis.id] === "helpful" ||
                      aiFeedbackById[activeAnalysis.id] === "inaccurate" ? (
                        <span className="inline-flex items-center gap-1.5 font-semibold text-success">
                          <Check className="h-3.5 w-3.5" />
                          <span>
                            {isVi
                              ? "Cảm ơn phản hồi của bạn!"
                              : "Thanks for your feedback!"}
                          </span>
                        </span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={
                              aiFeedbackById[activeAnalysis.id] === "submitting"
                            }
                            onClick={() =>
                              void handleAiFeedback(activeAnalysis, "helpful")
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 font-semibold text-ink-2 transition-colors hover:border-success/40 hover:bg-success-soft hover:text-success disabled:opacity-50"
                          >
                            <ThumbsUp className="h-3.5 w-3.5" />
                            <span>{isVi ? "Chính xác" : "Helpful"}</span>
                          </button>
                          <button
                            type="button"
                            disabled={
                              aiFeedbackById[activeAnalysis.id] === "submitting"
                            }
                            onClick={() =>
                              void handleAiFeedback(activeAnalysis, "inaccurate")
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 font-semibold text-ink-2 transition-colors hover:border-danger/40 hover:bg-danger-soft hover:text-danger-ink disabled:opacity-50"
                          >
                            <ThumbsDown className="h-3.5 w-3.5" />
                            <span>{isVi ? "Chưa đúng" : "Needs work"}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </section>

                {/* Before / After Progress Diff */}
                {compareCandidates.length > 0 && (
                  <section className="rounded-2xl border border-brand-200 bg-card p-5 shadow-2xs">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-ink">
                          {isVi
                            ? "So sánh Tiến bộ (Before / After)"
                            : "Before / After Progress Diff"}
                        </h3>
                        {gapDiff && !gapDiff.sameRole && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                            {isVi
                              ? "Khác vị trí mục tiêu"
                              : "Different target role"}
                          </span>
                        )}
                      </div>
                      <select
                        aria-label={isVi ? "So sánh với bản phân tích" : "Compare with analysis"}
                        value={selectedCompareRecord?.id ?? ""}
                        onChange={(e) => setCompareAnalysisId(e.target.value)}
                        className="h-8 max-w-[260px] rounded-lg border border-line-strong bg-surface px-2.5 text-xs font-medium text-ink"
                      >
                        {!selectedCompareRecord && (
                          <option value="">
                            {isVi
                              ? "Chọn bản phân tích để so sánh..."
                              : "Select snapshot to compare..."}
                          </option>
                        )}
                        {compareCandidates.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.targetRole} ({item.matchScore}% ·{" "}
                            {formatDisplayDate(item.createdAt, locale)})
                          </option>
                        ))}
                      </select>
                    </div>

                    {gapDiff && selectedCompareRecord ? (
                      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
                        <span
                          className={`rounded-full px-3 py-1 font-bold ${
                            gapDiff.scoreDelta > 0
                              ? "bg-emerald-50 text-emerald-700"
                              : gapDiff.scoreDelta < 0
                                ? "bg-rose-50 text-rose-700"
                                : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {isVi ? "Độ khớp:" : "Match:"}{" "}
                          {gapDiff.scoreDelta > 0
                            ? `+${gapDiff.scoreDelta}%`
                            : `${gapDiff.scoreDelta}%`}
                        </span>
                        {gapDiff.gapHoursDelta !== null && (
                          <span className="rounded-full bg-brand-50 px-3 py-1 font-bold text-brand-700">
                            {isVi ? "Giờ gap:" : "Gap hours:"}{" "}
                            {gapDiff.gapHoursDelta > 0
                              ? `+${gapDiff.gapHoursDelta}h`
                              : `${gapDiff.gapHoursDelta}h`}
                          </span>
                        )}
                        {gapDiff.newlyMatchedSkills.length > 0 && (
                          <span className="text-emerald-700">
                            <strong>{isVi ? "Mới đạt:" : "Newly matched:"}</strong>{" "}
                            {gapDiff.newlyMatchedSkills.join(", ")}
                          </span>
                        )}
                        {gapDiff.resolvedMissingSkills.length > 0 && (
                          <span className="text-brand-700">
                            <strong>{isVi ? "Đã bù đắp:" : "Gaps closed:"}</strong>{" "}
                            {gapDiff.resolvedMissingSkills.join(", ")}
                          </span>
                        )}
                      </div>
                    ) : (
                      <p className="mt-2.5 text-xs text-muted">
                        {isVi
                          ? "Chưa có bản phân tích cùng vị trí để tự động so sánh. Chọn một bản từ danh sách nếu muốn so sánh chéo."
                          : "No previous snapshot for this role yet. Select one from the dropdown to compare anyway."}
                      </p>
                    )}
                  </section>
                )}

                {/* 2. Skill Gap Matrix */}
                <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {/* Matched Skills */}
                  <div className="rounded-2xl border border-success/25 bg-card p-5 shadow-2xs">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="inline-flex items-center gap-2 text-sm font-bold text-ink">
                        <CheckCircle2 className="h-4 w-4 text-success" />
                        <span>{t.careerGap.matchedSkills}</span>
                      </h3>
                      <span className="rounded-full bg-success-soft px-2 py-0.5 text-xs font-bold text-success">
                        {activeAnalysis.matchedSkills.length}
                      </span>
                    </div>
                    <div className="mt-3.5 flex flex-wrap gap-1.5">
                      {activeAnalysis.matchedSkills.length > 0 ? (
                        activeAnalysis.matchedSkills.map((skill) => (
                          <span
                            key={`matched-${skill}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-success-soft px-2.5 py-1 text-xs font-semibold text-success ring-1 ring-inset ring-success/20"
                          >
                            <Check className="h-3.5 w-3.5 text-success" />
                            <span>{skill}</span>
                          </span>
                        ))
                      ) : (
                        <p className="text-xs text-muted">
                          {isVi
                            ? "Chưa có kỹ năng cốt lõi nào trùng khớp hoàn toàn."
                            : "No core required skills matched yet."}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Weak / Needs Depth Skills */}
                  <div className="rounded-2xl border border-warning/30 bg-card p-5 shadow-2xs">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="inline-flex items-center gap-2 text-sm font-bold text-ink">
                        <AlertTriangle className="h-4 w-4 text-warning" />
                        <span>
                          {isVi
                            ? "Kỹ năng Cơ bản / Cần Chiều sâu"
                            : "Weak / Needs Depth Skills"}
                        </span>
                      </h3>
                      <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs font-bold text-warning-ink">
                        {activeAnalysis.weakSkills.length}
                      </span>
                    </div>
                    <div className="mt-3.5 flex flex-wrap gap-1.5">
                      {activeAnalysis.weakSkills.length > 0 ? (
                        activeAnalysis.weakSkills.map((skill) => (
                          <span
                            key={`weak-${skill}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-warning-soft px-2.5 py-1 text-xs font-semibold text-warning-ink ring-1 ring-inset ring-warning/30"
                          >
                            <AlertTriangle className="h-3 w-3 text-warning-ink" />
                            <span>{skill}</span>
                          </span>
                        ))
                      ) : (
                        <p className="text-xs text-muted">
                          {isVi
                            ? "Không phát hiện kỹ năng ở mức sơ cấp cần cảnh báo."
                            : "No shallow/introductory qualifiers flagged."}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Missing Skills — Critical Gaps */}
                  <div className="rounded-2xl border border-danger/25 bg-card p-5 shadow-2xs">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="inline-flex items-center gap-2 text-sm font-bold text-ink">
                        <XCircle className="h-4 w-4 text-danger" />
                        <span>
                          {isVi
                            ? "Kỹ năng Còn thiếu — Ưu tiên Bổ sung"
                            : "Missing Skills — Critical Gaps"}
                        </span>
                      </h3>
                      <span className="rounded-full bg-danger-soft px-2 py-0.5 text-xs font-bold text-danger-ink">
                        {activeAnalysis.missingSkills.length}
                      </span>
                    </div>
                    <div className="mt-3.5 flex flex-wrap gap-1.5">
                      {activeAnalysis.missingSkills.length > 0 ? (
                        activeAnalysis.missingSkills.map((skill) => (
                          <span
                            key={`missing-${skill}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-danger-soft px-2.5 py-1 text-xs font-semibold text-danger-ink ring-1 ring-inset ring-danger/20"
                          >
                            <X className="h-3 w-3 text-danger-ink" />
                            <span>{skill}</span>
                          </span>
                        ))
                      ) : (
                        <p className="text-xs font-medium text-success">
                          {isVi
                            ? "Tuyệt vời! Bạn không thiếu kỹ năng bắt buộc nào."
                            : "Awesome! Zero critical skill gaps detected."}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Extracted from CV */}
                  <div className="rounded-2xl border border-line bg-card p-5 shadow-2xs">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="inline-flex items-center gap-2 text-sm font-bold text-ink">
                        <Sparkles className="h-4 w-4 text-brand-700" />
                        <span>
                          {isVi ? "Trích xuất từ CV" : "Extracted from CV"}
                        </span>
                      </h3>
                      <span className="rounded-full bg-chip px-2 py-0.5 text-xs font-bold text-ink-2">
                        {activeAnalysis.extractedCvSkills.length}
                      </span>
                    </div>
                    <div className="mt-3.5 flex flex-wrap gap-1.5">
                      {activeAnalysis.extractedCvSkills.length > 0 ? (
                        activeAnalysis.extractedCvSkills.map((skill) => (
                          <span
                            key={`cv-${skill}`}
                            className="rounded-lg bg-chip px-2.5 py-1 text-xs font-medium text-ink-2 ring-1 ring-inset ring-line"
                          >
                            {skill}
                          </span>
                        ))
                      ) : (
                        <p className="text-xs text-muted">
                          {isVi
                            ? "Phân tích dựa trên danh sách kỹ năng bạn đã chọn."
                            : "Analyzed from your manually toggled skill pills."}
                        </p>
                      )}
                    </div>
                  </div>
                </section>

                {/* 2.5 Skill Evidence & Rubric Breakdown */}
                {activeAnalysis.skillAssessments &&
                  activeAnalysis.skillAssessments.length > 0 && (
                    <section className="rounded-2xl border border-line bg-card p-6 shadow-2xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="inline-flex items-center gap-2 text-base font-bold text-ink">
                          <Quote className="h-4 w-4 text-brand-700" />
                          <span>
                            {isVi
                              ? "Chi tiết Đánh giá & Bằng chứng CV"
                              : "Skill Evidence & Rubric Breakdown"}
                          </span>
                        </h3>
                        <div className="flex items-center gap-2">
                          {typeof activeAnalysis.totalGapHours === "number" &&
                            activeAnalysis.totalGapHours > 0 && (
                              <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
                                +{activeAnalysis.totalGapHours}h{" "}
                                {isVi ? "bù đắp" : "gap"}
                              </span>
                            )}
                          <span className="rounded-full bg-chip px-2.5 py-0.5 text-xs font-bold text-ink-2">
                            {activeAnalysis.skillAssessments.length}
                          </span>
                        </div>
                      </div>

                      {typeof activeAnalysis.totalGapHours === "number" &&
                        totalRoadmapHours > 0 &&
                        activeAnalysis.totalGapHours > totalRoadmapHours && (
                          <p className="mt-2 text-xs text-muted">
                            {isVi
                              ? `Tổng thời lượng cần bù đắp toàn diện là ${activeAnalysis.totalGapHours}h; lộ trình bên dưới ưu tiên cô đọng trong ${totalRoadmapHours}h theo quỹ thời gian bạn đã chọn.`
                              : `Full skill-gap estimate is ${activeAnalysis.totalGapHours}h; the roadmap below prioritizes the highest-impact ${totalRoadmapHours}h within your study budget.`}
                          </p>
                        )}

                      <div className="mt-4 space-y-3">
                        {activeAnalysis.skillAssessments.map((item) => {
                          const levelBadgeClass =
                            item.candidateLevel >= item.requiredLevel
                              ? "bg-success-soft text-success ring-success/20"
                              : item.candidateLevel > 0
                                ? "bg-warning-soft text-warning-ink ring-warning/30"
                                : "bg-danger-soft text-danger-ink ring-danger/20";

                          return (
                            <div
                              key={`assessment-${item.skill}`}
                              className="rounded-xl border border-line bg-surface p-3.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-bold text-ink">
                                    {item.skill}
                                  </span>
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                      item.category === "nice_to_have"
                                        ? "bg-brand-50 text-brand-700"
                                        : "bg-chip text-ink-2"
                                    }`}
                                  >
                                    {item.category === "nice_to_have"
                                      ? "Nice-to-have"
                                      : "Must-have"}
                                  </span>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-bold ring-1 ring-inset ${levelBadgeClass}`}
                                  >
                                    {item.candidateLevel >= item.requiredLevel ? (
                                      <Check className="h-3 w-3" />
                                    ) : item.candidateLevel > 0 ? (
                                      <AlertTriangle className="h-3 w-3" />
                                    ) : (
                                      <X className="h-3 w-3" />
                                    )}
                                    <span>
                                      {item.candidateLevel}/{item.requiredLevel}
                                    </span>
                                  </span>
                                  {item.estimatedGapHours > 0 && (
                                    <span className="inline-flex items-center rounded-lg bg-chip px-2 py-0.5 text-xs font-semibold text-ink-2 ring-1 ring-inset ring-line">
                                      +{item.estimatedGapHours}h
                                    </span>
                                  )}
                                </div>
                              </div>

                              <p className="mt-2 text-xs italic leading-relaxed text-body">
                                {item.evidenceQuote
                                  ? `“${item.evidenceQuote}”`
                                  : isVi
                                    ? "Chưa tìm thấy bằng chứng trong CV"
                                    : "No direct evidence found in CV"}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  )}

                {/* 3. Personalized Learning Roadmap Timeline */}
                <section className="rounded-2xl border border-line bg-card p-6 shadow-2xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold text-ink">
                        {t.careerGap.roadmapTitle}
                      </h2>
                      <p className="mt-0.5 text-xs text-muted">
                        {isVi
                          ? `${activeAnalysis.roadmap.length} giai đoạn thực chiến • Tổng thời lượng ước tính ${totalRoadmapHours} giờ`
                          : `${activeAnalysis.roadmap.length} structured phases • ~${totalRoadmapHours}h estimated study time`}
                      </p>
                    </div>

                    {roadmapProgress.total > 0 && (
                      <div className="flex items-center gap-2.5 rounded-xl border border-success/20 bg-success-soft px-3 py-1.5">
                        <span className="text-xs font-bold text-success">
                          {roadmapProgress.completed}/{roadmapProgress.total}{" "}
                          {isVi ? "hoàn thành" : "done"} ({roadmapProgress.percent}
                          %)
                        </span>
                        <div className="h-2 w-16 overflow-hidden rounded-full bg-line">
                          <div
                            className="h-full rounded-full bg-success transition-all duration-300"
                            style={{ width: `${roadmapProgress.percent}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <ol className="relative mt-6 ml-3 space-y-6 border-l-2 border-brand-200">
                    {activeAnalysis.roadmap.map((milestone, idx) => (
                      <li key={`${milestone.phase}-${idx}`} className="pl-6">
                        <span className="absolute -left-[13px] flex h-6 w-6 items-center justify-center rounded-full bg-brand-700 text-xs font-bold text-white ring-4 ring-card">
                          {idx + 1}
                        </span>

                        <div className="rounded-2xl border border-line bg-surface p-5 transition-colors hover:border-brand-700/40 hover:bg-card">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="rounded-md bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-700">
                              {milestone.phase}
                            </span>

                            <div className="flex items-center gap-2">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ${getPriorityStyle(
                                  milestone.priority,
                                )}`}
                              >
                                {milestone.priority}
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-full bg-card px-2.5 py-0.5 text-xs font-semibold text-ink-2 ring-1 ring-inset ring-line">
                                <Clock className="h-3 w-3 text-brand-700" />
                                {milestone.estimatedHours}h
                              </span>
                            </div>
                          </div>

                          <h3 className="mt-3 text-base font-bold text-ink">
                            {milestone.title}
                          </h3>

                          {/* Skills Covered Pills */}
                          {milestone.skillsCovered.length > 0 && (
                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                              {milestone.skillsCovered.map((skill) => (
                                <span
                                  key={`${idx}-skill-${skill}`}
                                  className="rounded-md bg-card px-2 py-0.5 text-[11px] font-semibold text-ink-2 ring-1 ring-inset ring-line"
                                >
                                  {skill}
                                </span>
                              ))}
                            </div>
                          )}

                          {/* Action Items Checklist */}
                          <ul className="mt-4 space-y-2">
                            {milestone.actionItems.map((action, actionIdx) => {
                              const actionKey = `${idx}-${actionIdx}`;
                              const checked = Boolean(
                                checkedActions[actionKey],
                              );
                              return (
                                <li key={actionKey}>
                                  <button
                                    type="button"
                                    role="checkbox"
                                    aria-checked={checked}
                                    onClick={() => toggleActionItem(actionKey)}
                                    className="flex w-full items-start gap-2.5 text-left text-xs leading-relaxed text-ink-2 transition-colors hover:text-ink sm:text-sm"
                                  >
                                    <span
                                      className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition-colors ${
                                        checked
                                          ? "border-success bg-success text-white"
                                          : "border-line-strong bg-card"
                                      }`}
                                    >
                                      {checked && <Check className="h-3 w-3" />}
                                    </span>
                                    <span
                                      className={
                                        checked
                                          ? "text-muted line-through"
                                          : ""
                                      }
                                    >
                                      {action}
                                    </span>
                                  </button>
                                </li>
                              );
                            })}
                          </ul>

                          {/* Curated Learning Resources */}
                          {milestone.resources.length > 0 && (
                            <div className="mt-4 border-t border-line pt-3.5">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                                {isVi
                                  ? "Tài liệu & Học liệu Đề xuất"
                                  : "Recommended Learning Resources"}
                              </p>
                              <div className="mt-2 flex flex-col gap-2">
                                {milestone.resources.map((res, resIdx) => {
                                  const safeHref = /^https?:\/\//i.test(res.url)
                                    ? res.url
                                    : "https://roadmap.sh";
                                  return (
                                    <a
                                      key={`${idx}-res-${resIdx}`}
                                      href={safeHref}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="group flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-3.5 py-2.5 text-xs transition-all hover:border-brand-700/40 hover:shadow-2xs"
                                    >
                                      <div className="flex min-w-0 items-center gap-2.5">
                                        <BookOpen className="h-4 w-4 shrink-0 text-brand-700" />
                                        <span className="truncate font-semibold text-ink group-hover:text-brand-700">
                                          {res.title}
                                        </span>
                                      </div>
                                      <div className="flex shrink-0 items-center gap-2">
                                        <span className="rounded-md bg-brand-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-brand-700">
                                          {res.type}
                                        </span>
                                        <ExternalLink className="h-3.5 w-3.5 text-muted group-hover:text-brand-700" />
                                      </div>
                                    </a>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      </li>
                    ))}
                  </ol>
                </section>

                {/* 4. AI CV Bullet Improver (STAR/XYZ Rewrite) */}
                <section className="rounded-2xl border border-line bg-card p-6 shadow-2xs">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Wand2 className="h-4 w-4 text-brand-700" />
                        <h3 className="text-base font-bold text-ink">
                          {isVi
                            ? "AI Gợi ý Nâng cấp CV (STAR / XYZ)"
                            : "AI CV Bullet Improver (STAR / XYZ)"}
                        </h3>
                        {rewriteProvider && (
                          <span className="rounded-md bg-brand-50 px-2 py-0.5 text-[10px] font-bold text-brand-700">
                            {rewriteProvider === "mock"
                              ? isVi
                                ? "Ước lượng Offline"
                                : "Offline Estimate"
                              : `${rewriteProvider.toUpperCase()} AI`}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-muted">
                        {isVi
                          ? "Viết lại gạch đầu dòng cho các kỹ năng còn yếu theo chuẩn định lượng mà không bịa đặt kinh nghiệm."
                          : "Reframe weak skill bullets into measurable STAR/XYZ statements without fabricating experience."}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={isRewritingCv}
                      onClick={() => void handleRewriteCv()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-brand-800 disabled:opacity-60"
                    >
                      {isRewritingCv ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {isRewritingCv
                          ? isVi
                            ? "Đang gợi ý..."
                            : "Generating..."
                          : rewriteSuggestions.length > 0
                            ? isVi
                              ? "Tạo lại gợi ý"
                              : "Regenerate"
                            : isVi
                              ? "Gợi ý sửa CV bằng AI"
                              : "Suggest CV Improvements"}
                      </span>
                    </button>
                  </div>

                  {rewriteError && (
                    <p className="mt-3 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2 text-xs font-semibold text-danger-ink">
                      {rewriteError}
                    </p>
                  )}

                  {rewriteSuggestions.length > 0 && (
                    <div className="mt-4 space-y-3">
                      {rewriteSuggestions.map((item, idx) => (
                        <div
                          key={`${item.skill}-${idx}`}
                          className="rounded-xl border border-line bg-surface p-4"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="rounded-md bg-brand-50 px-2.5 py-0.5 text-xs font-bold text-brand-700">
                              {item.skill}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleApplyBulletToCv(item.after, idx)}
                                className="inline-flex items-center gap-1 rounded-lg border border-line bg-card px-2.5 py-1 text-[11px] font-semibold text-body hover:border-brand-600 hover:text-brand-700"
                              >
                                {appliedBulletIdx === idx ? (
                                  <>
                                    <Check className="h-3 w-3 text-emerald-600" />
                                    <span className="text-emerald-700">
                                      {isVi ? "Đã thêm" : "Added"}
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <Plus className="h-3 w-3" />
                                    <span>{isVi ? "Thêm vào CV" : "Apply to CV"}</span>
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleCopyBullet(item.after, idx)}
                                className="inline-flex items-center gap-1 rounded-lg border border-line bg-card px-2.5 py-1 text-[11px] font-semibold text-body hover:border-brand-600 hover:text-brand-700"
                              >
                                {copiedBulletIdx === idx ? (
                                  <>
                                    <Check className="h-3 w-3 text-emerald-600" />
                                    <span className="text-emerald-700">
                                      {isVi ? "Đã chép" : "Copied"}
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" />
                                    <span>{isVi ? "Sao chép" : "Copy"}</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>

                          <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            <div className="rounded-lg border border-rose-200/70 bg-rose-50/60 p-2.5 text-xs text-body">
                              <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-rose-700">
                                {isVi ? "Trước (Hiện tại)" : "Before"}
                              </p>
                              <p className="leading-relaxed">{item.before}</p>
                            </div>
                            <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/70 p-2.5 text-xs text-ink">
                              <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                                {isVi ? "Sau (Đề xuất AI)" : "After (AI Suggestion)"}
                              </p>
                              <p className="font-medium leading-relaxed">
                                {item.after}
                              </p>
                            </div>
                          </div>

                          <p className="mt-2 text-[11px] text-muted">
                            <span className="font-semibold text-body">
                              {isVi ? "Lý do: " : "Why: "}
                            </span>
                            {item.rationale}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </>
            ) : (
              /* Initial Workspace Guide State before first analysis */
              <section className="rounded-2xl border border-dashed border-brand-200 bg-brand-50 p-8 text-center shadow-2xs sm:p-10">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-700 text-white shadow-md">
                  <Sparkles className="h-7 w-7 text-white" />
                </div>
                <h2 className="mt-4 text-xl font-bold text-ink">
                  {isVi
                    ? "Sẵn sàng Phân tích Khoảng cách Kỹ năng của Bạn"
                    : "Ready to Benchmark Your Engineering Profile"}
                </h2>
                <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-body">
                  {isVi
                    ? "Chọn một vị trí IT bên trái, tải lên CV (hoặc dùng CV Mẫu 1 chạm) rồi nhấn Phân tích để nhận điểm độ khớp (%), ma trận lỗ hổng kỹ năng và lộ trình học tập chi tiết."
                    : "Select a target IT job on the left, upload your CV (or click Load Sample Developer CV), and run the analyzer to unlock your 0–100% Match Score, Skill Gap Matrix, and step-by-step Learning Roadmap."}
                </p>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={handleLoadSampleCv}
                    className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-brand-800 sm:text-sm"
                  >
                    <Wand2 className="h-4 w-4 text-white" />
                    <span>
                      {isVi
                        ? "Điền nhanh CV Mẫu Developer"
                        : "1-Click Load Sample Developer CV"}
                    </span>
                  </button>
                </div>

                <div className="mt-8 grid grid-cols-1 gap-3 text-left sm:grid-cols-3">
                  <div className="rounded-xl border border-line bg-card p-4">
                    <p className="text-xs font-bold text-brand-700">01</p>
                    <p className="mt-1 text-xs font-bold text-ink">
                      {isVi ? "Chấm điểm Độ khớp CV" : "0–100% Match Ring"}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-muted">
                      {isVi
                        ? "Đo lường chính xác mức độ đáp ứng yêu cầu công việc thực tế."
                        : "Color-coded readiness score benchmarked against real JD stacks."}
                    </p>
                  </div>
                  <div className="rounded-xl border border-line bg-card p-4">
                    <p className="text-xs font-bold text-success">02</p>
                    <p className="mt-1 text-xs font-bold text-ink">
                      {isVi ? "Ma trận Kỹ năng 4 chiều" : "4-Way Skill Matrix"}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-muted">
                      {isVi
                        ? "Tách biệt rõ kỹ năng vững, kỹ năng còn mỏng và lỗ hổng cốt lõi."
                        : "Separates strong matches, shallow skills, and critical missing gaps."}
                    </p>
                  </div>
                  <div className="rounded-xl border border-line bg-card p-4">
                    <p className="text-xs font-bold text-accent-700">03</p>
                    <p className="mt-1 text-xs font-bold text-ink">
                      {isVi ? "Lộ trình Học theo Tuần" : "Actionable Roadmap"}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-muted">
                      {isVi
                        ? "Danh sách đầu việc cụ thể kèm tài liệu chuẩn chính thức."
                        : "Prioritized milestones with estimated hours and official docs."}
                    </p>
                  </div>
                </div>
              </section>
            )}

            {/* 4. Recent Saved Analyses History */}
            <section className="rounded-2xl border border-line bg-card p-6 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <History className="h-4.5 w-4.5 text-brand-700" />
                  <h2 className="text-base font-bold text-ink">
                    {t.careerGap.historyTitle}
                  </h2>
                </div>
                <span className="text-xs font-medium text-muted">
                  {historyLoading
                    ? isVi
                      ? "Đang tải..."
                      : "Refreshing..."
                    : `${history.length} ${isVi ? "bản lưu" : "saved"}`}
                </span>
              </div>

              {history.length === 0 ? (
                <p className="mt-4 rounded-xl border border-line bg-surface p-4 text-xs text-muted">
                  {isVi
                    ? "Chưa có lịch sử phân tích nào được lưu. Kết quả phân tích của bạn sẽ tự động xuất hiện tại đây."
                    : "No saved analyses yet. Run an analysis on the left and it will automatically appear here for instant review."}
                </p>
              ) : (
                <div className="mt-4 space-y-2.5">
                  {history.map((item) => {
                    const isSelected = activeAnalysis?.id === item.id;
                    const itemTheme = getScoreTheme(item.matchScore);
                    const isDeleting = deletingId === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center gap-2 rounded-xl border p-2 transition-all ${
                          isSelected
                            ? "border-brand-700 bg-brand-50 ring-1 ring-brand-700/30"
                            : "border-line bg-card hover:border-brand-700/40 hover:bg-surface"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectHistoryItem(item)}
                          className="flex min-w-0 flex-1 items-center justify-between gap-4 rounded-lg p-1.5 text-left"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate text-sm font-bold text-ink">
                                {item.targetRole}
                              </p>
                              {item.job?.company?.name && (
                                <span className="rounded-md bg-chip px-2 py-0.5 text-[11px] font-semibold text-ink-2">
                                  {item.job.company.name}
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                              <span>
                                {formatDisplayDate(item.createdAt, locale)}
                              </span>
                              <span>•</span>
                              <span>
                                {item.matchedSkills.length}{" "}
                                {isVi ? "đáp ứng" : "matched"} /{" "}
                                {item.missingSkills.length}{" "}
                                {isVi ? "thiếu" : "missing"}
                              </span>
                              <span>•</span>
                              <span className="font-medium text-brand-700">
                                {getProviderLabel(item.provider, isVi)}
                              </span>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <span
                              className={`rounded-xl px-3 py-1.5 text-sm font-bold ring-1 ring-inset ${itemTheme.badgeBg}`}
                            >
                              {item.matchScore}%
                            </span>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleEditFromHistory(item)}
                          title={
                            isVi
                              ? "Nạp lại vào biểu mẫu để chỉnh sửa & phân tích lại"
                              : "Load into form to edit & re-analyze"
                          }
                          aria-label={
                            isVi
                              ? `Nạp lại ${item.targetRole} để chỉnh sửa`
                              : `Load ${item.targetRole} into form`
                          }
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-brand-50 hover:text-brand-700"
                        >
                          <RotateCcw className="h-4 w-4" />
                        </button>

                        {confirmDeleteId === item.id ? (
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleDeleteHistoryItem(item.id)}
                              disabled={isDeleting}
                              className="inline-flex h-8 items-center rounded-lg bg-danger px-2.5 text-xs font-semibold text-white transition-colors hover:opacity-90 disabled:opacity-50"
                            >
                              {isDeleting ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : isVi ? (
                                "Xóa"
                              ) : (
                                "Delete"
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              disabled={isDeleting}
                              className="inline-flex h-8 items-center rounded-lg border border-line bg-card px-2 text-xs font-medium text-body hover:text-ink disabled:opacity-50"
                            >
                              {isVi ? "Hủy" : "Cancel"}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            disabled={isDeleting}
                            aria-label={
                              isVi
                                ? `Xóa phân tích ${item.targetRole}`
                                : `Delete analysis ${item.targetRole}`
                            }
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-danger-soft hover:text-danger-ink disabled:opacity-50"
                          >
                            {isDeleting ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Trash2 className="h-4 w-4" />
                            )}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>

      {activeAnalysis && resolvedApplyJob && (
        <ApplyJobModal
          isOpen={applyModalOpen}
          onClose={() => setApplyModalOpen(false)}
          job={resolvedApplyJob}
          initialCvText={activeAnalysis.cvText || cvText}
          initialAnalysisId={activeAnalysis.id}
          initialMatchScore={activeAnalysis.matchScore}
        />
      )}
    </div>
  );
}
