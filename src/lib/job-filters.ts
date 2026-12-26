import type { Company, Job } from "@prisma/client";
import { parseJsonArray } from "@/lib/db";
import type { Locale } from "@/lib/i18n";
import { formatCitySlug, formatSeoQuery } from "@/lib/seo-query";

export const LEVEL_OPTIONS = [
  "All",
  "Intern",
  "Fresher",
  "Junior",
  "Mid-Senior",
  "Senior",
  "Lead",
] as const;

export type JobLevelOption = (typeof LEVEL_OPTIONS)[number];

export interface SerializedCompany extends Omit<Company, "skills"> {
  skills: string[];
}

export interface SerializedJob
  extends Omit<Job, "skills" | "skillSlugs" | "requirements" | "benefits"> {
  skills: string[];
  skillSlugs: string[];
  requirements: string[];
  benefits: string[];
  company: SerializedCompany;
}

export interface JobFilterOptions {
  q?: string | null;
  city?: string | null;
  level?: string | null;
}

export interface ExpertiseCategoryItem {
  id: string;
  titleEn: string;
  titleVi: string;
  descriptionEn: string;
  descriptionVi: string;
  skills: readonly string[];
}

export const EXPERTISE_CATEGORIES: readonly ExpertiseCategoryItem[] = [
  {
    id: "web-app",
    titleEn: "Web Application Development",
    titleVi: "Phát triển Ứng dụng Web",
    descriptionEn:
      "Full-stack, frontend, and high-throughput backend web engineering across modern ecosystems.",
    descriptionVi:
      "Kỹ thuật phát triển Web Full-stack, Frontend và hệ thống Backend hiệu năng cao.",
    skills: [
      "React",
      "Next.js",
      "TypeScript",
      "Node.js",
      "Java",
      "Spring Boot",
      "Golang",
    ],
  },
  {
    id: "data-ai",
    titleEn: "Data Science & AI / Machine Learning",
    titleVi: "Khoa học Dữ liệu & AI / Machine Learning",
    descriptionEn:
      "LLM orchestration, RAG agents, analytical SQL pipelines, and production ML platforms.",
    descriptionVi:
      "Hệ thống LLM, RAG Agent, đường ống dữ liệu phân tích SQL và nền tảng ML thực tế.",
    skills: ["AI", "Python", "SQL", "PostgreSQL", "MLOps"],
  },
  {
    id: "cloud-devops",
    titleEn: "Cloud & DevOps / SRE",
    titleVi: "Điện toán Đám mây & DevOps / SRE",
    descriptionEn:
      "Multi-region cloud infrastructure, Kubernetes orchestration, container platforms, and site reliability.",
    descriptionVi:
      "Hạ tầng đám mây đa vùng, điều phối Kubernetes, container hóa và đảm bảo độ tin cậy hệ thống.",
    skills: ["Cloud", "AWS", "Kubernetes", "Docker", "Microservices", "Linux"],
  },
  {
    id: "mobile-design",
    titleEn: "Mobile Development",
    titleVi: "Phát triển Di động & Hệ thống Giao diện",
    descriptionEn:
      "Cross-platform mobile apps, mobile banking experiences, and accessible product design systems.",
    descriptionVi:
      "Ứng dụng di động đa nền tảng, ngân hàng số và hệ thống thiết kế giao diện chuẩn UX.",
    skills: ["React", "TypeScript", "Java", "Design"],
  },
  {
    id: "enterprise-embedded",
    titleEn: "Enterprise & Embedded (.NET / C# / C++)",
    titleVi: "Hệ thống Doanh nghiệp & Nhúng (.NET / C# / C++)",
    descriptionEn:
      "Mission-critical fintech, telecom backends, automotive ADAS firmware, and real-time systems.",
    descriptionVi:
      "Hệ thống trọng yếu cho Fintech, Viễn thông, phần mềm nhúng ô tô và xử lý thời gian thực.",
    skills: [".NET", "C#", "C++", "SQL", "Linux"],
  },
  {
    id: "security-qa",
    titleEn: "Cybersecurity & QA Testing",
    titleVi: "An ninh Mạng & Kiểm thử Phần mềm (QA)",
    descriptionEn:
      "Zero-trust cloud security, DevSecOps hardening, automated API/E2E testing, and verification.",
    descriptionVi:
      "Bảo mật đám mây Zero-trust, DevSecOps, kiểm thử tự động API/E2E và đảm bảo chất lượng.",
    skills: ["Security", "Tester", "Cloud", "AWS", "Python", "Java"],
  },
] as const;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesTextQuery(
  haystack: string,
  qLower: string,
  qSpaced: string,
): boolean {
  if (/^[a-z]{1,2}$/.test(qLower)) {
    const boundaryRegex = new RegExp(`\\b${escapeRegExp(qLower)}\\b`, "i");
    return boundaryRegex.test(haystack);
  }

  const normalizedHaystack = haystack.toLowerCase();
  if (normalizedHaystack.includes(qLower)) {
    return true;
  }

  if (
    qSpaced !== qLower &&
    qSpaced.length >= 3 &&
    normalizedHaystack.includes(qSpaced)
  ) {
    return true;
  }

  return false;
}

