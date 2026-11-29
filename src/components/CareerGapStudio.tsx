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
  Sparkles,
  Target,
  Trash2,
  Upload,
  Wand2,
  X,
  XCircle,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import type { GapAnalysisResult, RoadmapMilestone } from "@/lib/gap-analyzer";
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
import type { ParsedCvProfile } from "@/lib/cv-parser";
import {
  COMPANY_TYPE_OPTIONS,
  DEFAULT_ROADMAP_CONTEXT,
  HOURS_PER_WEEK_OPTIONS,
  TARGET_WEEKS_OPTIONS,
  getRoadmapBudgetHours,
  type RoadmapContext,
} from "@/lib/roadmap-context";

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

const PDF_SYNTAX_NOISE =
  /^(?:obj|endobj|stream|endstream|xref|trailer|startxref|FlateDecode|Filter|Length|Type|Font|Page|Pages|Catalog|Resources|ProcSet|MediaBox|Parent|Kids|Count|Subtype|BaseFont|Encoding|WinAnsiEncoding|Identity-H)$/i;

function decodePdfEscapes(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch !== "\\") {
      out += ch;
      continue;
    }

    const next = raw[i + 1];
    if (next === undefined) break;

    if (next === "n") {
      out += "\n";
      i += 1;
    } else if (next === "r") {
      out += " ";
      i += 1;
    } else if (next === "t") {
      out += " ";
      i += 1;
    } else if (next === "(" || next === ")" || next === "\\") {
      out += next;
      i += 1;
    } else if (/[0-7]/.test(next)) {
      const octal = raw.slice(i + 1, i + 4).match(/^[0-7]{1,3}/)?.[0] ?? next;
      const code = parseInt(octal, 8);
      if (code >= 32 && code <= 126) {
        out += String.fromCharCode(code);
      }
      i += octal.length;
    } else {
      out += next;
      i += 1;
    }
  }
  return out;
}

