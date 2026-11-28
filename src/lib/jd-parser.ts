import { generateObject } from "ai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { z } from "zod";
import { extractSkillsFromText, type GapAiProvider } from "@/lib/gap-analyzer";
import type { Locale } from "@/lib/i18n";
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

function buildJdLlmPrompt(jdText: string, locale: Locale): string {
  const localeLabel = locale === "vi" ? "Vietnamese" : "English";
  return [
    "You are an expert Technical Recruiter and Engineering Hiring Manager.",
    "Parse the following Job Description (JD) into structured fields.",
    `Write the summary in ${localeLabel} (1-2 concise sentences).`,
    "Rules:",
    "- roleTitle: concise job title (max 80 characters).",
    "- detectedLevel: one of Intern, Fresher, Junior, Mid, Senior, Lead.",
    "- minYearsExperience: integer 0..30 if stated or clearly implied, otherwise null.",
    "- mustHaveSkills: canonical technical skills explicitly required (must-have / core).",
    "- niceToHaveSkills: canonical technical skills listed as preferred / bonus / nice-to-have, with NO overlap with mustHaveSkills.",
    `Job Description:\n${jdText.trim()}`,
  ].join("\n\n");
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

  const prompt = buildJdLlmPrompt(jdText, locale);

  if (deepseekKey) {
    try {
      const deepseek = createOpenAI({
        apiKey: deepseekKey,
        baseURL:
          process.env.DEEPSEEK_BASE_URL?.trim() || "https://api.deepseek.com",
        compatibility: "compatible",
      });
      const modelName = process.env.DEEPSEEK_MODEL?.trim() || "deepseek-chat";
      const { object } = await generateObject({
        model: deepseek(modelName),
        mode: "json",
        schema: llmParsedJdSchema,
        prompt,
        maxRetries: 0,
      });

      return normalizeLlmParsedJd(object, "deepseek");
    } catch {
      // Fall through to Gemini/OpenAI if configured, otherwise mock fallback
    }
  }

  if (geminiKey) {
    try {
      const google = createGoogleGenerativeAI({ apiKey: geminiKey });
      const { object } = await generateObject({
        model: google("gemini-2.0-flash"),
        schema: llmParsedJdSchema,
        prompt,
        maxRetries: 0,
      });

      return normalizeLlmParsedJd(object, "gemini");
    } catch {
      // Fall through to OpenAI if configured, otherwise mock fallback
    }
  }

  if (openAiKey) {
    try {
      const openai = createOpenAI({ apiKey: openAiKey });
      const { object } = await generateObject({
        model: openai("gpt-4o-mini"),
        schema: llmParsedJdSchema,
        prompt,
        maxRetries: 0,
      });

      return normalizeLlmParsedJd(object, "openai");
    } catch {
      // Fall back cleanly to deterministic mock parser
    }
  }

  return parseJdMock(jdText, locale);
}
