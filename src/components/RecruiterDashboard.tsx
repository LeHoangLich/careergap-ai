"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  MessageSquareText,
  Plus,
  RefreshCw,
  Sparkles,
  Upload,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import { CityCombobox } from "@/components/CityCombobox";
import { useLanguage } from "@/components/LanguageProvider";
import type { JdFormFieldKey, StrictParsedJobForm } from "@/lib/jd-parser";
import { formatDisplayDate, formatSalaryRange } from "@/lib/job-filters";

export interface RecruiterJobItem {
  id: string;
  slug: string;
  title: string;
  companyId: string;
  city: string;
  workMode: "At Office" | "Hybrid" | "Remote";
  salaryMin: number;
  salaryMax: number;
  currency: string;
  level: "Intern" | "Fresher" | "Junior" | "Mid-Senior" | "Senior" | "Lead";
  skills: string[];
  summary: string;
  description: string;
  requirements: string[];
  benefits: string[];
  isActive: boolean;
  createdAt: string;
  applicationsCount: number;
}

interface RecruiterApplicationItem {
  id: string;
  jobId: string;
  candidateName: string;
  candidateEmail: string;
  cvText: string;
  coverNote: string;
  source: string;
  status: "pending" | "reviewing" | "shortlisted" | "rejected";
  effectiveMatchScore: number | null;
  updatedAt: string;
  screening?: {
    matchScore: number;
    matchedSkills: string[];
    weakSkills: string[];
    missingSkills: string[];
    summary: string;
    recommendation: "strong_fit" | "potential" | "weak_fit";
    provider: string;
    locale?: "en" | "vi";
  } | null;
  interviewQuestionsLocale?: "en" | "vi" | null;
  interviewQuestions?: Array<{
    skill: string;
    difficulty: "Core" | "Deep-Dive" | "Scenario";
    question: string;
    whatToLookFor: string;
  }>;
  analysis: {
    id: string;
    matchScore: number;
    matchedSkills: string[];
    missingSkills: string[];
    weakSkills: string[];
    summary: string;
  } | null;
}

const SAMPLE_BATCH_CVS = [
  {
    candidateName: "Tran Minh Quan",
    candidateEmail: "quan.tran@sample.vn",
    cvText: `TRAN MINH QUAN
Ho Chi Minh City | quan.tran@sample.vn

WORK EXPERIENCE
Senior Full-Stack Engineer | VietPay Solutions (03/2021 - Present)
- Built merchant billing portals in TypeScript, React, and Next.js serving 40+ enterprise accounts.
- Maintained Node.js APIs backed by PostgreSQL, optimized slow reporting queries, and packaged deployments with Docker and GitHub Actions CI/CD.
- Reviewed pull requests daily and mentored 2 Junior developers.

SKILLS
TypeScript, React, Next.js, Node.js, PostgreSQL, SQL, Docker, CI/CD, Git.`,
  },
  {
    candidateName: "Le Thi Mai",
    candidateEmail: "mai.le@sample.vn",
    cvText: `LE THI MAI
Da Nang | mai.le@sample.vn

WORK EXPERIENCE
Frontend Developer | Han River Software (06/2023 - 12/2024)
- Turned Figma screens into React and Tailwind CSS dashboards for Japanese retail clients.
- Handled multi-step form validation, table pagination, and REST API integration.
- Fixed mobile Safari layout bugs and practiced Git flow with a 5-person squad.

SKILLS
React, JavaScript, TypeScript, Tailwind CSS, HTML, CSS, REST API, Git.`,
  },
  {
    candidateName: "Pham Van Duc",
    candidateEmail: "duc.pham@sample.vn",
    cvText: `PHAM VAN DUC
Ha Noi | duc.pham@sample.vn

WORK EXPERIENCE
QA / Manual Tester | An Binh Software (02/2022 - 12/2024)
- Wrote functional test plans and regression checklists in Jira for e-commerce web releases.
- Tested REST APIs with Postman and ran basic SQL queries to verify nightly order sync jobs.

SKILLS
Tester, SQL, REST API, Postman, Jira.`,
  },
];

type ActiveTab = "jobs" | "applications";

type JobFormState = {
  title: string;
  city: RecruiterJobItem["city"] | "";
  workMode: RecruiterJobItem["workMode"] | "";
  salaryMin: string;
  salaryMax: string;
  level: RecruiterJobItem["level"] | "";
  skillsText: string;
  summary: string;
  description: string;
  requirementsText: string;
  benefitsText: string;
};

const EMPTY_FORM: JobFormState = {
  title: "",
  city: "Ho Chi Minh",
  workMode: "Hybrid",
  salaryMin: "1500",
  salaryMax: "2800",
  level: "Mid-Senior",
  skillsText: "",
  summary: "",
  description: "",
  requirementsText: "",
  benefitsText: "",
};

const STATUS_BADGE_MAP: Record<string, string> = {
  pending: "bg-slate-100 text-slate-700 ring-slate-300",
  reviewing: "bg-amber-50 text-amber-800 ring-amber-300",
  shortlisted: "bg-emerald-50 text-emerald-700 ring-emerald-300",
  rejected: "bg-rose-50 text-rose-700 ring-rose-300",
};

function getScorePillClass(score: number): string {
  if (score >= 75) {
    return "bg-emerald-50 text-emerald-700 ring-emerald-200";
  }
  if (score >= 50) {
    return "bg-amber-50 text-amber-700 ring-amber-200";
  }
  return "bg-rose-50 text-rose-700 ring-rose-200";
}

function getScoreTextClass(score: number): string {
  if (score >= 75) return "text-emerald-700";
  if (score >= 50) return "text-amber-700";
  return "text-rose-700";
}

interface JoinRequestItem {
  id: string;
  status: string;
  createdAt: string;
  requester: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
  };
}

export interface RecruiterDashboardProps {
  verificationStatus?: string;
  rejectionReason?: string | null;
  isOwner?: boolean;
}