export function serializeJobRecord(
  job: Job & { company: Company },
): SerializedJob {
  return {
    ...job,
    skills: parseJsonArray(job.skills),
    skillSlugs: parseJsonArray(job.skillSlugs),
    requirements: parseJsonArray(job.requirements),
    benefits: parseJsonArray(job.benefits),
    company: {
      ...job.company,
      skills: parseJsonArray(job.company.skills),
    },
  };
}

export function filterSerializedJobs(
  jobs: SerializedJob[],
  filters: JobFilterOptions,
): SerializedJob[] {
  const rawQuery = (filters.q ?? "").trim();
  const citySlugFilter = formatCitySlug(filters.city ?? undefined);
  const levelFilter = (filters.level ?? "").trim();

  const baseFiltered = jobs.filter((job) => {
    if (citySlugFilter) {
      if (citySlugFilter === "remote") {
        const isRemoteJob =
          job.citySlug === "remote" ||
          job.workMode.trim().toLowerCase() === "remote";
        if (!isRemoteJob) {
          return false;
        }
      } else if (job.citySlug !== citySlugFilter) {
        return false;
      }
    }

    if (
      levelFilter &&
      levelFilter.toLowerCase() !== "all" &&
      job.level.toLowerCase() !== levelFilter.toLowerCase()
    ) {
      return false;
    }

    return true;
  });

  if (!rawQuery) {
    return baseFiltered;
  }

  const qLower = rawQuery.toLowerCase();
  const qSlug = formatSeoQuery(rawQuery);
  const qSpaced = qLower.replace(/-/g, " ").trim();
  const isShortAlpha = /^[a-z]{1,2}$/.test(qLower);

  const primaryMatches = baseFiltered.filter((job) => {
    const matchesSkillSlug = job.skillSlugs.some((slug) => {
      const normalized = slug.toLowerCase();
      return (
        normalized === qLower || (qSlug.length > 0 && normalized === qSlug)
      );
    });
    if (matchesSkillSlug) {
      return true;
    }

    const matchesSkillName = job.skills.some((skill) => {
      const sLower = skill.toLowerCase();
      if (
        sLower === qLower ||
        (qSlug.length > 0 && formatSeoQuery(skill) === qSlug)
      ) {
        return true;
      }
      return !isShortAlpha && sLower.includes(qLower);
    });
    if (matchesSkillName) {
      return true;
    }

    const companySlugLower = job.company.slug.toLowerCase();
    if (
      companySlugLower === qLower ||
      (qSlug.length > 0 && companySlugLower === qSlug) ||
      (!isShortAlpha && companySlugLower.includes(qLower))
    ) {
      return true;
    }

    return (
      matchesTextQuery(job.title, qLower, qSpaced) ||
      matchesTextQuery(job.company.name, qLower, qSpaced) ||
      matchesTextQuery(job.summary, qLower, qSpaced) ||
      job.requirements.some((req) => matchesTextQuery(req, qLower, qSpaced))
    );
  });

  if (primaryMatches.length > 0) {
    return primaryMatches;
  }

  return baseFiltered.filter((job) =>
    job.company.skills.some(
      (s) =>
        s.toLowerCase() === qLower ||
        (qSlug.length > 0 && formatSeoQuery(s) === qSlug),
    ),
  );
}

export function buildJobsBoardHref(params: {
  q?: string | null;
  city?: string | null;
  level?: string | null;
}): string {
  const searchParams = new URLSearchParams();

  const q = params.q?.trim();
  if (q) {
    searchParams.set("q", q);
  }

  const citySlug = formatCitySlug(params.city ?? undefined);
  if (citySlug) {
    searchParams.set("city", citySlug);
  }

  const level = params.level?.trim();
  if (level && level.toLowerCase() !== "all") {
    searchParams.set("level", level);
  }

  const qs = searchParams.toString();
  return qs ? `/it-jobs?${qs}` : "/it-jobs";
}

export function formatSalaryRange(
  min: number,
  max: number,
  currency = "USD",
): string {
  return `$${min.toLocaleString("en-US")} - $${max.toLocaleString("en-US")} ${currency}`;
}

export function pickSearchParam(
  value: string | string[] | undefined,
): string {
  if (typeof value === "string") {
    return value.trim();
  }
  if (Array.isArray(value) && typeof value[0] === "string") {
    return value[0].trim();
  }
  return "";
}

export function formatDisplayDate(
  date: Date | string,
  locale: Locale = "en",
): string {
  const parsed = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(parsed.getTime())) {
    return "";
  }
  return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(parsed);
}