function extractPdfOperatorsText(content: string): string[] {
  const fragments: string[] = [];
  const btBlocks = content.match(/\bBT\b[\s\S]*?\bET\b/g) ?? [];

  for (const block of btBlocks) {
    const literalRegex = /\((?:\\.|[^\\()])*\)/g;
    let match: RegExpExecArray | null = literalRegex.exec(block);
    while (match) {
      const inner = match[0].slice(1, -1);
      const decoded = decodePdfEscapes(inner)
        .replace(/[^\x20-\x7E\u00A0-\u1EF9\n]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (decoded.length >= 2 && !PDF_SYNTAX_NOISE.test(decoded)) {
        fragments.push(decoded);
      }
      match = literalRegex.exec(block);
    }
  }

  return fragments;
}

async function tryInflateStream(
  chunk: Uint8Array,
  format: "deflate" | "deflate-raw",
): Promise<string | null> {
  if (typeof DecompressionStream === "undefined") {
    return null;
  }

  try {
    const ds = new DecompressionStream(format);
    const writer = ds.writable.getWriter();
    const writePromise = writer.write(new Uint8Array(chunk)).then(() => writer.close());
    const responseTextPromise = new Response(ds.readable).text();
    const [, text] = await Promise.all([writePromise, responseTextPromise]);
    return text;
  } catch {
    return null;
  }
}

export async function extractReadablePdfText(bytes: Uint8Array): Promise<string> {
  const latin1 = new TextDecoder("latin1").decode(bytes);
  const collected: string[] = [];

  // 1. Extract uncompressed PDF text operators first
  collected.push(...extractPdfOperatorsText(latin1));

  // 2. Attempt decompressing FlateDecode stream blocks (up to first 24 streams for speed)
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let streamMatch: RegExpExecArray | null = streamRegex.exec(latin1);
  let streamCount = 0;

  while (streamMatch && streamCount < 24) {
    streamCount += 1;
    const rawStream = streamMatch[1];
    if (rawStream && rawStream.length > 0 && rawStream.length < 512_000) {
      const streamBytes = new Uint8Array(rawStream.length);
      for (let i = 0; i < rawStream.length; i += 1) {
        streamBytes[i] = rawStream.charCodeAt(i) & 0xff;
      }

      const inflated =
        (await tryInflateStream(streamBytes, "deflate")) ??
        (await tryInflateStream(streamBytes, "deflate-raw"));

      if (inflated) {
        collected.push(...extractPdfOperatorsText(inflated));
      }
    }
    streamMatch = streamRegex.exec(latin1);
  }

  if (collected.length > 0) {
    return collected.join(" ").replace(/\s+/g, " ").trim();
  }

  return "";
}

function getScoreTheme(score: number) {
  if (score >= 75) {
    return {
      stroke: "#10B981",
      track: "#D1FAE5",
      badgeBg: "bg-emerald-50 text-emerald-800 ring-emerald-600/20",
      scoreText: "text-emerald-600",
      labelEn: "Strong Role Fit",
      labelVi: "Độ phù hợp Cao",
    };
  }
  if (score >= 50) {
    return {
      stroke: "#4F46E5",
      track: "#E0E7FF",
      badgeBg: "bg-indigo-50 text-indigo-800 ring-indigo-600/20",
      scoreText: "text-indigo-600",
      labelEn: "Promising Fit — Actionable Gaps",
      labelVi: "Khá phù hợp — Có thể bứt phá",
    };
  }
  return {
    stroke: "#F59E0B",
    track: "#FEF3C7",
    badgeBg: "bg-amber-50 text-amber-800 ring-amber-600/25",
    scoreText: "text-amber-600",
    labelEn: "High Growth Opportunity",
    labelVi: "Cần bổ sung Kỹ năng Trọng tâm",
  };
}

function getProviderLabel(
  provider: "deepseek" | "gemini" | "openai" | "mock",
): string {
  if (provider === "deepseek") return "DeepSeek AI";
  if (provider === "gemini") return "Gemini AI";
  if (provider === "openai") return "OpenAI";
  return "Smart AI Engine";
}

function getPriorityStyle(priority: RoadmapMilestone["priority"]): string {
  if (priority === "High") {
    return "bg-rose-50 text-rose-700 ring-rose-600/20";
  }
  if (priority === "Medium") {
    return "bg-indigo-50 text-indigo-700 ring-indigo-600/20";
  }
  return "bg-slate-100 text-slate-700 ring-slate-500/20";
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
  const [roadmapContext, setRoadmapContext] = useState<RoadmapContext>(
    DEFAULT_ROADMAP_CONTEXT,
  );

  const [currentSkills, setCurrentSkills] = useState<string[]>([]);
  const [customSkillInput, setCustomSkillInput] = useState<string>("");

  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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
  const [checkedActions, setCheckedActions] = useState<Record<string, boolean>>(
    {},
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const resultsTopRef = useRef<HTMLDivElement | null>(null);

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
    setCurrentSkills((prev) =>
      prev.length > 0 ? prev : ["TypeScript", "React", "Docker"],
    );
  };

  const handleFileUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setErrorMessage(null);
    setUploadedFileName(file.name);

    try {
      const lowerName = file.name.toLowerCase();
      if (lowerName.endsWith(".pdf") || file.type === "application/pdf") {
        const formData = new FormData();
        formData.append("file", file);
        const res = await fetch("/api/cv/parse-pdf", {
          method: "POST",
          body: formData,
        });
        const data = (await res.json().catch(() => null)) as {
          text?: string;
          error?: string;
        } | null;

        if (!res.ok) {
          setErrorMessage(
            data?.error ??
              (isVi
                ? "Không thể đọc tệp PDF này. Vui lòng dán nội dung CV trực tiếp."
                : "Could not parse this PDF file. Please paste your CV text directly."),
          );
          return;
        }

        const extracted = typeof data?.text === "string" ? data.text.trim() : "";
        if (extracted.length > 0) {
          setCvText(extracted);
          setUploadNotice(
            isVi
              ? `Đã trích xuất văn bản từ ${file.name}. Bạn có thể kiểm tra hoặc chỉnh sửa bên dưới.`
              : `Extracted readable text from ${file.name}. Review or edit your CV content below.`,
          );
        } else {
          setUploadNotice(
            isVi
              ? `Tệp ${file.name} dạng ảnh quét hoặc không chứa lớp văn bản — vui lòng dán nội dung CV trực tiếp vào ô văn bản bên dưới.`
              : `${file.name} appears to be scanned or has no text layer — please paste or edit your CV text directly below.`,
          );
        }
      } else {
        const text = await file.text();
        setCvText(text);
        setUploadNotice(
          isVi
            ? `Đã đọc tệp ${file.name} (${text.length.toLocaleString()} ký tự).`
            : `Loaded ${file.name} (${text.length.toLocaleString()} characters).`,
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
      setCurrentSkills(effectiveSkills);
      setCustomSkillInput("");
    }

    setErrorMessage(null);
    setIsAnalyzing(true);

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
      setCheckedActions(completedListToMap(data.analysis.completedActions));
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
    } catch {
      setErrorMessage(
        isVi
          ? "Không thể kết nối máy chủ phân tích AI. Vui lòng thử lại."
          : "Network error while analyzing your career gap. Please try again.",
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSelectHistoryItem = (item: StudioAnalysisRecord) => {
    setActiveAnalysis(item);
    setCheckedActions(completedListToMap(item.completedActions));
    setErrorMessage(null);
    if (resultsTopRef.current) {
      resultsTopRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  };

  const toggleActionItem = async (key: string) => {
    if (!activeAnalysis) return;

    const prevChecked = checkedActions;
    const prevAnalysis = activeAnalysis;
    const prevHistory = history;

    const nextChecked = {
      ...prevChecked,
      [key]: !prevChecked[key],
    };
    const nextList = checkedMapToList(nextChecked);

    setCheckedActions(nextChecked);
    setActiveAnalysis({ ...activeAnalysis, completedActions: nextList });
    setHistory((current) =>
      current.map((item) =>
        item.id === activeAnalysis.id
          ? { ...item, completedActions: nextList }
          : item,
      ),
    );

    try {
      const res = await fetch(`/api/career-gap/history/${activeAnalysis.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ completedActions: nextList }),
      });
      if (!res.ok) {
        throw new Error("Failed to save progress");
      }
    } catch {
      setCheckedActions(prevChecked);
      setActiveAnalysis(prevAnalysis);
      setHistory(prevHistory);
      setErrorMessage(
        isVi
          ? "Không thể lưu tiến độ lộ trình. Vui lòng thử lại."
          : "Could not save roadmap progress. Please try again.",
      );
    }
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
      if (activeAnalysis?.id === id) {
        setActiveAnalysis(null);
        setCheckedActions({});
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

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      {/* Studio Hero Banner */}
      <section className="border-b border-slate-800 bg-gradient-to-br from-[#0F172A] via-slate-900 to-indigo-950 py-10 text-white sm:py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-1 text-xs font-semibold text-emerald-300">
                <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                <span>
                  {isVi
                    ? "AI Skill Gap Engine 2.0 • Chấm điểm CV & Lộ trình Học tập"
                    : "AI Skill Gap Engine 2.0 • Real-Time CV Scoring & Roadmap"}
                </span>
              </div>

              <h1 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-4xl">
                {t.careerGap.title}
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-300 sm:text-base">
                {t.careerGap.subtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleLoadSampleCv}
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-200 transition-colors hover:bg-emerald-500/25 sm:text-sm"
              >
                <Wand2 className="h-4 w-4 text-emerald-300" />
                <span>
                  {isVi ? "Thử ngay với CV Mẫu" : "Load Sample Developer CV"}
                </span>
              </button>
              <Link
                href="/it-jobs"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:border-slate-600 hover:text-white sm:text-sm"
              >
                <Briefcase className="h-4 w-4 text-indigo-400" />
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
            onSubmit={handleAnalyzeSubmit}
            noValidate
            className="space-y-6 lg:col-span-5"
          >
            {/* 1. Target Mode Switch & Role Selector */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
                  <Target className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {t.careerGap.targetJobLabel}
                  </h2>
                  <p className="text-xs text-slate-500">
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
                className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1"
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
                      ? "bg-white text-indigo-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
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
                      ? "bg-white text-indigo-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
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
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 shadow-2xs transition-colors focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                    >
                      {jobs.map((job) => (
                        <option key={job.id} value={job.slug}>
                          {job.title} — {job.company.name} ({job.level})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Selected Job Required Skill Preview Card */}
                  <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {selectedJob.title}
                        </p>
                        <p className="mt-0.5 text-xs font-medium text-slate-600">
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
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200 transition-colors hover:bg-indigo-100"
                      >
                        <span>{isVi ? "Xem JD" : "View JD"}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>

                    <div className="mt-3">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-900/70">
                        {isVi ? "Kỹ năng Yêu cầu:" : "Required Stack:"}
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {selectedJob.skills.map((skill) => (
                          <span
                            key={`${selectedJob.id}-${skill}`}
                            className="rounded-md bg-white px-2 py-0.5 text-xs font-semibold text-indigo-800 ring-1 ring-inset ring-indigo-200/90"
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
                      className="block text-xs font-semibold text-slate-700"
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
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                    />
                    <p className="text-xs text-slate-500">
                      {isVi
                        ? "AI sẽ tự động suy luận bộ kỹ năng chuẩn công nghiệp cho vai trò bạn nhập."
                        : "CareerGap AI automatically infers industry-standard core skills for any custom role."}
                    </p>
                  </div>

                  {/* 6-Level Rubric Selector */}
                  <div className="space-y-1.5">
                    <span className="block text-xs font-semibold text-slate-700">
                      {isVi ? "Cấp độ Mục tiêu (Rubric)" : "Target Level (Rubric)"}
                    </span>
                    <div
                      role="radiogroup"
                      aria-label={isVi ? "Cấp độ mục tiêu" : "Target level"}
                      className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1 sm:grid-cols-6"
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
                                ? "bg-indigo-600 text-white shadow-xs"
                                : "text-slate-600 hover:bg-white/70 hover:text-slate-900"
                            }`}
                          >
                            {level}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Paste Real Job Description (JD) & AI Parse */}
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="custom-jd-textarea"
                        className="text-xs font-semibold text-slate-700"
                      >
                        {isVi
                          ? "Dán Mô tả Công việc (JD thực tế)"
                          : "Paste Real Job Description (JD)"}
                      </label>
                      <button
                        type="button"
                        onClick={handleParseJd}
                        disabled={isParsingJd}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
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
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                    />

                    {jdParseError && (
                      <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{jdParseError}</span>
                      </div>
                    )}

                    {(mustHaveSkills.length > 0 ||
                      niceToHaveSkills.length > 0 ||
                      minYearsExperience !== null) && (
                      <div className="space-y-3 rounded-lg border border-indigo-100 bg-white p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-900/70">
                            {isVi
                              ? "Yêu cầu đã bóc tách (có thể chỉnh sửa)"
                              : "Extracted Requirements (Editable)"}
                          </span>
                          {minYearsExperience !== null && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-inset ring-amber-200">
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
                          <p className="text-[11px] font-bold text-slate-700">
                            {isVi
                              ? "Must-have (Điều kiện cần)"
                              : "Must-have (Required)"}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {mustHaveSkills.map((skill) => (
                              <span
                                key={`must-${skill}`}
                                className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-800 ring-1 ring-inset ring-indigo-200"
                              >
                                <span>{skill}</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRemoveMustHaveSkill(skill)
                                  }
                                  aria-label={`Remove ${skill}`}
                                  className="rounded-xs text-indigo-500 hover:text-indigo-900"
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
                              className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={handleAddMustHaveSkill}
                              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                            >
                              <Plus className="h-3 w-3" />
                              <span>{isVi ? "Thêm" : "Add"}</span>
                            </button>
                          </div>
                        </div>

                        {/* Nice-to-have Skills */}
                        <div className="space-y-1.5">
                          <p className="text-[11px] font-bold text-slate-700">
                            {isVi
                              ? "Nice-to-have (Điểm cộng)"
                              : "Nice-to-have (Bonus)"}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {niceToHaveSkills.map((skill) => (
                              <span
                                key={`nice-${skill}`}
                                className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-200"
                              >
                                <span>{skill}</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRemoveNiceToHaveSkill(skill)
                                  }
                                  aria-label={`Remove ${skill}`}
                                  className="rounded-xs text-emerald-600 hover:text-emerald-900"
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
                              className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={handleAddNiceToHaveSkill}
                              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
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
              className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
                    <FileText className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      {t.careerGap.uploadCvLabel}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {isVi
                        ? "Hỗ trợ .txt, .md, .json, .csv, .pdf hoặc dán trực tiếp"
                        : "Supports .txt, .md, .json, .csv, .pdf or direct text editing"}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleLoadSampleCv}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 ring-1 ring-inset ring-emerald-600/20 transition-colors hover:bg-emerald-100"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  <span>
                    {isVi ? "Tải CV Mẫu Developer" : "Load Sample Developer CV"}
                  </span>
                </button>
              </div>

              {/* Upload Drop / Action Bar */}
              <div className="mt-4">
                <input
                  ref={fileInputRef}
                  id="cv-file-upload"
                  type="file"
                  accept=".txt,.md,.json,.csv,.pdf"
                  onChange={handleFileUpload}
                  className="sr-only"
                />
                <label
                  htmlFor="cv-file-upload"
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/80 px-4 py-3 text-xs transition-colors hover:border-indigo-400 hover:bg-indigo-50/40"
                >
                  <span className="flex items-center gap-2.5 font-semibold text-slate-700">
                    <Upload className="h-4 w-4 text-indigo-600" />
                    <span>
                      {uploadedFileName
                        ? uploadedFileName
                        : isVi
                          ? "Chọn tệp CV từ máy tính (.txt, .md, .json, .csv, .pdf)"
                          : "Choose CV file (.txt, .md, .json, .csv, .pdf)"}
                    </span>
                  </span>
                  <span className="shrink-0 rounded-lg bg-white px-2.5 py-1 font-bold text-indigo-600 shadow-2xs ring-1 ring-slate-200">
                    {isVi ? "Chọn tệp" : "Browse"}
                  </span>
                </label>
              </div>

              {uploadNotice && (
                <p className="mt-2.5 rounded-lg bg-emerald-50/80 px-3 py-2 text-xs font-medium text-emerald-800 ring-1 ring-inset ring-emerald-600/15">
                  {uploadNotice}
                </p>
              )}

              {/* Editable CV Textarea */}
              <div className="mt-3.5">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <label
                    htmlFor="cv-textarea"
                    className="font-semibold text-slate-700"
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
                      className="inline-flex items-center gap-1 font-medium text-slate-500 hover:text-rose-600"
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
                    setErrorMessage(null);
                  }}
                  placeholder={t.careerGap.pasteCvPlaceholder}
                  className="w-full rounded-xl border border-slate-300 bg-white p-3.5 text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none sm:text-sm"
                />

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleParseCv}
                    disabled={isParsingCv || cvText.trim().length < 30}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-700 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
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
                    <span className="text-[11px] font-medium text-emerald-700">
                      {isVi
                        ? "Đã chuẩn hóa CV — bạn có thể chỉnh sửa trước khi phân tích."
                        : "CV structured — you can adjust before analyzing."}
                    </span>
                  )}
                </div>

                {cvParseError && (
                  <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 ring-1 ring-inset ring-rose-600/15">
                    {cvParseError}
                  </p>
                )}

                {parsedCv && (
                  <div className="mt-3.5 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900">
                          {isVi ? "Xem trước CV đã chuẩn hóa" : "Structured CV Preview"}
                          {parsedCv.candidateName ? ` · ${parsedCv.candidateName}` : ""}
                        </p>
                        {parsedCv.summary && (
                          <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">
                            {parsedCv.summary}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setParsedCv(null)}
                        aria-label={isVi ? "Đóng xem trước CV" : "Dismiss CV preview"}
                        className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-200/60 hover:text-slate-700"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Editable Total Years Experience */}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <label
                        htmlFor="parsed-cv-years"
                        className="text-xs font-semibold text-slate-700"
                      >
                        {isVi ? "Kinh nghiệm:" : "Experience:"}
                      </label>
                      <input
                        id="parsed-cv-years"
                        type="number"
                        min={0}
                        max={40}
                        step={0.5}
                        value={parsedCv.totalYearsExperience}
                        onChange={(e) => {
                          const val = Number.parseFloat(e.target.value);
                          const nextYears = Number.isFinite(val)
                            ? Math.min(40, Math.max(0, val))
                            : 0;
                          setParsedCv((prev) =>
                            prev ? { ...prev, totalYearsExperience: nextYears } : prev,
                          );
                        }}
                        className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-900 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                      />
                      <span className="text-xs text-slate-600">
                        {isVi ? "năm kinh nghiệm" : "years exp"}
                      </span>
                    </div>

                    {/* Extracted Skills + Apply Button */}
                    {parsedCv.skills.length > 0 && (
                      <div className="mt-3 border-t border-emerald-200/70 pt-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                            {isVi
                              ? `Kỹ năng trích xuất (${parsedCv.skills.length})`
                              : `Extracted Skills (${parsedCv.skills.length})`}
                          </span>
                          <button
                            type="button"
                            onClick={handleApplyParsedCvSkills}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-2xs transition-colors hover:bg-emerald-700"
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
                              className="inline-flex items-center rounded-full border border-emerald-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700"
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Experiences List */}
                    {parsedCv.experiences.length > 0 && (
                      <div className="mt-3 border-t border-emerald-200/70 pt-3">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                          {isVi ? "Kinh nghiệm làm việc" : "Experiences"}
                        </p>
                        <ul className="mt-1.5 space-y-1.5">
                          {parsedCv.experiences.map((exp, idx) => (
                            <li
                              key={`parsed-exp-${idx}`}
                              className="rounded-lg bg-white/80 px-2.5 py-1.5 text-xs text-slate-700 ring-1 ring-slate-200/80"
                            >
                              <div className="flex flex-wrap items-baseline justify-between gap-1">
                                <span className="font-semibold text-slate-900">
                                  {exp.role || (isVi ? "Vị trí" : "Role")}
                                  {exp.company ? ` · ${exp.company}` : ""}
                                </span>
                                {exp.period && (
                                  <span className="text-[11px] text-slate-500">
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
                      <div className="mt-3 border-t border-emerald-200/70 pt-3">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                          {isVi ? "Dự án nổi bật" : "Projects"}
                        </p>
                        <ul className="mt-1.5 space-y-1.5">
                          {parsedCv.projects.map((proj, idx) => (
                            <li
                              key={`parsed-proj-${idx}`}
                              className="rounded-lg bg-white/80 px-2.5 py-1.5 text-xs text-slate-700 ring-1 ring-slate-200/80"
                            >
                              <p className="font-semibold text-slate-900">
                                {proj.name}
                              </p>
                              {proj.techStack.length > 0 && (
                                <div className="mt-1 flex flex-wrap gap-1">
                                  {proj.techStack.map((tech) => (
                                    <span
                                      key={`proj-${idx}-tech-${tech}`}
                                      className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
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
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-600/15">
                    <Layers className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      {t.careerGap.currentSkillsLabel}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {isVi
                        ? "Bấm chọn nhanh hoặc nhập kỹ năng riêng (Enter để thêm)"
                        : "Toggle popular skills or add custom tags (Enter to add)"}
                    </p>
                  </div>
                </div>

                {currentSkills.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCurrentSkills([])}
                    className="text-xs font-semibold text-slate-500 hover:text-rose-600"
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
                          ? "bg-indigo-600 text-white shadow-2xs ring-1 ring-indigo-600"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200/80 hover:text-slate-900"
                      }`}
                    >
                      {active && <Check className="h-3 w-3 text-emerald-300" />}
                      <span>{skill}</span>
                    </button>
                  );
                })}
              </div>

              {/* Custom-Added Skill Pills */}
              {customOnlySkills.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
                  {customOnlySkills.map((skill) => (
                    <button
                      key={`custom-${skill}`}
                      type="button"
                      onClick={() => toggleSkill(skill)}
                      className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1 text-xs font-semibold text-white shadow-2xs hover:bg-emerald-700"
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
                  className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none sm:text-sm"
                />
                <button
                  type="button"
                  onClick={handleAddCustomSkill}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 transition-colors hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{isVi ? "Thêm" : "Add"}</span>
                </button>
              </div>
            </section>

            {/* 4. Roadmap Context Card */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600 ring-1 ring-inset ring-amber-600/15">
                    <Clock className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      {isVi ? "Ngữ cảnh Lộ trình Học" : "Roadmap Context"}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {isVi
                        ? "Điều chỉnh thời lượng và mục tiêu công ty để tối ưu lộ trình"
                        : "Tune weekly hours, timeline, and target company style"}
                    </p>
                  </div>
                </div>

                <span className="inline-flex items-center rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700 ring-1 ring-inset ring-indigo-600/20">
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
                  <p className="mb-1.5 text-xs font-semibold text-slate-700">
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
                              ? "bg-indigo-600 text-white shadow-2xs ring-1 ring-indigo-600"
                              : "bg-slate-100 text-slate-700 hover:bg-slate-200/80 hover:text-slate-900"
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
                  <p className="mb-1.5 text-xs font-semibold text-slate-700">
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
                              ? "bg-indigo-600 text-white shadow-2xs ring-1 ring-indigo-600"
                              : "bg-slate-100 text-slate-700 hover:bg-slate-200/80 hover:text-slate-900"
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
                  <p className="mb-1.5 text-xs font-semibold text-slate-700">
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
                              ? "bg-indigo-600 text-white shadow-2xs ring-1 ring-indigo-600"
                              : "bg-slate-100 text-slate-700 hover:bg-slate-200/80 hover:text-slate-900"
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
                className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-800 sm:text-sm"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{errorMessage}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isAnalyzing}
              className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-indigo-600 to-indigo-500 px-6 py-4 text-sm font-bold text-white shadow-md transition-all hover:from-indigo-500 hover:to-indigo-600 hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-70 sm:text-base"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin text-emerald-300" />
                  <span>
                    {isVi
                      ? "Đang phân tích CV & tạo lộ trình AI..."
                      : "Analyzing Career Gap & Generating Roadmap..."}
                  </span>
                </>
              ) : (
                <>
                  <Sparkles className="h-5 w-5 text-emerald-300" />
                  <span>
                    {isVi
                      ? "Phân tích Khoảng cách Kỹ năng"
                      : "Analyze My Career Gap"}
                  </span>
                </>
              )}
            </button>

            {rateLimit && (
              <p className="text-center text-xs text-slate-500">
                {isVi ? (
                  <>
                    Còn{" "}
                    <span
                      className={`font-bold ${
                        rateLimit.remaining === 0
                          ? "text-rose-600"
                          : "text-indigo-600"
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
                          ? "text-rose-600"
                          : "text-indigo-600"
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
                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="border-b border-slate-100 bg-gradient-to-r from-slate-900 via-slate-900 to-indigo-950 px-6 py-4 text-white">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                          {t.careerGap.matchScore}
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="truncate text-lg font-bold text-white sm:text-xl">
                            {activeAnalysis.targetRole}
                          </h2>
                          {activeAnalysis.targetLevel && (
                            <span className="inline-flex shrink-0 items-center rounded-full border border-indigo-400/35 bg-indigo-500/20 px-2.5 py-0.5 text-xs font-bold text-indigo-200">
                              {activeAnalysis.targetLevel}
                            </span>
                          )}
                          {activeAnalysis.roadmapContext && (
                            <span className="inline-flex shrink-0 items-center rounded-full border border-amber-400/35 bg-amber-500/20 px-2.5 py-0.5 text-xs font-semibold text-amber-200">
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
                            className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-indigo-200 hover:text-emerald-300"
                          >
                            <span>{activeAnalysis.job.company.name}</span>
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Link>
                        )}
                      </div>

                      {/* AI Provider Badge & Export Markdown */}
                      <div className="flex flex-wrap items-center gap-2">
                        {activeAnalysis.cached === true && (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-200 backdrop-blur-xs">
                            <DatabaseZap className="h-3.5 w-3.5 text-emerald-300" />
                            <span>{isVi ? "Đã lưu đệm" : "Cached"}</span>
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-bold text-emerald-300 backdrop-blur-xs">
                          <Cpu className="h-3.5 w-3.5 text-indigo-300" />
                          <span>{getProviderLabel(activeAnalysis.provider)}</span>
                        </span>
                        <button
                          type="button"
                          onClick={handleExportMarkdown}
                          className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-white/20"
                        >
                          <Download className="h-3.5 w-3.5 text-emerald-300" />
                          <span>
                            {isVi ? "Xuất báo cáo (.md)" : "Export (.md)"}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="p-6">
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
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            {isVi ? "Độ khớp" : "Match"}
                          </span>
                        </div>
                      </div>

                      {/* Executive Summary & Readiness Pill */}
                      <div className="flex-1 text-center sm:text-left">
                        <span
                          className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold ring-1 ring-inset ${scoreTheme.badgeBg}`}
                        >
                          {isVi ? scoreTheme.labelVi : scoreTheme.labelEn}
                        </span>
                        <p className="mt-3 text-sm leading-relaxed text-slate-700">
                          {activeAnalysis.summary}
                        </p>

                        <div className="mt-4 flex flex-wrap justify-center gap-2 text-xs sm:justify-start">
                          <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-800">
                            {activeAnalysis.matchedSkills.length}{" "}
                            {isVi ? "đáp ứng" : "matched"}
                          </span>
                          <span className="rounded-lg bg-amber-50 px-2.5 py-1 font-semibold text-amber-800">
                            {activeAnalysis.weakSkills.length}{" "}
                            {isVi ? "cần củng cố" : "to deepen"}
                          </span>
                          <span className="rounded-lg bg-rose-50 px-2.5 py-1 font-semibold text-rose-800">
                            {activeAnalysis.missingSkills.length}{" "}
                            {isVi ? "còn thiếu" : "missing"}
                          </span>
                          <span className="rounded-lg bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-800">
                            ~{totalRoadmapHours}h{" "}
                            {isVi ? "lộ trình" : "roadmap"}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                {/* 2. Skill Gap Matrix */}
                <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {/* Matched Skills */}
                  <div className="rounded-2xl border border-emerald-200/80 bg-white p-5 shadow-2xs">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        <span>{t.careerGap.matchedSkills}</span>
                      </h3>
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">
                        {activeAnalysis.matchedSkills.length}
                      </span>
                    </div>
                    <div className="mt-3.5 flex flex-wrap gap-1.5">
                      {activeAnalysis.matchedSkills.length > 0 ? (
                        activeAnalysis.matchedSkills.map((skill) => (
                          <span
                            key={`matched-${skill}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-600/20"
                          >
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            <span>{skill}</span>
                          </span>
                        ))
                      ) : (
                        <p className="text-xs text-slate-500">
                          {isVi
                            ? "Chưa có kỹ năng cốt lõi nào trùng khớp hoàn toàn."
                            : "No core required skills matched yet."}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Weak / Needs Depth Skills */}
                  <div className="rounded-2xl border border-amber-200/80 bg-white p-5 shadow-2xs">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
                        <AlertTriangle className="h-4 w-4 text-amber-500" />
                        <span>
                          {isVi
                            ? "Kỹ năng Cơ bản / Cần Chiều sâu"
                            : "Weak / Needs Depth Skills"}
                        </span>
                      </h3>
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
                        {activeAnalysis.weakSkills.length}
                      </span>
                    </div>
                    <div className="mt-3.5 flex flex-wrap gap-1.5">
                      {activeAnalysis.weakSkills.length > 0 ? (
                        activeAnalysis.weakSkills.map((skill) => (
                          <span
                            key={`weak-${skill}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-500/30"
                          >
                            <AlertTriangle className="h-3 w-3 text-amber-600" />
                            <span>{skill}</span>
                          </span>
                        ))
                      ) : (
                        <p className="text-xs text-slate-500">
                          {isVi
                            ? "Không phát hiện kỹ năng ở mức sơ cấp cần cảnh báo."
                            : "No shallow/introductory qualifiers flagged."}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Missing Skills — Critical Gaps */}
                  <div className="rounded-2xl border border-rose-200/80 bg-white p-5 shadow-2xs">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
                        <XCircle className="h-4 w-4 text-rose-600" />
                        <span>
                          {isVi
                            ? "Kỹ năng Còn thiếu — Ưu tiên Bổ sung"
                            : "Missing Skills — Critical Gaps"}
                        </span>
                      </h3>
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-800">
                        {activeAnalysis.missingSkills.length}
                      </span>
                    </div>
                    <div className="mt-3.5 flex flex-wrap gap-1.5">
                      {activeAnalysis.missingSkills.length > 0 ? (
                        activeAnalysis.missingSkills.map((skill) => (
                          <span
                            key={`missing-${skill}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-800 ring-1 ring-inset ring-rose-600/20"
                          >
                            <span>{skill}</span>
                          </span>
                        ))
                      ) : (
                        <p className="text-xs font-medium text-emerald-700">
                          {isVi
                            ? "Tuyệt vời! Bạn không thiếu kỹ năng bắt buộc nào."
                            : "Awesome! Zero critical skill gaps detected."}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Extracted from CV */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
                        <Sparkles className="h-4 w-4 text-indigo-600" />
                        <span>
                          {isVi ? "Trích xuất từ CV" : "Extracted from CV"}
                        </span>
                      </h3>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                        {activeAnalysis.extractedCvSkills.length}
                      </span>
                    </div>
                    <div className="mt-3.5 flex flex-wrap gap-1.5">
                      {activeAnalysis.extractedCvSkills.length > 0 ? (
                        activeAnalysis.extractedCvSkills.map((skill) => (
                          <span
                            key={`cv-${skill}`}
                            className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-indigo-950 ring-1 ring-inset ring-indigo-500/15"
                          >
                            {skill}
                          </span>
                        ))
                      ) : (
                        <p className="text-xs text-slate-500">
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
                    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="inline-flex items-center gap-2 text-base font-bold text-slate-900">
                          <Quote className="h-4 w-4 text-indigo-600" />
                          <span>
                            {isVi
                              ? "Chi tiết Đánh giá & Bằng chứng CV"
                              : "Skill Evidence & Rubric Breakdown"}
                          </span>
                        </h3>
                        <div className="flex items-center gap-2">
                          {typeof activeAnalysis.totalGapHours === "number" &&
                            activeAnalysis.totalGapHours > 0 && (
                              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                                +{activeAnalysis.totalGapHours}h{" "}
                                {isVi ? "bù đắp" : "gap"}
                              </span>
                            )}
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                            {activeAnalysis.skillAssessments.length}
                          </span>
                        </div>
                      </div>

                      <div className="mt-4 space-y-3">
                        {activeAnalysis.skillAssessments.map((item) => {
                          const levelBadgeClass =
                            item.candidateLevel >= item.requiredLevel
                              ? "bg-emerald-50 text-emerald-800 ring-emerald-600/20"
                              : item.candidateLevel > 0
                                ? "bg-amber-50 text-amber-800 ring-amber-500/30"
                                : "bg-rose-50 text-rose-800 ring-rose-600/20";

                          return (
                            <div
                              key={`assessment-${item.skill}`}
                              className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-bold text-slate-900">
                                    {item.skill}
                                  </span>
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                      item.category === "nice_to_have"
                                        ? "bg-indigo-50 text-indigo-700"
                                        : "bg-slate-200/70 text-slate-700"
                                    }`}
                                  >
                                    {item.category === "nice_to_have"
                                      ? "Nice-to-have"
                                      : "Must-have"}
                                  </span>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`inline-flex items-center rounded-lg px-2 py-0.5 text-xs font-bold ring-1 ring-inset ${levelBadgeClass}`}
                                  >
                                    {item.candidateLevel}/{item.requiredLevel}
                                  </span>
                                  {item.estimatedGapHours > 0 && (
                                    <span className="inline-flex items-center rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 ring-1 ring-inset ring-slate-200">
                                      +{item.estimatedGapHours}h
                                    </span>
                                  )}
                                </div>
                              </div>

                              <p className="mt-2 text-xs italic leading-relaxed text-slate-600">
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
                <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">
                        {t.careerGap.roadmapTitle}
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {isVi
                          ? `${activeAnalysis.roadmap.length} giai đoạn thực chiến • Tổng thời lượng ước tính ${totalRoadmapHours} giờ`
                          : `${activeAnalysis.roadmap.length} structured phases • ~${totalRoadmapHours}h estimated study time`}
                      </p>
                    </div>

                    {roadmapProgress.total > 0 && (
                      <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-1.5">
                        <span className="text-xs font-bold text-emerald-800">
                          {roadmapProgress.completed}/{roadmapProgress.total}{" "}
                          {isVi ? "hoàn thành" : "done"} ({roadmapProgress.percent}
                          %)
                        </span>
                        <div className="h-2 w-16 overflow-hidden rounded-full bg-emerald-200/80">
                          <div
                            className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                            style={{ width: `${roadmapProgress.percent}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <ol className="relative mt-6 ml-3 space-y-6 border-l-2 border-indigo-100">
                    {activeAnalysis.roadmap.map((milestone, idx) => (
                      <li key={`${milestone.phase}-${idx}`} className="pl-6">
                        <span className="absolute -left-[13px] flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white ring-4 ring-white">
                          {idx + 1}
                        </span>

                        <div className="rounded-2xl border border-slate-200/90 bg-slate-50/60 p-5 transition-colors hover:border-indigo-200 hover:bg-white">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="rounded-md bg-indigo-600/10 px-2.5 py-1 text-xs font-bold text-indigo-700">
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
                              <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-700 ring-1 ring-inset ring-slate-200">
                                <Clock className="h-3 w-3 text-indigo-500" />
                                {milestone.estimatedHours}h
                              </span>
                            </div>
                          </div>

                          <h3 className="mt-3 text-base font-bold text-slate-900">
                            {milestone.title}
                          </h3>

                          {/* Skills Covered Pills */}
                          {milestone.skillsCovered.length > 0 && (
                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                              {milestone.skillsCovered.map((skill) => (
                                <span
                                  key={`${idx}-skill-${skill}`}
                                  className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-inset ring-slate-200"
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
                                    onClick={() => toggleActionItem(actionKey)}
                                    className="flex w-full items-start gap-2.5 text-left text-xs leading-relaxed text-slate-700 transition-colors hover:text-slate-950 sm:text-sm"
                                  >
                                    <span
                                      className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition-colors ${
                                        checked
                                          ? "border-emerald-600 bg-emerald-600 text-white"
                                          : "border-slate-300 bg-white"
                                      }`}
                                    >
                                      {checked && <Check className="h-3 w-3" />}
                                    </span>
                                    <span
                                      className={
                                        checked
                                          ? "text-slate-400 line-through"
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
                            <div className="mt-4 border-t border-slate-200/80 pt-3.5">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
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
                                      className="group flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs transition-all hover:border-indigo-300 hover:shadow-2xs"
                                    >
                                      <div className="flex min-w-0 items-center gap-2.5">
                                        <BookOpen className="h-4 w-4 shrink-0 text-indigo-600" />
                                        <span className="truncate font-semibold text-slate-800 group-hover:text-indigo-600">
                                          {res.title}
                                        </span>
                                      </div>
                                      <div className="flex shrink-0 items-center gap-2">
                                        <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-indigo-700">
                                          {res.type}
                                        </span>
                                        <ExternalLink className="h-3.5 w-3.5 text-slate-400 group-hover:text-indigo-600" />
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
              </>
            ) : (
              /* Initial Workspace Guide State before first analysis */
              <section className="rounded-2xl border border-dashed border-indigo-200 bg-gradient-to-br from-white via-white to-indigo-50/40 p-8 text-center shadow-2xs sm:p-10">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-md">
                  <Sparkles className="h-7 w-7 text-emerald-300" />
                </div>
                <h2 className="mt-4 text-xl font-bold text-slate-900">
                  {isVi
                    ? "Sẵn sàng Phân tích Khoảng cách Kỹ năng của Bạn"
                    : "Ready to Benchmark Your Engineering Profile"}
                </h2>
                <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-600">
                  {isVi
                    ? "Chọn một vị trí IT bên trái, tải lên CV (hoặc dùng CV Mẫu 1 chạm) rồi nhấn Phân tích để nhận điểm độ khớp (%), ma trận lỗ hổng kỹ năng và lộ trình học tập chi tiết."
                    : "Select a target IT job on the left, upload your CV (or click Load Sample Developer CV), and run the analyzer to unlock your 0–100% Match Score, Skill Gap Matrix, and step-by-step Learning Roadmap."}
                </p>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={handleLoadSampleCv}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-indigo-500 sm:text-sm"
                  >
                    <Wand2 className="h-4 w-4 text-emerald-300" />
                    <span>
                      {isVi
                        ? "Điền nhanh CV Mẫu Developer"
                        : "1-Click Load Sample Developer CV"}
                    </span>
                  </button>
                </div>

                <div className="mt-8 grid grid-cols-1 gap-3 text-left sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                    <p className="text-xs font-bold text-indigo-600">01</p>
                    <p className="mt-1 text-xs font-bold text-slate-900">
                      {isVi ? "Chấm điểm Độ khớp CV" : "0–100% Match Ring"}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                      {isVi
                        ? "Đo lường chính xác mức độ đáp ứng yêu cầu công việc thực tế."
                        : "Color-coded readiness score benchmarked against real JD stacks."}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                    <p className="text-xs font-bold text-emerald-600">02</p>
                    <p className="mt-1 text-xs font-bold text-slate-900">
                      {isVi ? "Ma trận Kỹ năng 4 chiều" : "4-Way Skill Matrix"}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                      {isVi
                        ? "Tách biệt rõ kỹ năng vững, kỹ năng còn mỏng và lỗ hổng cốt lõi."
                        : "Separates strong matches, shallow skills, and critical missing gaps."}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                    <p className="text-xs font-bold text-amber-600">03</p>
                    <p className="mt-1 text-xs font-bold text-slate-900">
                      {isVi ? "Lộ trình Học theo Tuần" : "Actionable Roadmap"}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                      {isVi
                        ? "Danh sách đầu việc cụ thể kèm tài liệu chuẩn chính thức."
                        : "Prioritized milestones with estimated hours and official docs."}
                    </p>
                  </div>
                </div>
              </section>
            )}

            {/* 4. Recent Saved Analyses History */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <History className="h-4.5 w-4.5 text-indigo-600" />
                  <h2 className="text-base font-bold text-slate-900">
                    {t.careerGap.historyTitle}
                  </h2>
                </div>
                <span className="text-xs font-medium text-slate-500">
                  {historyLoading
                    ? isVi
                      ? "Đang tải..."
                      : "Refreshing..."
                    : `${history.length} ${isVi ? "bản lưu" : "saved"}`}
                </span>
              </div>

              {history.length === 0 ? (
                <p className="mt-4 rounded-xl border border-slate-100 bg-slate-50 p-4 text-xs text-slate-500">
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
                            ? "border-indigo-500 bg-indigo-50/50 ring-1 ring-indigo-500/30"
                            : "border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50/70"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectHistoryItem(item)}
                          className="flex min-w-0 flex-1 items-center justify-between gap-4 rounded-lg p-1.5 text-left"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate text-sm font-bold text-slate-900">
                                {item.targetRole}
                              </p>
                              {item.job?.company?.name && (
                                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                                  {item.job.company.name}
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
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
                              <span className="font-medium text-indigo-600">
                                {getProviderLabel(item.provider)}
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
                          onClick={() => handleDeleteHistoryItem(item.id)}
                          disabled={isDeleting}
                          aria-label={
                            isVi
                              ? `Xóa phân tích ${item.targetRole}`
                              : `Delete analysis ${item.targetRole}`
                          }
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                        >
                          {isDeleting ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
