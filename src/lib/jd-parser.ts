import { z } from "zod";
import { extractSkillsFromText, type GapAiProvider } from "@/lib/gap-analyzer";
import type { Locale } from "@/lib/i18n";
import {
  JD_TEMPLATE_FIELDS,
  JD_TEMPLATE_MARKER,
  type JdTemplateFieldDef,
} from "@/lib/jd-template-docx";
import {
  generateStructuredObject,
  PROMPT_INJECTION_GUARD,
  wrapUntrustedContent,
} from "@/lib/llm-client";
import { type CareerLevel, normalizeCareerLevel } from "@/lib/rubric";

export interface ParsedJobDescription {
  roleTitle: string;
  detectedLevel: CareerLevel;
  minYearsExperience: number | null;
  mustHaveSkills: string[];
  niceToHaveSkills: string[];
  summary: string;
  provider: GapAiProvider;
}

const NICE_TO_HAVE_HEADING_RE =
  /^(?:[#*\-•\d.)\s]*)(?:nice[- ]to[- ]have(?:\s+skills)?|preferred(?:\s+skills|\s+qualifications|\s+experience)?|bonus(?:\s+skills|\s+points)?|good\s+to\s+have|optional(?:\s+skills)?|điểm\s+cộng|ưu\s+tiên|lợi\s+thế)(?:\s*\([^)]*\))?(?:\s*[:：\-]\s*(.*)|\s*)$/i;

const PLUS_HEADING_RE =
  /^(?:[#*\-•\d.)\s]*)(?:(?:a|is\s+a)\s+)?plus(?:\s+skills?)?(?:\s*[:：]\s*(.*)|\s*)$/i;

const MAIN_SECTION_HEADING_RE =
  /^(?:[#*\-•\d.)\s]*)(?:must[- ]have(?:\s+skills)?|required(?:\s+skills|\s+qualifications)?|requirements|responsibilities|qualifications|core\s+skills|benefits|perks|about\s+us|yêu\s+cầu(?:\s+bắt\s+buộc|\s+công\s+việc|\s+chung)?|kỹ\s+năng\s+bắt\s+buộc|mô\s+tả\s+công\s+việc|quyền\s+lợi|phúc\s+lợi)(?:\s*\([^)]*\))?(?:\s*[:：\-].*|\s*)$/i;

const YEARS_EXPERIENCE_RE = /(\d+)\+?\s*(?:years?|yrs?|năm)/i;

const EXPLICIT_LEVEL_RE =
  /\b(lead|principal|staff|senior|mid-level|middle|junior|fresher|intern)\b/i;

const llmParsedJdSchema = z.object({
  roleTitle: z.string(),
  detectedLevel: z.string(),
  minYearsExperience: z.number().int().min(0).max(30).nullable(),
  mustHaveSkills: z.array(z.string()),
  niceToHaveSkills: z.array(z.string()),
  summary: z.string(),
});

function dedupeSkillsCaseInsensitive(skills: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of skills) {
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

function splitMustAndNiceSections(jdText: string): {
  mustHaveText: string;
  niceToHaveText: string;
} {
  const mustHaveLines: string[] = [];
  const niceToHaveLines: string[] = [];
  let inNiceToHave = false;

  for (const line of jdText.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const niceMatch =
      trimmed.length <= 120
        ? (trimmed.match(NICE_TO_HAVE_HEADING_RE) ??
          trimmed.match(PLUS_HEADING_RE))
        : null;

    if (niceMatch) {
      inNiceToHave = true;
      const trailing = niceMatch[1]?.trim();
      if (trailing) {
        niceToHaveLines.push(trailing);
      }
      continue;
    }

    if (
      inNiceToHave &&
      trimmed.length <= 100 &&
      MAIN_SECTION_HEADING_RE.test(trimmed)
    ) {
      inNiceToHave = false;
      mustHaveLines.push(line);
      continue;
    }

    if (inNiceToHave) {
      niceToHaveLines.push(line);
    } else {
      mustHaveLines.push(line);
    }
  }

  return {
    mustHaveText: mustHaveLines.join("\n"),
    niceToHaveText: niceToHaveLines.join("\n"),
  };
}

function extractRoleTitle(jdText: string): string {
  for (const line of jdText.split(/\r?\n/)) {
    const cleaned = line.replace(/^[#*\s]+|[#*\s]+$/g, "").trim();
    if (cleaned) {
      return cleaned.length > 80 ? cleaned.slice(0, 80).trim() : cleaned;
    }
  }
  return "Software Engineer";
}

function extractMinYearsExperience(jdText: string): number | null {
  const match = jdText.match(YEARS_EXPERIENCE_RE);
  if (!match) return null;
  const parsed = Number.parseInt(match[1], 10);
  if (!Number.isFinite(parsed)) return null;
  return Math.min(30, Math.max(0, parsed));
}

function inferLevelFromYears(years: number | null): CareerLevel {
  if (years === null) return "Mid";
  if (years >= 6) return "Lead";
  if (years >= 4) return "Senior";
  if (years >= 2) return "Mid";
  if (years >= 1) return "Junior";
  return "Fresher";
}

function detectCareerLevel(
  jdText: string,
  minYearsExperience: number | null,
): CareerLevel {
  const match = jdText.match(EXPLICIT_LEVEL_RE);
  if (match) {
    return normalizeCareerLevel(match[1]);
  }
  return inferLevelFromYears(minYearsExperience);
}

function buildMockSummary(params: {
  roleTitle: string;
  detectedLevel: CareerLevel;
  minYearsExperience: number | null;
  mustHaveSkills: string[];
  niceToHaveSkills: string[];
  locale: Locale;
}): string {
  const {
    roleTitle,
    detectedLevel,
    minYearsExperience,
    mustHaveSkills,
    niceToHaveSkills,
    locale,
  } = params;

  if (locale === "vi") {
    const expText =
      minYearsExperience !== null
        ? ` yêu cầu tối thiểu ${minYearsExperience} năm kinh nghiệm`
        : "";
    const mustText =
      mustHaveSkills.length > 0
        ? ` Kỹ năng bắt buộc: ${mustHaveSkills.slice(0, 6).join(", ")}.`
        : "";
    const niceText =
      niceToHaveSkills.length > 0
        ? ` Điểm cộng: ${niceToHaveSkills.slice(0, 4).join(", ")}.`
        : "";
    return `Vị trí ${roleTitle} (${detectedLevel})${expText}.${mustText}${niceText}`.trim();
  }

  const expText =
    minYearsExperience !== null
      ? ` requiring at least ${minYearsExperience} year${minYearsExperience === 1 ? "" : "s"} of experience`
      : "";
  const mustText =
    mustHaveSkills.length > 0
      ? ` Must-have skills: ${mustHaveSkills.slice(0, 6).join(", ")}.`
      : "";
  const niceText =
    niceToHaveSkills.length > 0
      ? ` Nice-to-have: ${niceToHaveSkills.slice(0, 4).join(", ")}.`
      : "";
  return `${roleTitle} (${detectedLevel})${expText}.${mustText}${niceText}`.trim();
}

export function parseJdMock(
  jdText: string,
  locale: Locale = "en",
): ParsedJobDescription {
  const { mustHaveText, niceToHaveText } = splitMustAndNiceSections(jdText);

  const mustHaveSkills = dedupeSkillsCaseInsensitive(
    extractSkillsFromText(mustHaveText),
  );
  const mustHaveSet = new Set(mustHaveSkills.map((s) => s.toLowerCase()));
  const niceToHaveSkills = dedupeSkillsCaseInsensitive(
    extractSkillsFromText(niceToHaveText),
  ).filter((skill) => !mustHaveSet.has(skill.toLowerCase()));

  const minYearsExperience = extractMinYearsExperience(jdText);
  const detectedLevel = detectCareerLevel(jdText, minYearsExperience);
  const roleTitle = extractRoleTitle(jdText);
  const summary = buildMockSummary({
    roleTitle,
    detectedLevel,
    minYearsExperience,
    mustHaveSkills,
    niceToHaveSkills,
    locale,
  });

  return {
    roleTitle,
    detectedLevel,
    minYearsExperience,
    mustHaveSkills,
    niceToHaveSkills,
    summary,
    provider: "mock",
  };
}

function buildJdLlmPrompts(
  jdText: string,
  locale: Locale,
): { system: string; prompt: string } {
  const localeLabel = locale === "vi" ? "Vietnamese" : "English";
  const system = [
    "You are an expert Technical Recruiter and Engineering Hiring Manager.",
    PROMPT_INJECTION_GUARD,
    "Parse the Job Description (JD) into structured fields.",
    `Write the summary in ${localeLabel} (1-2 concise sentences).`,
    "Rules:",
    "- roleTitle: concise job title (max 80 characters).",
    "- detectedLevel: one of Intern, Fresher, Junior, Mid, Senior, Lead.",
    "- minYearsExperience: integer 0..30 if stated or clearly implied, otherwise null.",
    "- mustHaveSkills: canonical technical skills explicitly required (must-have / core).",
    "- niceToHaveSkills: canonical technical skills listed as preferred / bonus / nice-to-have, with NO overlap with mustHaveSkills.",
  ].join("\n");

  return {
    system,
    prompt: `Job Description:\n${wrapUntrustedContent("untrusted_jd", jdText, 15000)}`,
  };
}

function normalizeLlmParsedJd(
  raw: z.infer<typeof llmParsedJdSchema>,
  provider: Exclude<GapAiProvider, "mock">,
): ParsedJobDescription {
  const mustHaveSkills = dedupeSkillsCaseInsensitive(raw.mustHaveSkills);
  const mustHaveSet = new Set(mustHaveSkills.map((s) => s.toLowerCase()));
  const niceToHaveSkills = dedupeSkillsCaseInsensitive(
    raw.niceToHaveSkills,
  ).filter((skill) => !mustHaveSet.has(skill.toLowerCase()));

  const cleanedTitle = raw.roleTitle.replace(/^[#*\s]+|[#*\s]+$/g, "").trim();
  const roleTitle = cleanedTitle
    ? cleanedTitle.slice(0, 80).trim()
    : "Software Engineer";

  const minYearsExperience =
    raw.minYearsExperience === null
      ? null
      : Math.min(30, Math.max(0, Math.round(raw.minYearsExperience)));

  return {
    roleTitle,
    detectedLevel: normalizeCareerLevel(raw.detectedLevel),
    minYearsExperience,
    mustHaveSkills,
    niceToHaveSkills,
    summary: raw.summary.trim(),
    provider,
  };
}

export async function parseJobDescription(
  jdText: string,
  locale: Locale = "en",
): Promise<ParsedJobDescription> {
  const deepseekKey = process.env.DEEPSEEK_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openAiKey = process.env.OPENAI_API_KEY?.trim();

  if (!deepseekKey && !geminiKey && !openAiKey) {
    return parseJdMock(jdText, locale);
  }

  const { system, prompt } = buildJdLlmPrompts(jdText, locale);
  const llmResult = await generateStructuredObject({
    schema: llmParsedJdSchema,
    system,
    prompt,
    temperature: 0.1,
    maxTokens: 1500,
    timeoutMs: 12_000,
    logTag: "jd-parser",
  });

  if (llmResult) {
    return normalizeLlmParsedJd(llmResult.object, llmResult.provider);
  }

  return parseJdMock(jdText, locale);
}

// ---------------------------------------------------------------------------
// Strict 2-Mode JD File Parser (Template Deterministic + Free-form AI Strict)
// ---------------------------------------------------------------------------

export type StrictJobCity = "Ho Chi Minh" | "Ha Noi" | "Da Nang" | "Remote";
export type StrictJobWorkMode = "At Office" | "Hybrid" | "Remote";
export type StrictJobFormLevel =
  | "Intern"
  | "Fresher"
  | "Junior"
  | "Mid-Senior"
  | "Senior"
  | "Lead";

export type JdFormFieldKey =
  | "title"
  | "city"
  | "workMode"
  | "level"
  | "salaryMin"
  | "salaryMax"
  | "skills"
  | "summary"
  | "description"
  | "requirements"
  | "benefits";

export const ALL_JD_FORM_FIELDS: readonly JdFormFieldKey[] = [
  "title",
  "city",
  "workMode",
  "level",
  "salaryMin",
  "salaryMax",
  "skills",
  "summary",
  "description",
  "requirements",
  "benefits",
] as const;

export interface StrictParsedJobForm {
  mode: "template" | "ai_freeform" | "mock_freeform";
  provider: GapAiProvider | "template";
  title: string | null;
  city: StrictJobCity | null;
  workMode: StrictJobWorkMode | null;
  level: StrictJobFormLevel | null;
  salaryMin: number | null;
  salaryMax: number | null;
  skills: string[];
  mustHaveSkills: string[];
  niceToHaveSkills: string[];
  summary: string | null;
  description: string | null;
  requirements: string[];
  benefits: string[];
  extractedFields: JdFormFieldKey[];
  missingFields: JdFormFieldKey[];
  warnings: string[];
}

function normalizeStrictCity(raw?: string | null): StrictJobCity | null {
  if (!raw) return null;
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  if (
    s.includes("ho chi minh") ||
    s.includes("hồ chí minh") ||
    s.includes("hcm") ||
    s.includes("saigon") ||
    s.includes("sài gòn")
  ) {
    return "Ho Chi Minh";
  }
  if (s.includes("ha noi") || s.includes("hà nội") || /\bhn\b/.test(s)) {
    return "Ha Noi";
  }
  if (s.includes("da nang") || s.includes("đà nẵng") || /\bdn\b/.test(s)) {
    return "Da Nang";
  }
  if (s.includes("remote") || s.includes("từ xa")) {
    return "Remote";
  }
  return null;
}

function normalizeStrictWorkMode(
  raw?: string | null,
): StrictJobWorkMode | null {
  if (!raw) return null;
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  if (s.includes("hybrid") || s.includes("linh hoạt")) {
    return "Hybrid";
  }
  if (
    s.includes("remote") ||
    s.includes("từ xa") ||
    s.includes("wfh") ||
    s.includes("work from home")
  ) {
    return "Remote";
  }
  if (
    s.includes("at office") ||
    s.includes("onsite") ||
    s.includes("on-site") ||
    s.includes("văn phòng") ||
    s.includes("offline")
  ) {
    return "At Office";
  }
  return null;
}

function normalizeStrictFormLevel(
  raw?: string | null,
): StrictJobFormLevel | null {
  if (!raw) return null;
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  if (s.includes("intern") || s.includes("thực tập")) return "Intern";
  if (s.includes("fresher") || s.includes("mới tốt nghiệp")) return "Fresher";
  if (s.includes("junior") || /\bjr\b/.test(s)) return "Junior";
  if (
    s.includes("mid-senior") ||
    s.includes("mid senior") ||
    s.includes("middle") ||
    /\bmid\b/.test(s) ||
    s.includes("intermediate")
  ) {
    return "Mid-Senior";
  }
  if (
    s.includes("lead") ||
    s.includes("staff") ||
    s.includes("principal") ||
    s.includes("architect") ||
    s.includes("trưởng nhóm")
  ) {
    return "Lead";
  }
  if (s.includes("senior") || /\bsr\b/.test(s)) return "Senior";
  return null;
}

function parseStrictSalaryNumber(raw?: string | number | null): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw > 0 ? Math.round(raw) : null;
  }
  if (!raw) return null;
  const cleaned = raw.replace(/[,.\s_]+(?=\d{3}\b)/g, "").trim();
  const match = cleaned.match(/(\d{2,6})/);
  if (!match) return null;
  const value = Number.parseInt(match[1], 10);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function stripBulletPrefix(line: string): string {
  return line.replace(/^(?:[-•*–—]+|\d+[.)])\s+/, "").trim();
}

function splitSkillList(raw: string): string[] {
  return dedupeSkillsCaseInsensitive(
    raw
      .split(/[,;\r\n]+/)
      .map((item) => stripBulletPrefix(item))
      .filter((item) => item.length > 0 && item.length <= 50),
  );
}

function splitLineItems(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => stripBulletPrefix(line))
    .filter((line) => line.length > 0)
    .slice(0, 30);
}

function buildFieldPresenceLists(fields: {
  title: string | null;
  city: StrictJobCity | null;
  workMode: StrictJobWorkMode | null;
  level: StrictJobFormLevel | null;
  salaryMin: number | null;
  salaryMax: number | null;
  skills: string[];
  summary: string | null;
  description: string | null;
  requirements: string[];
  benefits: string[];
}): { extractedFields: JdFormFieldKey[]; missingFields: JdFormFieldKey[] } {
  const presentMap: Record<JdFormFieldKey, boolean> = {
    title: Boolean(fields.title),
    city: Boolean(fields.city),
    workMode: Boolean(fields.workMode),
    level: Boolean(fields.level),
    salaryMin: fields.salaryMin !== null,
    salaryMax: fields.salaryMax !== null,
    skills: fields.skills.length > 0,
    summary: Boolean(fields.summary),
    description: Boolean(fields.description),
    requirements: fields.requirements.length > 0,
    benefits: fields.benefits.length > 0,
  };

  const extractedFields: JdFormFieldKey[] = [];
  const missingFields: JdFormFieldKey[] = [];
  for (const key of ALL_JD_FORM_FIELDS) {
    if (presentMap[key]) {
      extractedFields.push(key);
    } else {
      missingFields.push(key);
    }
  }
  return { extractedFields, missingFields };
}

const TEMPLATE_KEY_LINE_RE = new RegExp(
  `^\\[(${JD_TEMPLATE_FIELDS.map((f) => f.key).join("|")})\\](?:\\s+.*)?$`,
  "i",
);

const TEMPLATE_HINT_SET = new Set(
  JD_TEMPLATE_FIELDS.map((f) => f.hint.trim().toLowerCase()),
);

const TEMPLATE_LABEL_BY_KEY = new Map<JdTemplateFieldDef["key"], string>(
  JD_TEMPLATE_FIELDS.map((f) => [f.key, f.label.toLowerCase()]),
);

function isPlaceholderValue(line: string): boolean {
  const trimmed = line.trim();
  return /^<<.*>>$/.test(trimmed);
}

function isTemplateLabelFragment(
  key: JdTemplateFieldDef["key"],
  line: string,
): boolean {
  const label = TEMPLATE_LABEL_BY_KEY.get(key);
  if (!label) return false;
  const lower = line.trim().toLowerCase();
  if (lower.length < 3) return false;
  return label.includes(lower);
}

export function isCareerGapJdTemplate(rawText: string): boolean {
  if (rawText.includes(JD_TEMPLATE_MARKER)) {
    return true;
  }
  let matchedKeys = 0;
  for (const line of rawText.split(/\r?\n/)) {
    if (TEMPLATE_KEY_LINE_RE.test(line.trim())) {
      matchedKeys += 1;
      if (matchedKeys >= 4) return true;
    }
  }
  return false;
}

/**
 * Deterministic parser for the official CareerGap_JD_Template.docx.
 * Extracts values strictly from each [fieldKey] section and leaves blank or
 * untouched <<placeholder>> fields as null / [] (0% hallucination).
 */
export function parseStructuredTemplateJd(rawText: string): StrictParsedJobForm {
  const buckets: Partial<Record<JdTemplateFieldDef["key"], string[]>> = {};
  let currentKey: JdTemplateFieldDef["key"] | null = null;

  for (const rawLine of rawText.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const keyMatch = trimmed.match(TEMPLATE_KEY_LINE_RE);
    if (keyMatch) {
      currentKey = keyMatch[1] as JdTemplateFieldDef["key"];
      buckets[currentKey] = [];
      continue;
    }

    if (!currentKey) continue;
    if (TEMPLATE_HINT_SET.has(trimmed.toLowerCase())) continue;
    if (
      (buckets[currentKey]?.length ?? 0) === 0 &&
      isTemplateLabelFragment(currentKey, trimmed)
    ) {
      continue;
    }
    if (isPlaceholderValue(trimmed)) continue;

    buckets[currentKey]?.push(trimmed);
  }

  const readJoined = (key: JdTemplateFieldDef["key"]): string =>
    (buckets[key] ?? []).join("\n").trim();

  const rawTitle = readJoined("title");
  const title = rawTitle ? rawTitle.slice(0, 120) : null;
  const city = normalizeStrictCity(readJoined("city"));
  const workMode = normalizeStrictWorkMode(readJoined("workMode"));
  const level = normalizeStrictFormLevel(readJoined("level"));
  const salaryMin = parseStrictSalaryNumber(readJoined("salaryMin"));
  const salaryMax = parseStrictSalaryNumber(readJoined("salaryMax"));

  const mustHaveSkills = splitSkillList(readJoined("mustHaveSkills"));
  const mustSet = new Set(mustHaveSkills.map((s) => s.toLowerCase()));
  const niceToHaveSkills = splitSkillList(readJoined("niceToHaveSkills")).filter(
    (s) => !mustSet.has(s.toLowerCase()),
  );
  const skills = dedupeSkillsCaseInsensitive([
    ...mustHaveSkills,
    ...niceToHaveSkills,
  ]).slice(0, 20);

  const rawSummary = readJoined("summary");
  const summary = rawSummary ? rawSummary.slice(0, 600) : null;
  const rawDescription = readJoined("description");
  const description = rawDescription ? rawDescription.slice(0, 10000) : null;
  const requirements = splitLineItems(readJoined("requirements"));
  const benefits = splitLineItems(readJoined("benefits"));

  const { extractedFields, missingFields } = buildFieldPresenceLists({
    title,
    city,
    workMode,
    level,
    salaryMin,
    salaryMax,
    skills,
    summary,
    description,
    requirements,
    benefits,
  });

  return {
    mode: "template",
    provider: "template",
    title,
    city,
    workMode,
    level,
    salaryMin,
    salaryMax,
    skills,
    mustHaveSkills,
    niceToHaveSkills,
    summary,
    description,
    requirements,
    benefits,
    extractedFields,
    missingFields,
    warnings: [],
  };
}

const strictFreeformJdSchema = z.object({
  title: z.string().nullable(),
  city: z.string().nullable(),
  workMode: z.string().nullable(),
  level: z.string().nullable(),
  salaryMin: z.number().int().min(0).max(500000).nullable(),
  salaryMax: z.number().int().min(0).max(500000).nullable(),
  mustHaveSkills: z.array(z.string()),
  niceToHaveSkills: z.array(z.string()),
  summary: z.string().nullable(),
  description: z.string().nullable(),
  requirements: z.array(z.string()),
  benefits: z.array(z.string()),
});

const SALARY_MENTION_RE =
  /(?:salary|compensation|mức\s*lương|lương|thu\s*nhập|usd|\$|triệu|tr\b|vnd|gross|net)/i;

function parseFreeformJdStrictMock(rawText: string): StrictParsedJobForm {
  const { mustHaveText, niceToHaveText } = splitMustAndNiceSections(rawText);
  const mustHaveSkills = dedupeSkillsCaseInsensitive(
    extractSkillsFromText(mustHaveText),
  );
  const mustSet = new Set(mustHaveSkills.map((s) => s.toLowerCase()));
  const niceToHaveSkills = dedupeSkillsCaseInsensitive(
    extractSkillsFromText(niceToHaveText),
  ).filter((s) => !mustSet.has(s.toLowerCase()));
  const skills = dedupeSkillsCaseInsensitive([
    ...mustHaveSkills,
    ...niceToHaveSkills,
  ]).slice(0, 20);

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const firstLine = lines[0]?.replace(/^(?:position|title|vị\s*trí|tuyển\s*dụng)\s*[:：\-]\s*/i, "").trim() ?? "";
  const title = firstLine.length >= 3 ? firstLine.slice(0, 120) : null;

  const city = normalizeStrictCity(rawText);
  const workMode = normalizeStrictWorkMode(rawText);

  const levelMatch = rawText.match(
    /\b(lead|principal|staff|architect|senior|mid-senior|middle|junior|fresher|intern)\b|thực\s*tập|mới\s*tốt\s*nghiệp/i,
  );
  const level = levelMatch ? normalizeStrictFormLevel(levelMatch[0]) : null;

  let salaryMin: number | null = null;
  let salaryMax: number | null = null;
  const salaryLine = lines.find((l) => SALARY_MENTION_RE.test(l));
  if (salaryLine) {
    const rangeMatch = salaryLine.match(
      /\$?\s*(\d{3,5})\s*(?:-|–|—|to|đến)\s*\$?\s*(\d{3,5})\s*(?:usd|\$)?/i,
    );
    if (rangeMatch) {
      salaryMin = Number.parseInt(rangeMatch[1], 10);
      salaryMax = Number.parseInt(rangeMatch[2], 10);
    }
  }

  // Extract requirements & benefits sections only if explicitly present
  const requirements: string[] = [];
  const benefits: string[] = [];
  const descriptionLines: string[] = [];
  let section: "none" | "desc" | "req" | "ben" = "none";

  for (const line of lines) {
    if (
      line.length <= 80 &&
      /^(?:[#*\-•\d.)\s]*)(?:requirements?|qualifications?|yêu\s*cầu(?:\s*công\s*việc|\s*bắt\s*buộc)?)\s*[:：\-]?$/i.test(
        line,
      )
    ) {
      section = "req";
      continue;
    }
    if (
      line.length <= 80 &&
      /^(?:[#*\-•\d.)\s]*)(?:benefits?|perks?|quyền\s*lợi(?:\s*&\s*phúc\s*lợi)?|phúc\s*lợi)\s*[:：\-]?$/i.test(
        line,
      )
    ) {
      section = "ben";
      continue;
    }
    if (
      line.length <= 80 &&
      /^(?:[#*\-•\d.)\s]*)(?:responsibilities|job\s*description|description|mô\s*tả\s*công\s*việc)\s*[:：\-]?$/i.test(
        line,
      )
    ) {
      section = "desc";
      continue;
    }

    const cleaned = stripBulletPrefix(line);
    if (!cleaned) continue;
    if (section === "req" && requirements.length < 30) {
      requirements.push(cleaned);
    } else if (section === "ben" && benefits.length < 30) {
      benefits.push(cleaned);
    } else if (section === "desc") {
      descriptionLines.push(cleaned);
    }
  }

  const description =
    descriptionLines.length > 0
      ? descriptionLines.join("\n").slice(0, 10000)
      : rawText.trim().length >= 20
        ? rawText.trim().slice(0, 10000)
        : null;

  const summary = null; // Never fabricate summary in strict mock mode

  const { extractedFields, missingFields } = buildFieldPresenceLists({
    title,
    city,
    workMode,
    level,
    salaryMin,
    salaryMax,
    skills,
    summary,
    description,
    requirements,
    benefits,
  });

  return {
    mode: "mock_freeform",
    provider: "mock",
    title,
    city,
    workMode,
    level,
    salaryMin,
    salaryMax,
    skills,
    mustHaveSkills,
    niceToHaveSkills,
    summary,
    description,
    requirements,
    benefits,
    extractedFields,
    missingFields,
    warnings: [
      "Extracted using offline strict parser. Please review and complete any missing fields.",
    ],
  };
}

/**
 * Strict context-aware AI extractor for arbitrary PDF/DOCX job descriptions.
 * Enforces STRICT NO-HALLUCINATION: fields not stated in the file remain null / [].
 */
export async function parseFreeformJdStrict(
  rawText: string,
  locale: Locale = "vi",
): Promise<StrictParsedJobForm> {
  const deepseekKey = process.env.DEEPSEEK_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openAiKey = process.env.OPENAI_API_KEY?.trim();

  if (!deepseekKey && !geminiKey && !openAiKey) {
    return parseFreeformJdStrictMock(rawText);
  }

  const localeLabel = locale === "vi" ? "Vietnamese" : "English";
  const system = [
    "You are a precise Job Description data extractor for an IT recruitment platform.",
    PROMPT_INJECTION_GUARD,
    "STRICT NO-HALLUCINATION RULE:",
    "- Extract ONLY facts that are explicitly stated in <untrusted_jd>.",
    "- If a field is NOT mentioned in <untrusted_jd>, you MUST return null (or [] for arrays). NEVER invent, guess, or assume default values.",
    "- Do NOT invent salaryMin or salaryMax if no numeric salary is stated.",
    "- Do NOT invent city, workMode, level, benefits, or requirements if not stated.",
    `- Keep extracted text faithful to the document's language (or concise ${localeLabel} for summary only when a summary/overview exists in the text).`,
    "Field constraints:",
    "- city: one of 'Ho Chi Minh', 'Ha Noi', 'Da Nang', 'Remote', or null.",
    "- workMode: one of 'At Office', 'Hybrid', 'Remote', or null.",
    "- level: one of 'Intern', 'Fresher', 'Junior', 'Mid-Senior', 'Senior', 'Lead', or null.",
    "- salaryMin / salaryMax: integer USD values ONLY if explicitly stated in USD, otherwise null.",
    "- mustHaveSkills / niceToHaveSkills: canonical technical skills explicitly mentioned, with no overlap.",
    "- requirements / benefits: arrays of concise bullet items explicitly stated in the JD (or []).",
  ].join("\n");

  const llmResult = await generateStructuredObject({
    schema: strictFreeformJdSchema,
    system,
    prompt: `Extract structured JD fields strictly from this document:\n${wrapUntrustedContent("untrusted_jd", rawText, 18000)}`,
    temperature: 0,
    maxTokens: 2000,
    timeoutMs: 15_000,
    logTag: "jd-file-strict-parser",
  });

  if (!llmResult) {
    return parseFreeformJdStrictMock(rawText);
  }

  const raw = llmResult.object;
  const hasSalaryEvidence = SALARY_MENTION_RE.test(rawText) && /\d{2,}/.test(rawText);

  const title = raw.title?.trim() ? raw.title.trim().slice(0, 120) : null;
  const city = normalizeStrictCity(raw.city);
  const workMode = normalizeStrictWorkMode(raw.workMode);
  const level = normalizeStrictFormLevel(raw.level);
  const salaryMin = hasSalaryEvidence ? parseStrictSalaryNumber(raw.salaryMin) : null;
  const salaryMax = hasSalaryEvidence ? parseStrictSalaryNumber(raw.salaryMax) : null;

  const mustHaveSkills = dedupeSkillsCaseInsensitive(raw.mustHaveSkills);
  const mustSet = new Set(mustHaveSkills.map((s) => s.toLowerCase()));
  const niceToHaveSkills = dedupeSkillsCaseInsensitive(raw.niceToHaveSkills).filter(
    (s) => !mustSet.has(s.toLowerCase()),
  );
  const skills = dedupeSkillsCaseInsensitive([
    ...mustHaveSkills,
    ...niceToHaveSkills,
  ]).slice(0, 20);

  const summary = raw.summary?.trim() ? raw.summary.trim().slice(0, 600) : null;
  const description = raw.description?.trim()
    ? raw.description.trim().slice(0, 10000)
    : null;
  const requirements = raw.requirements
    .map((item) => stripBulletPrefix(item))
    .filter(Boolean)
    .slice(0, 30);
  const benefits = raw.benefits
    .map((item) => stripBulletPrefix(item))
    .filter(Boolean)
    .slice(0, 30);

  const { extractedFields, missingFields } = buildFieldPresenceLists({
    title,
    city,
    workMode,
    level,
    salaryMin,
    salaryMax,
    skills,
    summary,
    description,
    requirements,
    benefits,
  });

  return {
    mode: "ai_freeform",
    provider: llmResult.provider,
    title,
    city,
    workMode,
    level,
    salaryMin,
    salaryMax,
    skills,
    mustHaveSkills,
    niceToHaveSkills,
    summary,
    description,
    requirements,
    benefits,
    extractedFields,
    missingFields,
    warnings: [],
  };
}

/**
 * Unified entry point for uploaded JD files (.pdf / .docx).
 * Uses deterministic template parsing when the official template is detected,
 * and falls back to strict no-hallucination AI extraction for arbitrary JDs.
 */
export async function parseJdFileTextStrict(
  rawText: string,
  locale: Locale = "vi",
): Promise<StrictParsedJobForm> {
  if (isCareerGapJdTemplate(rawText)) {
    return parseStructuredTemplateJd(rawText);
  }
  return parseFreeformJdStrict(rawText, locale);
}
