import { z } from "zod";
import { extractSkillsFromText, type GapAiProvider } from "@/lib/gap-analyzer";
import type { Locale } from "@/lib/i18n";
import {
  generateStructuredObject,
  PROMPT_INJECTION_GUARD,
  wrapUntrustedContent,
} from "@/lib/llm-client";

export interface ParsedCvExperience {
  role: string;
  company: string;
  period: string;
  highlights: string[];
}

export interface ParsedCvProject {
  name: string;
  techStack: string[];
  summary: string;
}

export interface ParsedCvProfile {
  candidateName: string | null;
  totalYearsExperience: number; // 0..40, rounded to 1 decimal max
  summary: string;
  skills: string[];
  experiences: ParsedCvExperience[];
  projects: ParsedCvProject[];
  provider: GapAiProvider;
}

const SECTION_HEADING_FOR_NAME_RE =
  /^(?:summary|experience|work\s+experience|education|skills|technical\s+skills|projects|tóm\s+tắt|kinh\s+nghiệm(?:\s+làm\s+việc)?|học\s+vấn|dự\s+án|kỹ\s+năng)(?:\s*[:：\-].*|\s*)$/i;

const EXPERIENCE_SECTION_RE =
  /^(?:[#*\-•\d.)\s]*)(?:work\s+experience|professional\s+experience|experience|employment(?:\s+history)?|kinh\s+nghiệm(?:\s+làm\s+việc)?)(?:\s*[:：\-].*|\s*)$/i;

const PROJECTS_SECTION_RE =
  /^(?:[#*\-•\d.)\s]*)(?:key\s+projects|personal\s+projects|notable\s+projects|projects|dự\s+án(?:\s+tiêu\s+biểu|\s+cá\s+nhân|\s+nổi\s+bật)?)(?:\s*[:：\-].*|\s*)$/i;

const EDUCATION_SECTION_RE =
  /^(?:[#*\-•\d.)\s]*)(?:education|academic(?:\s+background)?|học\s+vấn|đào\s+tạo)(?:\s*[:：\-].*|\s*)$/i;

const OTHER_SECTION_RE =
  /^(?:[#*\-•\d.)\s]*)(?:summary|profile|about(?:\s+me)?|education|skills|technical\s+skills|certifications?|awards?|languages?|interests?|references?|tóm\s+tắt|giới\s+thiệu|học\s+vấn|kỹ\s+năng|chứng\s+chỉ|giải\s+thưởng|ngoại\s+ngữ)(?:\s*[:：\-].*|\s*)$/i;

const DATE_RANGE_RE =
  /(?<![\d/])(?:(\d{1,2})\/)?((?:19|20)\d{2})\s*(?:[-–—]|to|đến)\s*(?:(present|current|now|hiện\s*tại|nay)|(?:(\d{1,2})\/)?((?:19|20)\d{2}))(?![\d/])/gi;

const YEARS_EXPERIENCE_RE = /(\d+(?:\.\d+)?)\+?\s*(?:years?|yrs?|năm)/i;

const BULLET_PREFIX_RE = /^(?:[-•*]+|\d+[.)])\s+/;

const llmParsedCvSchema = z.object({
  candidateName: z.string().nullable(),
  totalYearsExperience: z.number().min(0).max(40),
  summary: z.string(),
  skills: z.array(z.string()),
  experiences: z.array(
    z.object({
      role: z.string(),
      company: z.string(),
      period: z.string(),
      highlights: z.array(z.string()),
    }),
  ),
  projects: z.array(
    z.object({
      name: z.string(),
      techStack: z.array(z.string()),
      summary: z.string(),
    }),
  ),
});

function clampYears(years: number): number {
  if (!Number.isFinite(years)) {
    return 0;
  }
  const clamped = Math.min(40, Math.max(0, years));
  return Math.round(clamped * 10) / 10;
}

function dedupeStringsCaseInsensitive(items: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of items) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }

  return result;
}

function cleanLine(line: string): string {
  return line.replace(/^[#*\s]+|[#*\s]+$/g, "").trim();
}

function extractCandidateName(cvText: string): string | null {
  for (const rawLine of cvText.split(/\r?\n/)) {
    const cleaned = cleanLine(rawLine);
    if (!cleaned) continue;

    if (cleaned.length <= 60 && !SECTION_HEADING_FOR_NAME_RE.test(cleaned)) {
      return cleaned;
    }
    return null;
  }
  return null;
}

function computeTotalYearsExperience(cvText: string): number {
  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth() + 1;

  const experienceIntervals: Array<[number, number]> = [];
  const generalIntervals: Array<[number, number]> = [];
  let section: "none" | "experience" | "education" | "other" = "none";

  for (const rawLine of cvText.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    if (trimmed.length <= 100) {
      if (EXPERIENCE_SECTION_RE.test(trimmed)) {
        section = "experience";
        continue;
      }
      if (EDUCATION_SECTION_RE.test(trimmed)) {
        section = "education";
        continue;
      }
      if (PROJECTS_SECTION_RE.test(trimmed) || OTHER_SECTION_RE.test(trimmed)) {
        section = "other";
        continue;
      }
    }

    if (section === "education") {
      continue;
    }

    for (const match of trimmed.matchAll(DATE_RANGE_RE)) {
      const startMonthRaw = match[1];
      const startYear = Number.parseInt(match[2], 10);
      const ongoingKeyword = match[3];
      const endMonthRaw = match[4];
      const endYearRaw = match[5];

      const startMonth = startMonthRaw ? Number.parseInt(startMonthRaw, 10) : 1;
      if (startMonth < 1 || startMonth > 12) continue;

      let endYear: number;
      let endMonth: number;

      if (ongoingKeyword) {
        endYear = currentYear;
        endMonth = currentMonth;
      } else if (endYearRaw) {
        endYear = Number.parseInt(endYearRaw, 10);
        endMonth = endMonthRaw ? Number.parseInt(endMonthRaw, 10) : 1;
        if (endMonth < 1 || endMonth > 12) continue;
      } else {
        continue;
      }

      const startIdx = startYear * 12 + startMonth;
      const endIdx = endYear * 12 + endMonth;
      if (endIdx > startIdx) {
        if (section === "experience") {
          experienceIntervals.push([startIdx, endIdx]);
        } else {
          generalIntervals.push([startIdx, endIdx]);
        }
      }
    }
  }

  const intervals =
    experienceIntervals.length > 0 ? experienceIntervals : generalIntervals;

  if (intervals.length > 0) {
    intervals.sort((a, b) => a[0] - b[0]);
    const merged: Array<[number, number]> = [intervals[0]];
    for (let i = 1; i < intervals.length; i += 1) {
      const [start, end] = intervals[i];
      const last = merged[merged.length - 1];
      if (start <= last[1]) {
        last[1] = Math.max(last[1], end);
      } else {
        merged.push([start, end]);
      }
    }
    const totalMonths = merged.reduce(
      (sum, [start, end]) => sum + (end - start),
      0,
    );
    return clampYears(totalMonths / 12);
  }

  const explicitMatch = cvText.match(YEARS_EXPERIENCE_RE);
  if (explicitMatch) {
    const parsed = Number.parseFloat(explicitMatch[1]);
    return clampYears(parsed);
  }

  return 0;
}

function extractSingleDateRange(line: string): {
  period: string;
  remainder: string;
} {
  DATE_RANGE_RE.lastIndex = 0;
  const match = DATE_RANGE_RE.exec(line);
  DATE_RANGE_RE.lastIndex = 0;

  if (!match) {
    return { period: "", remainder: line.trim() };
  }

  const period = match[0].trim();
  const before = line.slice(0, match.index);
  const after = line.slice(match.index + match[0].length);
  const remainder = `${before} ${after}`
    .replace(/\(\s*\)|\[\s*\]/g, "")
    .replace(/\s*[|,\-–—]+\s*$/g, "")
    .replace(/^\s*[|,\-–—]+\s*/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  return { period, remainder };
}

const ACTION_VERB_PREFIX_RE =
  /^(?:architected|built|developed|designed|implemented|led|managed|created|engineered|optimized|maintained|delivered|spearheaded|improved|reduced|scaled|xây\s+dựng|phát\s+triển|thiết\s+kế|triển\s+khai|tối\s+ưu)(?![\p{L}\p{N}_])/iu;

function looksLikeActionDescription(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (ACTION_VERB_PREFIX_RE.test(trimmed)) return true;
  if (/\.\s*$/.test(trimmed)) return true;
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
  return wordCount > 5;
}

function parseRoleAndCompany(text: string): { role: string; company: string } {
  const namedSeparators = [/\s*\|\s*/, /\s*@\s*/, /\s+(?:at|tại)\s+/i];
  for (const sep of namedSeparators) {
    const parts = text.split(sep).map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      return {
        role: parts[0],
        company: parts.slice(1).join(" - "),
      };
    }
  }

  const dashParts = text
    .split(/\s+[-–—]\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (dashParts.length >= 2) {
    const rhs = dashParts.slice(1).join(" - ");
    if (looksLikeActionDescription(rhs)) {
      return { role: dashParts[0], company: "" };
    }
    return {
      role: dashParts[0],
      company: rhs,
    };
  }

  return { role: text.trim(), company: "" };
}

function parseSections(cvText: string): {
  experiences: ParsedCvExperience[];
  projects: ParsedCvProject[];
} {
  const experiences: ParsedCvExperience[] = [];
  const projects: ParsedCvProject[] = [];

  let activeSection: "none" | "experience" | "projects" = "none";

  for (const rawLine of cvText.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    if (trimmed.length <= 100) {
      if (EXPERIENCE_SECTION_RE.test(trimmed)) {
        activeSection = "experience";
        continue;
      }
      if (PROJECTS_SECTION_RE.test(trimmed)) {
        activeSection = "projects";
        continue;
      }
      if (OTHER_SECTION_RE.test(trimmed)) {
        activeSection = "none";
        continue;
      }
    }

    if (activeSection === "experience") {
      const isBullet = BULLET_PREFIX_RE.test(trimmed);
      const stripped = trimmed.replace(BULLET_PREFIX_RE, "").trim();
      if (!stripped) continue;

      const { period, remainder } = extractSingleDateRange(stripped);
      const looksLikeNewEntry =
        !isBullet ||
        Boolean(period) ||
        experiences.length === 0 ||
        /\s(?:\||@|at|tại)\s/i.test(remainder);

      if (looksLikeNewEntry) {
        if (experiences.length >= 6) continue;
        const target = remainder || stripped;
        const { role, company } = parseRoleAndCompany(target);
        const highlights: string[] = [];
        if (!company) {
          const dashParts = target
            .split(/\s+[-–—]\s+/)
            .map((p) => p.trim())
            .filter(Boolean);
          if (dashParts.length >= 2 && dashParts[0] === role) {
            highlights.push(dashParts.slice(1).join(" - "));
          }
        }
        experiences.push({
          role: role || "Software Engineer",
          company,
          period,
          highlights,
        });
      } else {
        const current = experiences[experiences.length - 1];
        if (current && current.highlights.length < 5) {
          current.highlights.push(stripped);
        }
      }
      continue;
    }

    if (activeSection === "projects") {
      const isBullet = BULLET_PREFIX_RE.test(trimmed);
      const stripped = trimmed.replace(BULLET_PREFIX_RE, "").trim();
      if (!stripped) continue;

      const splitMatch = stripped.match(/^([^:|–—\-]{2,80}?)\s*(?::|\||[-–—])\s+(.+)$/);
      const looksLikeNewProject =
        !isBullet || Boolean(splitMatch) || projects.length === 0;

      if (looksLikeNewProject) {
        if (projects.length >= 6) continue;
        const name = splitMatch ? splitMatch[1].trim() : stripped.slice(0, 80).trim();
        const summary = splitMatch ? splitMatch[2].trim() : stripped;
        projects.push({
          name,
          techStack: extractSkillsFromText(`${name} ${summary}`),
          summary,
        });
      } else {
        const current = projects[projects.length - 1];
        if (current) {
          current.summary = `${current.summary} ${stripped}`.trim();
          current.techStack = extractSkillsFromText(
            `${current.name} ${current.summary}`,
          );
        }
      }
    }
  }

  return { experiences, projects };
}

function buildMockCvSummary(params: {
  candidateName: string | null;
  totalYearsExperience: number;
  skills: string[];
  experiences: ParsedCvExperience[];
  projects: ParsedCvProject[];
  locale: Locale;
}): string {
  const {
    candidateName,
    totalYearsExperience,
    skills,
    experiences,
    projects,
    locale,
  } = params;

  const topSkills = skills.slice(0, 6).join(", ");

  if (locale === "vi") {
    const subject = candidateName ? `Ứng viên ${candidateName}` : "Hồ sơ ứng viên";
    const expText =
      totalYearsExperience > 0
        ? ` có khoảng ${totalYearsExperience} năm kinh nghiệm`
        : "";
    const skillsText = topSkills ? ` Kỹ năng nổi bật: ${topSkills}.` : "";
    const detailParts: string[] = [];
    if (experiences.length > 0) {
      detailParts.push(`${experiences.length} kinh nghiệm làm việc`);
    }
    if (projects.length > 0) {
      detailParts.push(`${projects.length} dự án`);
    }
    const detailText =
      detailParts.length > 0 ? ` Bao gồm ${detailParts.join(" và ")}.` : "";
    return `${subject}${expText}.${skillsText}${detailText}`.trim();
  }

  const subject = candidateName ?? "Candidate";
  const expText =
    totalYearsExperience > 0
      ? ` with ${totalYearsExperience} year${totalYearsExperience === 1 ? "" : "s"} of experience`
      : "";
  const skillsText = topSkills ? ` Key skills: ${topSkills}.` : "";
  const detailParts: string[] = [];
  if (experiences.length > 0) {
    detailParts.push(
      `${experiences.length} experience ${experiences.length === 1 ? "entry" : "entries"}`,
    );
  }
  if (projects.length > 0) {
    detailParts.push(
      `${projects.length} ${projects.length === 1 ? "project" : "projects"}`,
    );
  }
  const detailText =
    detailParts.length > 0 ? ` Includes ${detailParts.join(" and ")}.` : "";
  return `${subject}${expText}.${skillsText}${detailText}`.trim();
}

export function parseCvMock(
  cvText: string,
  locale: Locale = "en",
): ParsedCvProfile {
  const candidateName = extractCandidateName(cvText);
  const totalYearsExperience = computeTotalYearsExperience(cvText);
  const skills = dedupeStringsCaseInsensitive(extractSkillsFromText(cvText));
  const { experiences, projects } = parseSections(cvText);
  const summary = buildMockCvSummary({
    candidateName,
    totalYearsExperience,
    skills,
    experiences,
    projects,
    locale,
  });

  return {
    candidateName,
    totalYearsExperience,
    summary,
    skills,
    experiences,
    projects,
    provider: "mock",
  };
}

function buildCvLlmPrompts(
  cvText: string,
  locale: Locale,
): { system: string; prompt: string } {
  const localeLabel = locale === "vi" ? "Vietnamese" : "English";
  const system = [
    "You are an expert Technical Recruiter and Engineering Hiring Manager.",
    PROMPT_INJECTION_GUARD,
    "Parse the candidate CV/resume into structured JSON fields.",
    `Write the summary in ${localeLabel} (1-2 concise sentences).`,
    "Rules:",
    "- candidateName: candidate full name if present, otherwise null.",
    "- totalYearsExperience: numeric years of professional experience from 0 to 40 (rounded to 1 decimal max).",
    "- skills: canonical technical skills found across the CV.",
    "- experiences: up to 6 work experience entries with role, company, period, and concise highlights. Put only the employer/organization name in company (empty string if omitted); never put action descriptions or bullet summaries in company.",
    "- projects: up to 6 notable projects with name, techStack (canonical skills used), and summary.",
  ].join("\n");

  return {
    system,
    prompt: `Candidate CV:\n${wrapUntrustedContent("untrusted_cv", cvText, 20000)}`,
  };
}

function normalizeLlmParsedCv(
  raw: z.infer<typeof llmParsedCvSchema>,
  cvText: string,
  provider: Exclude<GapAiProvider, "mock">,
): ParsedCvProfile {
  const canonicalFromText = extractSkillsFromText(cvText);
  const skills = dedupeStringsCaseInsensitive([
    ...raw.skills,
    ...canonicalFromText,
  ]);

  const trimmedName = raw.candidateName?.trim() ?? "";
  const candidateName = trimmedName ? trimmedName.slice(0, 60) : null;

  const experiences = raw.experiences.slice(0, 6).map((exp) => ({
    role: exp.role.trim() || "Software Engineer",
    company: exp.company.trim(),
    period: exp.period.trim(),
    highlights: exp.highlights
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 5),
  }));

  const projects = raw.projects.slice(0, 6).map((proj) => {
    const name = proj.name.trim() || "Project";
    const summary = proj.summary.trim();
    const techStack = dedupeStringsCaseInsensitive([
      ...proj.techStack,
      ...extractSkillsFromText(`${name} ${summary}`),
    ]);
    return {
      name,
      techStack,
      summary,
    };
  });

  return {
    candidateName,
    totalYearsExperience: clampYears(raw.totalYearsExperience),
    summary: raw.summary.trim(),
    skills,
    experiences,
    projects,
    provider,
  };
}

export async function parseCvProfile(
  cvText: string,
  locale: Locale = "en",
): Promise<ParsedCvProfile> {
  const deepseekKey = process.env.DEEPSEEK_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openAiKey = process.env.OPENAI_API_KEY?.trim();

  if (!deepseekKey && !geminiKey && !openAiKey) {
    return parseCvMock(cvText, locale);
  }

  const { system, prompt } = buildCvLlmPrompts(cvText, locale);
  const llmResult = await generateStructuredObject({
    schema: llmParsedCvSchema,
    system,
    prompt,
    temperature: 0.1,
    maxTokens: 1800,
    timeoutMs: 12_000,
    logTag: "cv-parser",
  });

  if (llmResult) {
    return normalizeLlmParsedCv(llmResult.object, cvText, llmResult.provider);
  }

  return parseCvMock(cvText, locale);
}

export function formatParsedCvForPrompt(profile: ParsedCvProfile): string {
  const lines: string[] = [
    `Candidate: ${profile.candidateName ?? "Unknown"}`,
    `Total Experience: ${profile.totalYearsExperience} years`,
  ];

  if (profile.summary) {
    lines.push(`Summary: ${profile.summary}`);
  }

  lines.push(
    `Skills: ${profile.skills.length > 0 ? profile.skills.join(", ") : "None detected"}`,
  );

  if (profile.experiences.length > 0) {
    lines.push("Experiences:");
    for (const exp of profile.experiences) {
      const companyPart = exp.company ? ` @ ${exp.company}` : "";
      const periodPart = exp.period ? ` (${exp.period})` : "";
      const highlightsPart =
        exp.highlights.length > 0 ? `: ${exp.highlights.join("; ")}` : "";
      lines.push(`- ${exp.role}${companyPart}${periodPart}${highlightsPart}`);
    }
  }

  if (profile.projects.length > 0) {
    lines.push("Projects:");
    for (const project of profile.projects) {
      const techPart =
        project.techStack.length > 0
          ? ` [Tech: ${project.techStack.join(", ")}]`
          : "";
      const summaryPart = project.summary ? `: ${project.summary}` : "";
      lines.push(`- ${project.name}${techPart}${summaryPart}`);
    }
  }

  return lines.join("\n");
}