export function RecruiterDashboard({
  verificationStatus = "verified",
  rejectionReason = null,
  isOwner = false,
}: RecruiterDashboardProps) {
  const { locale, t } = useLanguage();
  const isVi = locale === "vi";
  const isVerified = verificationStatus === "verified";

  const [tab, setTab] = useState<ActiveTab>("jobs");
  const [jobs, setJobs] = useState<RecruiterJobItem[]>([]);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [joinRequests, setJoinRequests] = useState<JoinRequestItem[]>([]);
  const [reviewingJoinId, setReviewingJoinId] = useState<string | null>(null);

  // Job Create / Edit form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingJobId, setEditingJobId] = useState<string | null>(null);
  const [form, setForm] = useState<JobFormState>(EMPTY_FORM);
  const [rawJdText, setRawJdText] = useState("");
  const [parsingJd, setParsingJd] = useState(false);
  const [uploadingJdFile, setUploadingJdFile] = useState(false);
  const jdFileInputRef = useRef<HTMLInputElement | null>(null);
  const [jdImportMeta, setJdImportMeta] = useState<{
    fileName: string;
    mode: StrictParsedJobForm["mode"];
    extractedFields: JdFormFieldKey[];
    missingFields: JdFormFieldKey[];
    notice?: string | null;
  } | null>(null);
  const [savingJob, setSavingJob] = useState(false);
  const [togglingJobId, setTogglingJobId] = useState<string | null>(null);

  // Applications tab state
  const [selectedJobId, setSelectedJobId] = useState<string>("");
  const [applications, setApplications] = useState<RecruiterApplicationItem[]>([]);
  const [appsLoading, setAppsLoading] = useState(false);
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [updatingAppId, setUpdatingAppId] = useState<string | null>(null);
  const [screeningBusy, setScreeningBusy] = useState(false);
  const [questionsBusyId, setQuestionsBusyId] = useState<string | null>(null);
  const [batchMessage, setBatchMessage] = useState<string | null>(null);
  const isViRef = useRef(isVi);
  const applicationsCacheRef = useRef<Record<string, RecruiterApplicationItem[]>>(
    {},
  );
  isViRef.current = isVi;

  const loadJobs = useCallback(async () => {
    setJobsLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/recruiter/jobs", { cache: "no-store" });
      const data = (await res.json()) as { jobs?: RecruiterJobItem[]; error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to load jobs.");
        return;
      }
      const list = data.jobs ?? [];
      setJobs(list);
      setSelectedJobId((prev) => prev || list[0]?.id || "");
    } catch {
      setError(
        isViRef.current ? "Không thể tải danh sách tin." : "Failed to load jobs.",
      );
    } finally {
      setJobsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  useEffect(() => {
    if (!isOwner) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/recruiter/join-requests", {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as { joinRequests?: JoinRequestItem[] };
        if (active && data.joinRequests) {
          setJoinRequests(
            data.joinRequests.filter((req) => req.status === "pending"),
          );
        }
      } catch {
        // Non-blocking for dashboard load
      }
    })();
    return () => {
      active = false;
    };
  }, [isOwner]);

  const handleJoinDecision = async (
    requestId: string,
    decision: "approve" | "reject",
  ) => {
    setReviewingJoinId(requestId);
    setError(null);
    try {
      const res = await fetch(`/api/recruiter/join-requests/${requestId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        setError(data.error ?? "Failed to process join request.");
        return;
      }
      setJoinRequests((prev) => prev.filter((item) => item.id !== requestId));
    } catch {
      setError(
        isVi ? "Không thể xử lý yêu cầu tham gia." : "Failed to process join request.",
      );
    } finally {
      setReviewingJoinId(null);
    }
  };

  const loadApplications = useCallback(
    async (jobId: string, options?: { force?: boolean }) => {
      if (!jobId) {
        setApplications([]);
        return;
      }

      const cached = applicationsCacheRef.current[jobId];
      if (!options?.force && cached) {
        setApplications(cached);
        setSelectedAppId((prev) =>
          prev && cached.some((a) => a.id === prev) ? prev : cached[0]?.id ?? null,
        );
        return;
      }

      setAppsLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/recruiter/jobs/${jobId}/applications`, {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          applications?: RecruiterApplicationItem[];
          error?: string;
        };
        if (!res.ok) {
          setError(data.error ?? "Failed to load applications.");
          return;
        }
        const list = data.applications ?? [];
        applicationsCacheRef.current[jobId] = list;
        setApplications(list);
        setSelectedAppId(list[0]?.id ?? null);
      } catch {
        setError(isViRef.current ? "Không thể tải hồ sơ." : "Failed to load applications.");
      } finally {
        setAppsLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (tab === "applications" && selectedJobId) {
      void loadApplications(selectedJobId);
    }
  }, [tab, selectedJobId, loadApplications]);

  const openCreateForm = () => {
    setEditingJobId(null);
    setForm(EMPTY_FORM);
    setRawJdText("");
    setJdImportMeta(null);
    setFormOpen(true);
  };

  const openEditForm = (job: RecruiterJobItem) => {
    setEditingJobId(job.id);
    setJdImportMeta(null);
    setForm({
      title: job.title,
      city: job.city,
      workMode: job.workMode,
      salaryMin: String(job.salaryMin),
      salaryMax: String(job.salaryMax),
      level: job.level,
      skillsText: job.skills.join(", "),
      summary: job.summary,
      description: job.description,
      requirementsText: job.requirements.join("\n"),
      benefitsText: job.benefits.join("\n"),
    });
    setFormOpen(true);
  };

  const handleParseJd = async () => {
    if (!rawJdText.trim() || parsingJd) return;
    setParsingJd(true);
    setError(null);
    try {
      const res = await fetch("/api/career-gap/parse-jd", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jdText: rawJdText.trim(), locale }),
      });
      const data = (await res.json()) as {
        parsed?: {
          roleTitle: string;
          detectedLevel: string;
          mustHaveSkills: string[];
          niceToHaveSkills: string[];
          summary: string;
        };
        error?: string;
      };
      if (!res.ok || !data.parsed) {
        setError(data.error ?? "Could not parse JD.");
        return;
      }
      const mergedSkills = Array.from(
        new Set([...data.parsed.mustHaveSkills, ...data.parsed.niceToHaveSkills]),
      );
      const mappedLevel: RecruiterJobItem["level"] =
        data.parsed.detectedLevel === "Intern"
          ? "Intern"
          : data.parsed.detectedLevel === "Fresher"
            ? "Fresher"
            : data.parsed.detectedLevel === "Junior"
              ? "Junior"
              : data.parsed.detectedLevel === "Senior"
                ? "Senior"
                : data.parsed.detectedLevel === "Lead"
                  ? "Lead"
                  : "Mid-Senior";
      setJdImportMeta(null);
      setForm((prev) => ({
        ...prev,
        title: data.parsed!.roleTitle || prev.title,
        level: mappedLevel,
        skillsText: mergedSkills.join(", ") || prev.skillsText,
        summary: data.parsed!.summary || prev.summary,
        description: prev.description || rawJdText.trim(),
      }));
    } catch {
      setError(isVi ? "Lỗi phân tích JD." : "Failed to parse JD.");
    } finally {
      setParsingJd(false);
    }
  };

  const handleUploadJdFile = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file || uploadingJdFile) return;

    setUploadingJdFile(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("locale", locale);

      const res = await fetch("/api/recruiter/parse-jd-file", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as {
        parsed?: StrictParsedJobForm;
        fileName?: string;
        extractionNotice?: string | null;
        error?: string;
      };
      if (!res.ok || !data.parsed) {
        setError(
          data.error ??
            (isVi
              ? "Không thể đọc tệp JD này."
              : "Could not read this JD file."),
        );
        return;
      }

      const p = data.parsed;
      // Strict no-hallucination: clear default placeholders and fill ONLY what exists in the file
      setForm({
        title: p.title ?? "",
        city: p.city ?? "",
        workMode: p.workMode ?? "",
        level: p.level ?? "",
        salaryMin: p.salaryMin !== null ? String(p.salaryMin) : "",
        salaryMax: p.salaryMax !== null ? String(p.salaryMax) : "",
        skillsText: p.skills.join(", "),
        summary: p.summary ?? "",
        description: p.description ?? "",
        requirementsText: p.requirements.join("\n"),
        benefitsText: p.benefits.join("\n"),
      });
      setJdImportMeta({
        fileName: data.fileName ?? file.name,
        mode: p.mode,
        extractedFields: p.extractedFields,
        missingFields: p.missingFields,
        notice: data.extractionNotice ?? null,
      });
    } catch {
      setError(
        isVi
          ? "Lỗi kết nối khi tải lên tệp JD."
          : "Network error while uploading JD file.",
      );
    } finally {
      setUploadingJdFile(false);
      if (jdFileInputRef.current) {
        jdFileInputRef.current.value = "";
      }
    }
  };

  const renderFieldStatusBadge = (field: JdFormFieldKey) => {
    if (!jdImportMeta) return null;
    if (jdImportMeta.extractedFields.includes(field)) {
      return (
        <span className="ml-1.5 inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
          {isVi ? "✓ Từ file" : "✓ From file"}
        </span>
      );
    }
    if (jdImportMeta.missingFields.includes(field)) {
      return (
        <span className="ml-1.5 inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
          {isVi ? "! Không có trong file" : "! Missing in file"}
        </span>
      );
    }
    return null;
  };

  const handleSaveJob = async (event: React.FormEvent) => {
    event.preventDefault();
    if (savingJob) return;
    if (
      !form.city ||
      !form.level ||
      !form.workMode ||
      form.salaryMin.trim() === "" ||
      form.salaryMax.trim() === ""
    ) {
      setError(
        isVi
          ? "Vui lòng điền đầy đủ Thành phố, Cấp bậc, Hình thức làm việc và Mức lương (USD) trước khi lưu."
          : "Please complete City, Level, Work Mode, and Salary Min/Max (USD) before saving.",
      );
      return;
    }
    setSavingJob(true);
    setError(null);

    const payload = {
      title: form.title.trim(),
      city: form.city,
      workMode: form.workMode,
      salaryMin: Number.parseInt(form.salaryMin, 10) || 0,
      salaryMax: Number.parseInt(form.salaryMax, 10) || 0,
      level: form.level,
      skills: form.skillsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      summary: form.summary.trim(),
      description: form.description.trim(),
      requirements: form.requirementsText
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean),
      benefits: form.benefitsText
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean),
    };

    try {
      const url = editingJobId
        ? `/api/recruiter/jobs/${editingJobId}`
        : "/api/recruiter/jobs";
      const res = await fetch(url, {
        method: editingJobId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Could not save job.");
        return;
      }
      setFormOpen(false);
      await loadJobs();
    } catch {
      setError(isVi ? "Không thể lưu tin." : "Failed to save job.");
    } finally {
      setSavingJob(false);
    }
  };

  const handleToggleJobActive = async (job: RecruiterJobItem) => {
    if (togglingJobId) return;
    setTogglingJobId(job.id);
    setError(null);
    try {
      const res = await fetch(`/api/recruiter/jobs/${job.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !job.isActive }),
      });
      if (res.ok) {
        setJobs((prev) =>
          prev.map((item) =>
            item.id === job.id ? { ...item, isActive: !item.isActive } : item,
          ),
        );
      } else {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(
          data.error ??
            (isVi
              ? "Không thể cập nhật trạng thái tin tuyển dụng."
              : "Could not update job status."),
        );
      }
    } catch {
      setError(
        isVi
          ? "Lỗi kết nối khi cập nhật trạng thái tin tuyển dụng."
          : "Network error while updating job status.",
      );
    } finally {
      setTogglingJobId(null);
    }
  };

  const handleStatusChange = async (
    appId: string,
    status: RecruiterApplicationItem["status"],
  ) => {
    setUpdatingAppId(appId);
    setError(null);
    try {
      const res = await fetch(`/api/recruiter/applications/${appId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        setApplications((prev) => {
          const next = prev.map((a) => (a.id === appId ? { ...a, status } : a));
          if (selectedJobId) {
            applicationsCacheRef.current[selectedJobId] = next;
          }
          return next;
        });
      } else {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(
          data.error ??
            (isVi
              ? "Không thể cập nhật trạng thái ứng viên."
              : "Could not update candidate status."),
        );
      }
    } catch {
      setError(
        isVi
          ? "Lỗi kết nối khi cập nhật trạng thái ứng viên."
          : "Network error while updating candidate status.",
      );
    } finally {
      setUpdatingAppId(null);
    }
  };

  const runBatchScreen = async (
    uploads?: Array<{ candidateName: string; candidateEmail?: string; cvText: string }>,
    applicationIds?: string[],
  ) => {
    if (!selectedJobId || screeningBusy) return;
    setScreeningBusy(true);
    setError(null);
    setBatchMessage(null);
    try {
      const res = await fetch(`/api/recruiter/jobs/${selectedJobId}/screen`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(uploads && uploads.length > 0 ? { uploads } : {}),
          ...(applicationIds && applicationIds.length > 0 ? { applicationIds } : {}),
          locale,
        }),
      });
      const data = (await res.json()) as {
        screened?: Array<{ id: string }>;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "AI screening failed.");
        return;
      }
      const count = data.screened?.length ?? 0;
      setBatchMessage(
        isVi
          ? `Đã sàng lọc AI xong ${count} hồ sơ và xếp hạng lại.`
          : `Screened ${count} candidate(s) and updated ranking.`,
      );
      await loadApplications(selectedJobId, { force: true });
      await loadJobs();
    } catch {
      setError(isVi ? "Lỗi khi chạy AI sàng lọc." : "Failed to run AI screening.");
    } finally {
      setScreeningBusy(false);
    }
  };

  const handleBatchFilesUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const files = Array.from(event.target.files ?? []).slice(0, 5);
    event.target.value = "";
    if (files.length === 0) return;

    setScreeningBusy(true);
    setError(null);
    try {
      const uploads: Array<{ candidateName: string; cvText: string }> = [];
      let lastParseError: string | null = null;
      for (const file of files) {
        if (file.size > 5 * 1024 * 1024) {
          lastParseError = isVi
            ? `Tệp ${file.name} vượt quá giới hạn 5 MB.`
            : `${file.name} exceeds the 5 MB limit.`;
          continue;
        }

        let cvText = "";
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
          const fd = new FormData();
          fd.append("file", file);
          const parseRes = await fetch("/api/cv/parse-file", {
            method: "POST",
            body: fd,
          });
          const parseData = (await parseRes.json().catch(() => null)) as {
            text?: string;
            error?: string;
          } | null;
          if (!parseRes.ok && parseData?.error) {
            lastParseError = parseData.error;
          }
          cvText = parseData?.text ?? "";
        } else {
          cvText = (await file.text()).slice(0, 20_000);
        }
        if (cvText.trim().length >= 30) {
          uploads.push({
            candidateName: file.name.replace(/\.[^.]+$/, ""),
            cvText: cvText.trim(),
          });
        }
      }

      if (uploads.length === 0) {
        setError(
          lastParseError ??
            (isVi
              ? "Không trích xuất được nội dung CV hợp lệ (tối thiểu 30 ký tự)."
              : "No valid CV text (>= 30 chars) extracted from selected files."),
        );
        setScreeningBusy(false);
        return;
      }
      setScreeningBusy(false);
      await runBatchScreen(uploads);
    } catch {
      setError(isVi ? "Lỗi đọc file CV." : "Failed to read uploaded CV files.");
      setScreeningBusy(false);
    }
  };

  const handleGenerateQuestions = async (appId: string, force = false) => {
    if (questionsBusyId) return;
    setQuestionsBusyId(appId);
    setError(null);
    try {
      const res = await fetch(
        `/api/recruiter/applications/${appId}/interview-questions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ force, locale }),
        },
      );
      const data = (await res.json()) as {
        questions?: RecruiterApplicationItem["interviewQuestions"];
        locale?: "en" | "vi" | null;
        error?: string;
      };
      if (!res.ok || !data.questions) {
        setError(data.error ?? "Failed to generate interview questions.");
        return;
      }
      setApplications((prev) => {
        const next = prev.map((a) =>
          a.id === appId
            ? {
                ...a,
                interviewQuestions: data.questions,
                interviewQuestionsLocale: data.locale ?? locale,
              }
            : a,
        );
        if (selectedJobId) {
          applicationsCacheRef.current[selectedJobId] = next;
        }
        return next;
      });
    } catch {
      setError(
        isVi
          ? "Không thể tạo câu hỏi phỏng vấn."
          : "Failed to generate interview questions.",
      );
    } finally {
      setQuestionsBusyId(null);
    }
  };

  const selectedApp = applications.find((a) => a.id === selectedAppId) ?? null;
  const unscoredCount = applications.filter((app) => !app.screening).length;

  return (
    <div className="space-y-6">
      {!isVerified && (
        <div
          role="status"
          className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center ${
            verificationStatus === "rejected"
              ? "border-rose-300 bg-rose-50 text-rose-900"
              : verificationStatus === "pending_review"
                ? "border-amber-300 bg-amber-50 text-amber-900"
                : "border-brand-200 bg-brand-50 text-brand-950"
          }`}
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="text-sm">
              <p className="font-bold">
                {verificationStatus === "rejected"
                  ? isVi
                    ? "Hồ sơ xác minh công ty bị từ chối"
                    : "Company verification was rejected"
                  : verificationStatus === "pending_review"
                    ? isVi
                      ? "Hồ sơ công ty đang chờ duyệt"
                      : "Company verification is pending review"
                    : isVi
                      ? "Công ty chưa được xác minh"
                      : "Company verification required"}
              </p>
              <p className="mt-0.5 text-xs opacity-90">
                {isVi
                  ? "Tin tuyển dụng mới sẽ được lưu ở trạng thái nháp (chưa hiển thị công khai) cho đến khi công ty được xác minh."
                  : "New job postings are saved as drafts (not publicly visible) until your company is verified."}
              </p>
              {verificationStatus === "rejected" && rejectionReason && (
                <p className="mt-1 text-xs font-semibold">
                  {isVi ? "Lý do:" : "Reason:"} {rejectionReason}
                </p>
              )}
            </div>
          </div>
          <Link
            href="/recruiter/onboarding"
            className="inline-flex shrink-0 items-center justify-center rounded-xl bg-brand-700 px-4 py-2 text-xs font-bold text-white hover:bg-brand-800"
          >
            {verificationStatus === "rejected"
              ? isVi
                ? "Gửi lại hồ sơ"
                : "Resubmit Documents"
              : isVi
                ? "Tải lên hồ sơ xác minh"
                : "Upload Verification Docs"}
          </Link>
        </div>
      )}

      {isOwner && joinRequests.length > 0 && (
        <div className="rounded-2xl border border-brand-200 bg-card p-4 shadow-2xs">
          <div className="flex items-center gap-2 text-sm font-bold text-ink">
            <UserPlus className="h-4 w-4 text-brand-700" />
            <span>
              {isVi
                ? `Yêu cầu tham gia công ty (${joinRequests.length})`
                : `Pending Team Join Requests (${joinRequests.length})`}
            </span>
          </div>
          <div className="mt-3 space-y-2">
            {joinRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-col justify-between gap-2 rounded-xl border border-line bg-surface p-3 sm:flex-row sm:items-center"
              >
                <div className="text-xs">
                  <p className="font-bold text-ink">{req.requester.name}</p>
                  <p className="text-muted">
                    {req.requester.email}
                    {req.requester.phone ? ` · ${req.requester.phone}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={reviewingJoinId === req.id}
                    onClick={() => handleJoinDecision(req.id, "approve")}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {isVi ? "Duyệt" : "Approve"}
                  </button>
                  <button
                    type="button"
                    disabled={reviewingJoinId === req.id}
                    onClick={() => handleJoinDecision(req.id, "reject")}
                    className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                  >
                    {isVi ? "Từ chối" : "Reject"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div role="tablist" className="inline-flex rounded-xl bg-chip p-1">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "jobs"}
            onClick={() => setTab("jobs")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition-all ${
              tab === "jobs"
                ? "bg-card text-brand-700 shadow-xs"
                : "text-body hover:text-ink"
            }`}
          >
            <Briefcase className="h-4 w-4" />
            <span>{isVi ? "Tin tuyển dụng" : "Job Postings"}</span>
            <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs text-brand-700">
              {jobs.length}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "applications"}
            onClick={() => setTab("applications")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition-all ${
              tab === "applications"
                ? "bg-card text-brand-700 shadow-xs"
                : "text-body hover:text-ink"
            }`}
          >
            <Users className="h-4 w-4" />
            <span>{isVi ? "Hồ sơ ứng tuyển" : "Candidate Applications"}</span>
          </button>
        </div>

        {tab === "jobs" && (
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-brand-800"
          >
            <Plus className="h-4 w-4" />
            <span>{isVi ? "Đăng tin mới" : "Post New Job"}</span>
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-danger/25 bg-danger-soft px-4 py-3 text-sm font-medium text-danger-ink"
        >
          {error}
        </div>
      )}

      {/* TAB 1: JOBS */}
      {tab === "jobs" && (
        <div className="space-y-6">
          {formOpen && (
            <form
              onSubmit={handleSaveJob}
              className="space-y-4 rounded-2xl border border-brand-200 bg-card p-6 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-ink">
                  {editingJobId
                    ? isVi
                      ? "Chỉnh sửa tin tuyển dụng"
                      : "Edit Job Posting"
                    : isVi
                      ? "Tạo tin tuyển dụng mới"
                      : "Create Job Posting"}
                </h2>
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="text-xs font-semibold text-muted hover:text-ink"
                >
                  {isVi ? "Hủy" : "Cancel"}
                </button>
              </div>

              {/* Standardized .docx JD Template Download + PDF/DOCX Upload */}
              <div className="rounded-xl border border-brand-200 bg-brand-50/60 p-4">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <p className="inline-flex items-center gap-1.5 text-xs font-bold text-ink">
                      <FileSpreadsheet className="h-4 w-4 text-brand-700" />
                      <span>
                        {isVi
                          ? "Nhập tin nhanh bằng File JD (.docx / .pdf) — Không tự bịa thông tin"
                          : "Import from JD File (.docx / .pdf) — Zero Hallucination"}
                      </span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-body">
                      {isVi
                        ? "Tải mẫu .docx chuẩn để điền chính xác 100%, hoặc tải lên bất kỳ file JD .pdf/.docx có sẵn để AI đọc theo ngữ cảnh. Trường không có trong file sẽ để trống để bạn tự bổ sung."
                        : "Download our standard .docx template for 100% deterministic import, or upload any existing .pdf/.docx JD for strict context extraction. Missing fields stay blank for you to edit."}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <a
                      href="/api/recruiter/jd-template"
                      download="CareerGap_JD_Template.docx"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-card px-3 py-2 text-xs font-bold text-brand-700 shadow-2xs transition-colors hover:bg-brand-100/70"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>
                        {isVi ? "Tải mẫu JD chuẩn (.docx)" : "Download .docx Template"}
                      </span>
                    </a>
                    <input
                      ref={jdFileInputRef}
                      type="file"
                      accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      onChange={handleUploadJdFile}
                      className="hidden"
                      aria-label={
                        isVi ? "Tải lên tệp JD" : "Upload JD file"
                      }
                    />
                    <button
                      type="button"
                      disabled={uploadingJdFile}
                      onClick={() => jdFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3.5 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-brand-800 disabled:opacity-60"
                    >
                      {uploadingJdFile ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {uploadingJdFile
                          ? isVi
                            ? "Đang đọc file JD..."
                            : "Reading JD file..."
                          : isVi
                            ? "Tải lên file JD (.pdf / .docx)"
                            : "Upload JD (.pdf / .docx)"}
                      </span>
                    </button>
                  </div>
                </div>

                {jdImportMeta && (
                  <div
                    className={`mt-3 rounded-lg px-3 py-2 text-xs font-medium ring-1 ring-inset ${
                      jdImportMeta.mode === "template"
                        ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
                        : "bg-amber-50 text-amber-900 ring-amber-200"
                    }`}
                  >
                    {jdImportMeta.mode === "template"
                      ? isVi
                        ? `Đã đọc chính xác từ mẫu JD chuẩn (${jdImportMeta.fileName}): ${jdImportMeta.extractedFields.length} trường đã điền, ${jdImportMeta.missingFields.length} trường trống chưa có trong file.`
                        : `Parsed deterministically from standard template (${jdImportMeta.fileName}): ${jdImportMeta.extractedFields.length} fields filled, ${jdImportMeta.missingFields.length} blank.`
                      : isVi
                        ? `AI đã đọc theo ngữ cảnh từ file tự do (${jdImportMeta.fileName}): ${jdImportMeta.extractedFields.length} trường đã trích xuất, ${jdImportMeta.missingFields.length} trường không có trong file. Có thể có sai sót nhỏ — vui lòng kiểm tra và chỉnh sửa trực tiếp bên dưới.`
                        : `AI extracted from free-form file (${jdImportMeta.fileName}): ${jdImportMeta.extractedFields.length} fields extracted, ${jdImportMeta.missingFields.length} not found in file. Please review and edit directly below.`}
                  </div>
                )}
              </div>

              {/* Quick AI JD Parse helper */}
              <div className="rounded-xl border border-line bg-surface p-3.5">
                <label className="block text-xs font-bold text-ink">
                  {isVi
                    ? "Hoặc dán nhanh văn bản JD để AI tự điền (tùy chọn)"
                    : "Or paste raw JD text for Quick AI Auto-Fill (optional)"}
                </label>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <textarea
                    rows={2}
                    value={rawJdText}
                    onChange={(e) => setRawJdText(e.target.value)}
                    placeholder={
                      isVi
                        ? "Dán mô tả công việc thô..."
                        : "Paste raw job description..."
                    }
                    className="flex-1 rounded-lg border border-line-strong bg-card px-3 py-2 text-xs text-ink"
                  />
                  <button
                    type="button"
                    onClick={handleParseJd}
                    disabled={parsingJd || rawJdText.trim().length < 30}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-brand-50 px-3.5 py-2 text-xs font-bold text-brand-700 hover:bg-brand-100 disabled:opacity-50"
                  >
                    {parsingJd ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    <span>{isVi ? "Trích xuất JD" : "Parse JD"}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-body">
                    {isVi ? "Tiêu đề vị trí" : "Job Title"} *
                    {renderFieldStatusBadge("title")}
                  </label>
                  <input
                    required
                    minLength={3}
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className="mt-1 h-10 w-full rounded-xl border border-line-strong bg-card px-3 text-sm text-ink"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-body">
                    {isVi ? "Kỹ năng (cách nhau bằng dấu phẩy)" : "Skills (comma-separated)"} *
                    {renderFieldStatusBadge("skills")}
                  </label>
                  <input
                    required
                    value={form.skillsText}
                    onChange={(e) => setForm({ ...form, skillsText: e.target.value })}
                    placeholder="TypeScript, React, PostgreSQL"
                    className="mt-1 h-10 w-full rounded-xl border border-line-strong bg-card px-3 text-sm text-ink"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-body">
                    {isVi ? "Tỉnh / Thành phố" : "Province / City"} *
                    {renderFieldStatusBadge("city")}
                  </label>
                  <CityCombobox
                    value={form.city}
                    onChange={(next) => setForm({ ...form, city: next })}
                    locale={locale}
                    variant="form"
                    placeholder={
                      isVi
                        ? "-- Chọn trong 63 tỉnh / thành phố --"
                        : "-- Select from 63 provinces / cities --"
                    }
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-bold text-body">
                      {isVi ? "Cấp bậc" : "Level"} *
                      {renderFieldStatusBadge("level")}
                    </label>
                    <select
                      required
                      value={form.level}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          level: e.target.value as JobFormState["level"],
                        })
                      }
                      className="mt-1 h-10 w-full rounded-xl border border-line-strong bg-card px-3 text-sm text-ink"
                    >
                      <option value="">
                        {isVi ? "-- Chọn cấp bậc --" : "-- Select level --"}
                      </option>
                      <option value="Intern">Intern</option>
                      <option value="Fresher">Fresher</option>
                      <option value="Junior">Junior</option>
                      <option value="Mid-Senior">Mid-Senior</option>
                      <option value="Senior">Senior</option>
                      <option value="Lead">Lead</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-body">
                      {isVi ? "Hình thức" : "Work Mode"} *
                      {renderFieldStatusBadge("workMode")}
                    </label>
                    <select
                      required
                      value={form.workMode}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          workMode: e.target.value as JobFormState["workMode"],
                        })
                      }
                      className="mt-1 h-10 w-full rounded-xl border border-line-strong bg-card px-3 text-sm text-ink"
                    >
                      <option value="">
                        {isVi ? "-- Chọn hình thức --" : "-- Select mode --"}
                      </option>
                      <option value="Hybrid">Hybrid</option>
                      <option value="At Office">At Office</option>
                      <option value="Remote">Remote</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-body">
                    {isVi ? "Lương tối thiểu (USD)" : "Salary Min (USD)"} *
                    {renderFieldStatusBadge("salaryMin")}
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={form.salaryMin}
                    onChange={(e) => setForm({ ...form, salaryMin: e.target.value })}
                    placeholder={isVi ? "Nhập số USD..." : "Enter USD..."}
                    className="mt-1 h-10 w-full rounded-xl border border-line-strong bg-card px-3 text-sm text-ink"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-body">
                    {isVi ? "Lương tối đa (USD)" : "Salary Max (USD)"} *
                    {renderFieldStatusBadge("salaryMax")}
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={form.salaryMax}
                    onChange={(e) => setForm({ ...form, salaryMax: e.target.value })}
                    placeholder={isVi ? "Nhập số USD..." : "Enter USD..."}
                    className="mt-1 h-10 w-full rounded-xl border border-line-strong bg-card px-3 text-sm text-ink"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-body">
                  {isVi ? "Tóm tắt ngắn" : "Summary"} *
                  {renderFieldStatusBadge("summary")}
                </label>
                <input
                  required
                  minLength={10}
                  value={form.summary}
                  onChange={(e) => setForm({ ...form, summary: e.target.value })}
                  className="mt-1 h-10 w-full rounded-xl border border-line-strong bg-card px-3 text-sm text-ink"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-body">
                  {isVi ? "Mô tả chi tiết" : "Description"} *
                  {renderFieldStatusBadge("description")}
                </label>
                <textarea
                  required
                  minLength={20}
                  rows={4}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-line-strong bg-card p-3 text-sm text-ink"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-body">
                    {isVi
                      ? "Yêu cầu công việc (mỗi dòng 1 ý)"
                      : "Job Requirements (one per line)"}
                    {renderFieldStatusBadge("requirements")}
                  </label>
                  <textarea
                    rows={3}
                    value={form.requirementsText}
                    onChange={(e) =>
                      setForm({ ...form, requirementsText: e.target.value })
                    }
                    placeholder={
                      isVi
                        ? "VD: 2+ năm kinh nghiệm TypeScript & Next.js"
                        : "e.g. 2+ years experience with TypeScript & Next.js"
                    }
                    className="mt-1 w-full rounded-xl border border-line-strong bg-card p-3 text-sm text-ink"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-body">
                    {isVi
                      ? "Quyền lợi & Phúc lợi (mỗi dòng 1 ý)"
                      : "Benefits & Perks (one per line)"}
                    {renderFieldStatusBadge("benefits")}
                  </label>
                  <textarea
                    rows={3}
                    value={form.benefitsText}
                    onChange={(e) =>
                      setForm({ ...form, benefitsText: e.target.value })
                    }
                    placeholder={
                      isVi
                        ? "VD: Lương tháng 13, bảo hiểm sức khỏe cao cấp"
                        : "e.g. 13th-month salary, premium health insurance"
                    }
                    className="mt-1 w-full rounded-xl border border-line-strong bg-card p-3 text-sm text-ink"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="submit"
                  disabled={savingJob}
                  className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-60"
                >
                  {savingJob && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{isVi ? "Lưu tin tuyển dụng" : "Save Job Posting"}</span>
                </button>
              </div>
            </form>
          )}

          {jobsLoading ? (
            <div className="flex items-center justify-center py-12 text-muted">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : jobs.length === 0 ? (
            <div className="rounded-2xl border border-line bg-card p-10 text-center text-sm text-muted">
              {isVi
                ? "Công ty chưa có tin tuyển dụng nào. Hãy bấm Đăng tin mới."
                : "No job postings yet. Click Post New Job to create one."}
            </div>
          ) : (
            <div className="space-y-3">
              {jobs.map((job) => (
                <div
                  key={job.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-line bg-card p-5 shadow-2xs sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          job.isActive
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {job.isActive
                          ? isVi
                            ? "Đang mở"
                            : "Open"
                          : isVi
                            ? "Đã đóng"
                            : "Closed"}
                      </span>
                      <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
                        {job.level}
                      </span>
                      <span className="text-xs text-muted">
                        {job.applicationsCount}{" "}
                        {isVi ? "hồ sơ" : "applications"}
                      </span>
                    </div>

                    <h3 className="mt-1.5 text-base font-bold text-ink">
                      {job.title}
                    </h3>
                    <p className="mt-0.5 text-xs text-muted">
                      {formatSalaryRange(job.salaryMin, job.salaryMax, job.currency)} ·{" "}
                      {job.city} · {job.workMode}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedJobId(job.id);
                        setTab("applications");
                      }}
                      className="rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-xs font-bold text-brand-700 hover:bg-brand-100"
                    >
                      {isVi ? "Xem hồ sơ" : "View Applicants"}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditForm(job)}
                      className="inline-flex items-center gap-1 rounded-xl border border-line-strong bg-card px-3 py-2 text-xs font-semibold text-ink hover:bg-chip"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>{isVi ? "Sửa" : "Edit"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={!job.isActive && !isVerified}
                      onClick={() => handleToggleJobActive(job)}
                      className="inline-flex items-center gap-1 rounded-xl border border-line-strong bg-card px-3 py-2 text-xs font-semibold text-ink hover:bg-chip disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {job.isActive ? (
                        <>
                          <XCircle className="h-3.5 w-3.5 text-rose-600" />
                          <span>{isVi ? "Đóng tin" : "Close"}</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          <span>{isVi ? "Mở lại" : "Reopen"}</span>
                        </>
                      )}
                    </button>
                    <Link
                      href={`/it-jobs/${job.slug}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: APPLICATIONS */}
      {tab === "applications" && (
        <div className="space-y-5">
          <div className="space-y-3 rounded-2xl border border-line bg-card p-4">
            <div className="flex flex-wrap items-center gap-3">
              <label
                htmlFor="recruiter-job-select"
                className="text-xs font-bold uppercase tracking-wider text-body"
              >
                {isVi ? "Chọn tin tuyển dụng:" : "Select Job:"}
              </label>
              <select
                id="recruiter-job-select"
                value={selectedJobId}
                onChange={(e) => setSelectedJobId(e.target.value)}
                className="h-10 min-w-[240px] flex-1 rounded-xl border border-line-strong bg-card px-3 text-sm font-medium text-ink"
              >
                {jobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.title} ({job.applicationsCount})
                  </option>
                ))}
              </select>
            </div>

            {selectedJobId && (
              <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
                <button
                  type="button"
                  disabled={screeningBusy || unscoredCount === 0}
                  onClick={() => void runBatchScreen()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-brand-800 disabled:opacity-60"
                >
                  {screeningBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {isVi
                      ? "Sàng lọc AI hồ sơ chưa chấm"
                      : "AI Screen Unscored"}
                  </span>
                </button>

                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3.5 py-2 text-xs font-bold text-brand-700 hover:bg-brand-100">
                  <Upload className="h-3.5 w-3.5" />
                  <span>
                    {isVi
                      ? "Tải lên tối đa 5 CV (PDF/DOCX/Ảnh/TXT)"
                      : "Upload up to 5 CVs (PDF/DOCX/IMG/TXT)"}
                  </span>
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,.txt,.md"
                    disabled={screeningBusy}
                    onChange={handleBatchFilesUpload}
                    className="hidden"
                  />
                </label>

                {(() => {
                  const existingSampleEmails = new Set(
                    applications.map((app) =>
                      app.candidateEmail.trim().toLowerCase(),
                    ),
                  );
                  const remainingSampleCvs = SAMPLE_BATCH_CVS.filter(
                    (sample) =>
                      !existingSampleEmails.has(
                        sample.candidateEmail.trim().toLowerCase(),
                      ),
                  );
                  return (
                    <button
                      type="button"
                      disabled={screeningBusy || remainingSampleCvs.length === 0}
                      onClick={() => void runBatchScreen(remainingSampleCvs)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-line-strong bg-surface px-3 py-2 text-xs font-semibold text-ink hover:bg-chip disabled:opacity-60"
                    >
                      <span>
                        {remainingSampleCvs.length === 0
                          ? isVi
                            ? "Đã nạp đủ 3 CV mẫu"
                            : "Sample CVs Loaded"
                          : isVi
                            ? "Nạp 3 CV mẫu test nhanh"
                            : "Load 3 Sample CVs"}
                      </span>
                    </button>
                  );
                })()}
              </div>
            )}

            {batchMessage && (
              <p className="text-xs font-semibold text-emerald-700">
                {batchMessage}
              </p>
            )}
          </div>

          {appsLoading ? (
            <div className="flex items-center justify-center py-12 text-muted">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : applications.length === 0 ? (
            <div className="rounded-2xl border border-line bg-card p-10 text-center text-sm text-muted">
              {isVi
                ? "Chưa có hồ sơ ứng tuyển nào cho vị trí này."
                : "No applications received for this role yet."}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Ranked list */}
              <div className="space-y-3 lg:col-span-5">
                {applications.map((app) => {
                  const selected = app.id === selectedAppId;
                  return (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => setSelectedAppId(app.id)}
                      className={`w-full rounded-2xl border p-4 text-left transition-all ${
                        selected
                          ? "border-brand-600 bg-brand-50/40 shadow-sm"
                          : "border-line bg-card hover:border-brand-300"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-bold text-ink">
                          {app.candidateName || app.candidateEmail || "Candidate"}
                        </span>
                        {app.effectiveMatchScore !== null ? (
                          <span
                            className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ${getScorePillClass(
                              app.effectiveMatchScore,
                            )}`}
                          >
                            {app.effectiveMatchScore}% {isVi ? "phù hợp" : "match"}
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                            {isVi ? "Chưa chấm" : "Unscored"}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 truncate text-xs text-muted">
                        {app.candidateEmail}
                      </p>
                      <div className="mt-2.5 flex items-center justify-between text-xs">
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-bold ring-1 ring-inset ${
                            STATUS_BADGE_MAP[app.status] ?? STATUS_BADGE_MAP.pending
                          }`}
                        >
                          {t.applications.statusLabels[app.status]}
                        </span>
                        <span className="text-muted">
                          {formatDisplayDate(app.updatedAt, locale)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Detail panel */}
              <div className="lg:col-span-7">
                {selectedApp && (
                  <div className="space-y-5 rounded-2xl border border-line bg-card p-6 shadow-2xs">
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
                      <div>
                        <h3 className="text-lg font-bold text-ink">
                          {selectedApp.candidateName || "Candidate"}
                        </h3>
                        <p className="text-xs text-muted">
                          {selectedApp.candidateEmail}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <label
                          htmlFor="app-status-select"
                          className="text-xs font-bold text-body"
                        >
                          {isVi ? "Trạng thái:" : "Status:"}
                        </label>
                        <select
                          id="app-status-select"
                          disabled={updatingAppId === selectedApp.id}
                          value={selectedApp.status}
                          onChange={(e) =>
                            handleStatusChange(
                              selectedApp.id,
                              e.target.value as RecruiterApplicationItem["status"],
                            )
                          }
                          className="h-9 rounded-xl border border-line-strong bg-card px-3 text-xs font-bold text-ink"
                        >
                          <option value="pending">
                            {t.applications.statusLabels.pending}
                          </option>
                          <option value="reviewing">
                            {t.applications.statusLabels.reviewing}
                          </option>
                          <option value="shortlisted">
                            {t.applications.statusLabels.shortlisted}
                          </option>
                          <option value="rejected">
                            {t.applications.statusLabels.rejected}
                          </option>
                        </select>
                      </div>
                    </div>

                    {(selectedApp.screening || selectedApp.analysis) && (() => {
                      const breakdown = selectedApp.screening ?? selectedApp.analysis!;
                      const recBadge =
                        selectedApp.screening?.recommendation === "strong_fit"
                          ? {
                              label: isVi ? "Rất phù hợp" : "Strong Fit",
                              cls: "bg-emerald-100 text-emerald-800",
                            }
                          : selectedApp.screening?.recommendation === "potential"
                            ? {
                                label: isVi ? "Tiềm năng" : "Potential",
                                cls: "bg-amber-100 text-amber-800",
                              }
                            : selectedApp.screening?.recommendation === "weak_fit"
                              ? {
                                  label: isVi ? "Chưa phù hợp" : "Weak Fit",
                                  cls: "bg-rose-100 text-rose-800",
                                }
                              : null;

                      return (
                        <div className="space-y-3 rounded-xl border border-brand-200 bg-brand-50/40 p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-800">
                                <Sparkles className="h-4 w-4 text-brand-700" />
                                {isVi ? "Kết quả phân tích AI" : "AI Match Breakdown"}
                              </span>
                              {selectedApp.screening?.provider && (
                                <span className="rounded-md bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-muted ring-1 ring-line">
                                  {selectedApp.screening.provider === "mock"
                                    ? isVi
                                      ? "Ước lượng Offline"
                                      : "Offline Estimate"
                                    : `${selectedApp.screening.provider.toUpperCase()} AI`}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              {selectedApp.screening &&
                                selectedApp.screening.locale !== locale && (
                                  <button
                                    type="button"
                                    disabled={screeningBusy}
                                    onClick={() =>
                                      void runBatchScreen(undefined, [selectedApp.id])
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg border border-brand-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-brand-700 hover:bg-brand-50 disabled:opacity-60"
                                  >
                                    <RefreshCw className="h-3 w-3" />
                                    {isVi
                                      ? "Chấm lại Tiếng Việt"
                                      : "Re-screen in English"}
                                  </button>
                                )}
                              {recBadge && (
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${recBadge.cls}`}
                                >
                                  {recBadge.label}
                                </span>
                              )}
                              <span
                                className={`text-sm font-bold ${getScoreTextClass(
                                  breakdown.matchScore,
                                )}`}
                              >
                                {breakdown.matchScore}%
                              </span>
                            </div>
                          </div>
                          <p className="text-xs leading-relaxed text-body">
                            {breakdown.summary}
                          </p>
                          <div className="flex flex-wrap gap-1.5 text-[11px]">
                            {breakdown.matchedSkills.map((s) => (
                              <span
                                key={`m-${s}`}
                                className="rounded-md bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700"
                              >
                                ✓ {s}
                              </span>
                            ))}
                            {breakdown.weakSkills.map((s) => (
                              <span
                                key={`w-${s}`}
                                className="rounded-md bg-amber-50 px-2 py-0.5 font-semibold text-amber-800"
                              >
                                ~ {s}
                              </span>
                            ))}
                            {breakdown.missingSkills.map((s) => (
                              <span
                                key={`x-${s}`}
                                className="rounded-md bg-rose-50 px-2 py-0.5 font-semibold text-rose-700"
                              >
                                ✕ {s}
                              </span>
                            ))}
                          </div>
                        </div>
                      );
                    })()}

                    {/* AI Interview Copilot */}
                    <div className="space-y-3 rounded-xl border border-line bg-surface p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink">
                          <MessageSquareText className="h-4 w-4 text-brand-700" />
                          {isVi
                            ? "Gợi ý Câu hỏi Phỏng vấn AI"
                            : "AI Interview Questions"}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={questionsBusyId === selectedApp.id}
                            onClick={() =>
                              void handleGenerateQuestions(
                                selectedApp.id,
                                Boolean(selectedApp.interviewQuestions?.length),
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-800 disabled:opacity-60"
                          >
                            {questionsBusyId === selectedApp.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : selectedApp.interviewQuestions?.length ? (
                              <RefreshCw className="h-3.5 w-3.5" />
                            ) : (
                              <Sparkles className="h-3.5 w-3.5" />
                            )}
                            <span>
                              {selectedApp.interviewQuestions?.length
                                ? selectedApp.interviewQuestionsLocale !== locale
                                  ? isVi
                                    ? "Tạo lại bằng Tiếng Việt"
                                    : "Regenerate in English"
                                  : isVi
                                    ? "Tạo lại"
                                    : "Regenerate"
                                : isVi
                                  ? "Tạo câu hỏi AI"
                                  : "Generate Questions"}
                            </span>
                          </button>
                        </div>
                      </div>

                      {selectedApp.interviewQuestions &&
                      selectedApp.interviewQuestions.length > 0 ? (
                        <div className="space-y-2.5">
                          {selectedApp.interviewQuestions.map((q, idx) => (
                            <div
                              key={`${selectedApp.id}-q-${idx}`}
                              className="rounded-xl border border-line bg-card p-3"
                            >
                              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                <span className="rounded-md bg-brand-50 px-2 py-0.5 font-bold text-brand-700">
                                  {q.skill}
                                </span>
                                <span className="rounded-md bg-chip px-2 py-0.5 font-semibold text-body">
                                  {q.difficulty}
                                </span>
                              </div>
                              <p className="mt-1.5 text-xs font-semibold text-ink">
                                {idx + 1}. {q.question}
                              </p>
                              <p className="mt-1 text-[11px] text-muted">
                                <span className="font-semibold">
                                  {isVi ? "Tiêu chí đánh giá: " : "Look for: "}
                                </span>
                                {q.whatToLookFor}
                              </p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-muted">
                          {isVi
                            ? "Nhấn nút để AI sinh 3–5 câu hỏi kỹ thuật nhắm đúng điểm yếu/thiếu của ứng viên."
                            : "Click to generate 3–5 targeted technical questions from this candidate's skill gaps."}
                        </p>
                      )}
                    </div>

                    {selectedApp.coverNote && (
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-muted">
                          {isVi ? "Lời nhắn ứng viên" : "Cover Note"}
                        </h4>
                        <p className="mt-1.5 rounded-xl bg-surface p-3 text-sm text-ink">
                          {selectedApp.coverNote}
                        </p>
                      </div>
                    )}

                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-muted">
                        {isVi ? "Nội dung CV" : "Candidate CV"}
                      </h4>
                      <pre className="mt-1.5 max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl border border-line bg-surface p-3.5 font-sans text-xs leading-relaxed text-body">
                        {selectedApp.cvText}
                      </pre>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
