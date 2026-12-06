import { z } from "zod";
import {
  formatParsedCvForPrompt,
  parseCvMock,
  type ParsedCvProfile,
} from "@/lib/cv-parser";
import {
  extractSkillsFromText,
  hasPositiveSkillInText,
  isQuoteGroundedInCv,
  type GapAiProvider,
} from "@/lib/gap-analyzer";
import type { Locale } from "@/lib/i18n";
import {
  generateStructuredObject,
  PROMPT_INJECTION_GUARD,
  redactPiiForLlm,
  wrapUntrustedContent,
} from "@/lib/llm-client";
import {
  formatRubricForPrompt,
  getRubricRequiredLevel,
  loadSkillRubric,
  normalizeCareerLevel,
  resolveRoleFamily,
  type LoadedSkillRubric,
} from "@/lib/rubric";
import {
  computeDeterministicScore,
  type SkillAssessment,
} from "@/lib/scoring-engine";

export const MAX_SCREENING_BATCH_SIZE = 5;

export type ScreeningRecommendation = "strong_fit" | "potential" | "weak_fit";

export interface RecruiterScreeningResult {
  matchScore: number;
  matchedSkills: string[];
  weakSkills: string[];
  missingSkills: string[];
  skillAssessments: SkillAssessment[];
  summary: string;
  recommendation: ScreeningRecommendation;
  provider: GapAiProvider;
  locale?: Locale;
}

export interface InterviewQuestionItem {
  skill: string;
  difficulty: "Core" | "Deep-Dive" | "Scenario";
  question: string;
  whatToLookFor: string;
}

const llmSkillAssessmentSchema = z.object({
  skill: z.string(),
  category: z.enum(["must_have", "nice_to_have"]).default("must_have"),
  requiredLevel: z.number().int().min(1).max(5),
  candidateLevel: z.number().int().min(0).max(5),
  evidenceQuote: z.string().nullable(),
  estimatedGapHours: z.number().int().min(0).max(60),
});

const llmRecruiterScreeningSchema = z.object({
  skillAssessments: z.array(llmSkillAssessmentSchema).min(1),
  summary: z.string(),
});

const interviewQuestionsSchema = z.object({
  questions: z
    .array(
      z.object({
        skill: z.string(),
        difficulty: z.enum(["Core", "Deep-Dive", "Scenario"]),
        question: z.string(),
        whatToLookFor: z.string(),
      }),
    )
    .min(3)
    .max(5),
});

const WEAK_QUALIFIER_REGEX =
  /(?<![A-Za-z0-9])(basic|beginner|learning|familiar|novice|introductory|entry[- ]level|cơ bản|đang học|mới học|làm quen)(?![A-Za-z0-9])/i;
const STRONG_QUALIFIER_REGEX =
  /(?<![A-Za-z0-9])(experienced|strong|proficient|expert|mastery|advanced|senior|lead|solid|production|chuyên sâu|thành thạo|vững)(?![A-Za-z0-9])/i;
const PRODUCTION_CONTEXT_REGEX =
  /(?<![A-Za-z0-9])(?:\d+\+?\s*(?:years?|yrs?|năm)|enterprise|production|architecture|microservices|scale|distributed|optimization|indexing|hardening)(?![A-Za-z0-9])/i;
const POSTFIX_WEAK_REGEX =
  /^\s*(?:\(|\[|-|–|:)?\s*(?:basic|beginner|learning|familiar|novice|entry[- ]level|cơ bản|đang học|mới học|làm quen)(?![A-Za-z0-9])/i;

const SKILL_ALIAS_PATTERNS: Record<string, RegExp> = {
  kubernetes: /(?<![A-Za-z0-9])(?:kubernetes|k8s)(?![A-Za-z0-9])/i,
  postgresql: /(?<![A-Za-z0-9])postgres(?:ql)?(?![A-Za-z0-9])/i,
  ".net": /(?<![A-Za-z0-9])(?:\.net|asp\.net|dotnet)(?![A-Za-z0-9])/i,
  "c#": /(?<![A-Za-z0-9])c#(?![A-Za-z0-9+#])|(?<![A-Za-z0-9])csharp(?![A-Za-z0-9])/i,
  "c++": /(?<![A-Za-z0-9])c\+\+(?:11|14|17|20|23)?(?![A-Za-z0-9+#])/i,
  "ci/cd": /(?<![A-Za-z0-9])ci\s*\/\s*cd(?![A-Za-z0-9])/i,
  "rest api": /(?<![A-Za-z0-9])rest(?:ful)?\s+apis?(?![A-Za-z0-9])/i,
  "tailwind css": /(?<![A-Za-z0-9])tailwind(?:\s*css)?(?![A-Za-z0-9])/i,
  ai: /(?<![A-Za-z0-9])(?:ai|genai|llm)(?![A-Za-z0-9])/i,
  gcp: /(?<![A-Za-z0-9])(?:gcp|google\s+cloud)(?![A-Za-z0-9])/i,
  react: /(?<![A-Za-z0-9])react(?:\.?js)?(?![A-Za-z0-9])/i,
  "next.js": /(?<![A-Za-z0-9])next\.?js(?![A-Za-z0-9])/i,
  "node.js": /(?<![A-Za-z0-9])node\.?js(?![A-Za-z0-9])/i,
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildSkillRegex(skill: string): RegExp {
  const alias = SKILL_ALIAS_PATTERNS[skill.trim().toLowerCase()];
  if (alias) return alias;
  return new RegExp(
    `(?<![A-Za-z0-9])${escapeRegExp(skill.trim())}(?![A-Za-z0-9])`,
    "i",
  );
}

function hasSkillEvidence(
  skill: string,
  cvText: string,
  parsedCvSkills: string[],
): boolean {
  const lower = skill.trim().toLowerCase();
  if (!lower) return false;
  if (parsedCvSkills.some((s) => s.trim().toLowerCase() === lower)) {
    return true;
  }
  return hasPositiveSkillInText(skill, cvText);
}

function extractEvidenceClause(
  skill: string,
  cvText: string,
  locale: Locale,
): string | null {
  const regex = buildSkillRegex(skill);
  const segments = cvText
    .split(/[\n.!?;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const segment of segments) {
    if (regex.test(segment)) {
      return segment.slice(0, 180);
    }
  }
  return locale === "vi"
    ? `CV có đề cập kỹ năng ${skill}.`
    : `CV references ${skill}.`;
}

function isSkillWeakInCv(skill: string, cvText: string): boolean {
  const regex = buildSkillRegex(skill);
  const match = regex.exec(cvText);
  if (!match) return false;

  const start = Math.max(0, match.index - 45);
  const end = Math.min(cvText.length, match.index + match[0].length + 45);
  const windowText = cvText.slice(start, end);
  const afterText = cvText.slice(
    match.index + match[0].length,
    Math.min(cvText.length, match.index + match[0].length + 45),
  );

  if (POSTFIX_WEAK_REGEX.test(afterText)) return true;
  if (WEAK_QUALIFIER_REGEX.test(windowText) && !STRONG_QUALIFIER_REGEX.test(windowText)) {
    return true;
  }
  return false;
}

function deduplicateSkills(skills: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of skills) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

export function deriveRecommendation(matchScore: number): ScreeningRecommendation {
  if (matchScore >= 75) return "strong_fit";
  if (matchScore >= 50) return "potential";
  return "weak_fit";
}

function formatRecommendationLabel(
  recommendation: ScreeningRecommendation,
  locale: Locale,
): string {
  if (locale === "vi") {
    if (recommendation === "strong_fit") return "Rất phù hợp";
    if (recommendation === "potential") return "Tiềm năng";
    return "Chưa phù hợp";
  }
  if (recommendation === "strong_fit") return "Strong Fit";
  if (recommendation === "potential") return "Potential";
  return "Weak Fit";
}

function buildRecruiterScreeningPrompts(input: {
  cvText: string;
  parsedCv: ParsedCvProfile;
  targetRole: string;
  jobLevel?: string;
  effectiveRequired: string[];
  rubric: LoadedSkillRubric;
  jobDescription?: string;
  locale: Locale;
}): { system: string; prompt: string } {
  const localeLabel = input.locale === "vi" ? "Vietnamese" : "English";

  const system = [
    "You are an experienced Technical Hiring Manager evaluating a candidate's CV for an open engineering role.",
    PROMPT_INJECTION_GUARD,
    `Write the summary in ${localeLabel} from a Technical Hiring Manager perspective: concise hiring fit assessment covering verified strengths, key skill gaps/risks, and interview focus. Do NOT mention or generate any learning roadmap or study plan.`,
    "Instructions:",
    "- Evaluate ONLY the required skills listed in Required Job Skills inside skillAssessments on a 1-5 scale (requiredLevel 1..5, candidateLevel 0..5 where 0 = absent, 1..2 = basic/weak, 3..5 = solid/advanced). Do NOT add extra skills.",
    `- Score each skill strictly against the SkillRubric expectations for ${input.rubric.level} (${input.rubric.roleFamily}).`,
    "- Quote verbatim CV evidence in evidenceQuote (or null if absent from the CV).",
    "- Estimate estimatedGapHours (0..60, 0 when candidateLevel >= requiredLevel) and classify category as must_have or nice_to_have.",
    "- Do NOT compute an overall matchScore — the backend computes it deterministically from skillAssessments.",
  ].join("\n");

  const prompt = [
    `Assess the candidate's hiring fit for: "${input.targetRole}"${input.jobLevel ? ` (${input.jobLevel})` : ""}.`,
    formatRubricForPrompt(input.rubric, input.locale),
    `Required Job Skills: ${JSON.stringify(input.effectiveRequired)}`,
    input.jobDescription
      ? `Job Description:\n${wrapUntrustedContent("untrusted_jd", input.jobDescription, 15000)}`
      : "",
    `Structured Parsed CV Profile:\n${redactPiiForLlm(formatParsedCvForPrompt(input.parsedCv))}`,
    input.cvText.trim()
      ? `Candidate CV Text:\n${wrapUntrustedContent("untrusted_cv", redactPiiForLlm(input.cvText), 20000)}`
      : "Candidate CV Text:\n(none provided)",
  ]
    .filter(Boolean)
    .join("\n\n");

  return { system, prompt };
}

function screenCandidateMock(input: {
  cvText: string;
  parsedCv: ParsedCvProfile;
  targetRole: string;
  effectiveRequired: string[];
  rubric: LoadedSkillRubric;
  jobLevel?: string;
  locale: Locale;
}): RecruiterScreeningResult {
  const normalizedLevel = normalizeCareerLevel(input.jobLevel);
  const assessments: SkillAssessment[] = input.effectiveRequired.map((reqSkill) => {
    const requiredLevel = getRubricRequiredLevel(
      input.rubric,
      reqSkill,
      normalizedLevel,
    );

    if (!hasSkillEvidence(reqSkill, input.cvText, input.parsedCv.skills)) {
      return {
        skill: reqSkill,
        category: "must_have",
        requiredLevel,
        candidateLevel: 0,
        evidenceQuote: null,
        estimatedGapHours: requiredLevel * 6,
      };
    }

    if (isSkillWeakInCv(reqSkill, input.cvText)) {
      const candidateLevel = Math.max(1, requiredLevel - 2);
      return {
        skill: reqSkill,
        category: "must_have",
        requiredLevel,
        candidateLevel,
        evidenceQuote: extractEvidenceClause(reqSkill, input.cvText, input.locale),
        estimatedGapHours: (requiredLevel - candidateLevel) * 6,
      };
    }

    const skillRegex = buildSkillRegex(reqSkill);
    const hasLocalProductionContext = input.cvText
      .split(/(?:\.(?=\s|$)|[!?;\n\r•]+)/)
      .some(
        (clause) =>
          skillRegex.test(clause) &&
          (STRONG_QUALIFIER_REGEX.test(clause) ||
            PRODUCTION_CONTEXT_REGEX.test(clause)),
      );
    const candidateLevel =
      requiredLevel <= 3 || hasLocalProductionContext
        ? requiredLevel
        : 3;

    return {
      skill: reqSkill,
      category: "must_have",
      requiredLevel,
      candidateLevel,
      evidenceQuote: extractEvidenceClause(reqSkill, input.cvText, input.locale),
      estimatedGapHours:
        candidateLevel >= requiredLevel ? 0 : (requiredLevel - candidateLevel) * 6,
    };
  });

  const scored = computeDeterministicScore(assessments);
  const recommendation = deriveRecommendation(scored.matchScore);
  const recLabel = formatRecommendationLabel(recommendation, input.locale);

  const summary =
    input.locale === "vi"
      ? `Đánh giá tuyển dụng (${recLabel} — ${scored.matchScore}%): Ứng viên đáp ứng ${scored.matchedSkills.length}/${input.effectiveRequired.length} kỹ năng yêu cầu cho vị trí ${input.targetRole}${scored.matchedSkills.length > 0 ? ` (${scored.matchedSkills.join(", ")})` : ""}${scored.weakSkills.length > 0 ? `; cần kiểm tra thêm chiều sâu thực tế ở ${scored.weakSkills.join(", ")}` : ""}${scored.missingSkills.length > 0 ? `; chưa có bằng chứng về ${scored.missingSkills.join(", ")}` : ""}.`
      : `Hiring assessment (${recLabel} — ${scored.matchScore}%): Candidate satisfies ${scored.matchedSkills.length}/${input.effectiveRequired.length} required skills for ${input.targetRole}${scored.matchedSkills.length > 0 ? ` (${scored.matchedSkills.join(", ")})` : ""}${scored.weakSkills.length > 0 ? `; probe production depth on ${scored.weakSkills.join(", ")}` : ""}${scored.missingSkills.length > 0 ? `; no CV evidence for ${scored.missingSkills.join(", ")}` : ""}.`;

  return {
    matchScore: scored.matchScore,
    matchedSkills: scored.matchedSkills,
    weakSkills: scored.weakSkills,
    missingSkills: scored.missingSkills,
    skillAssessments: scored.skillAssessments,
    summary,
    recommendation,
    provider: "mock",
    locale: input.locale,
  };
}

export async function screenCandidateForJob(input: {
  cvText: string;
  targetRole: string;
  jobLevel?: string;
  requiredSkills: string[];
  jobDescription?: string;
  locale?: Locale;
}): Promise<RecruiterScreeningResult> {
  const locale = input.locale ?? "en";
  const parsedCv = parseCvMock(input.cvText, locale);
  const level = normalizeCareerLevel(input.jobLevel);
  const roleFamily = resolveRoleFamily(input.targetRole, input.requiredSkills);
  const rubric = await loadSkillRubric(roleFamily, level);

  const dedupedRequired = deduplicateSkills(input.requiredSkills);
  const effectiveRequired =
    dedupedRequired.length > 0
      ? dedupedRequired
      : deduplicateSkills(
          extractSkillsFromText(input.jobDescription ?? ""),
        );
  const finalRequired =
    effectiveRequired.length > 0 ? effectiveRequired : [input.targetRole];

  const { system, prompt } = buildRecruiterScreeningPrompts({
    cvText: input.cvText,
    parsedCv,
    targetRole: input.targetRole,
    jobLevel: input.jobLevel,
    effectiveRequired: finalRequired,
    rubric,
    jobDescription: input.jobDescription,
    locale,
  });

  const llmResult = await generateStructuredObject({
    schema: llmRecruiterScreeningSchema,
    system,
    prompt,
    temperature: 0.1,
    maxTokens: 1800,
    timeoutMs: 15_000,
    logTag: "recruiter-screener",
  });

  if (llmResult) {
    const llmByLower = new Map<
      string,
      z.infer<typeof llmSkillAssessmentSchema>
    >();
    for (const item of llmResult.object.skillAssessments) {
      const key = item.skill.trim().toLowerCase();
      if (key && !llmByLower.has(key)) {
        llmByLower.set(key, item);
      }
    }

    let overriddenCount = 0;

    const gatedAssessments: SkillAssessment[] = finalRequired.map(
      (reqSkill) => {
        const llmItem = llmByLower.get(reqSkill.trim().toLowerCase());
        const fallbackRequiredLevel = getRubricRequiredLevel(
          rubric,
          reqSkill,
          level,
        );

        const hasRubricCriterion = rubric.criteria.some(
          (c) => c.skill.trim().toLowerCase() === reqSkill.trim().toLowerCase(),
        );
        const requiredLevel = hasRubricCriterion
          ? fallbackRequiredLevel
          : (llmItem?.requiredLevel ?? fallbackRequiredLevel);
        const quoteGrounded = Boolean(
          llmItem?.evidenceQuote &&
            isQuoteGroundedInCv(llmItem.evidenceQuote, input.cvText),
        );

        if (
          !llmItem ||
          (!hasSkillEvidence(reqSkill, input.cvText, parsedCv.skills) &&
            !quoteGrounded)
        ) {
          if (llmItem && llmItem.candidateLevel > 0) {
            overriddenCount += 1;
          }
          return {
            skill: reqSkill,
            category: llmItem?.category ?? "must_have",
            requiredLevel,
            candidateLevel: 0,
            evidenceQuote: null,
            estimatedGapHours: requiredLevel * 6,
          };
        }

        return {
          skill: reqSkill,
          category: llmItem.category,
          requiredLevel,
          candidateLevel: llmItem.candidateLevel,
          evidenceQuote: llmItem.evidenceQuote,
          estimatedGapHours: llmItem.estimatedGapHours,
        };
      },
    );

    const scored = computeDeterministicScore(gatedAssessments);
    const recommendation = deriveRecommendation(scored.matchScore);
    const recLabel = formatRecommendationLabel(recommendation, locale);
    const syncedSummary =
      overriddenCount > 0
        ? locale === "vi"
          ? `Đánh giá tuyển dụng (${recLabel} — ${scored.matchScore}%): Ứng viên đáp ứng ${scored.matchedSkills.length}/${finalRequired.length} kỹ năng yêu cầu cho vị trí ${input.targetRole}${scored.matchedSkills.length > 0 ? ` (${scored.matchedSkills.join(", ")})` : ""}${scored.weakSkills.length > 0 ? `; cần kiểm tra thêm chiều sâu thực tế ở ${scored.weakSkills.join(", ")}` : ""}${scored.missingSkills.length > 0 ? `; chưa có bằng chứng về ${scored.missingSkills.join(", ")}` : ""}.`
          : `Hiring assessment (${recLabel} — ${scored.matchScore}%): Candidate satisfies ${scored.matchedSkills.length}/${finalRequired.length} required skills for ${input.targetRole}${scored.matchedSkills.length > 0 ? ` (${scored.matchedSkills.join(", ")})` : ""}${scored.weakSkills.length > 0 ? `; probe production depth on ${scored.weakSkills.join(", ")}` : ""}${scored.missingSkills.length > 0 ? `; no CV evidence for ${scored.missingSkills.join(", ")}` : ""}.`
        : llmResult.object.summary;

    return {
      matchScore: scored.matchScore,
      matchedSkills: scored.matchedSkills,
      weakSkills: scored.weakSkills,
      missingSkills: scored.missingSkills,
      skillAssessments: scored.skillAssessments,
      summary: syncedSummary,
      recommendation,
      provider: llmResult.provider,
      locale,
    };
  }

  return screenCandidateMock({
    cvText: input.cvText,
    parsedCv,
    targetRole: input.targetRole,
    effectiveRequired: finalRequired,
    rubric,
    jobLevel: input.jobLevel,
    locale,
  });
}

function buildMockInterviewQuestions(input: {
  targetRole: string;
  weakSkills: string[];
  missingSkills: string[];
  matchedSkills: string[];
  locale: Locale;
}): InterviewQuestionItem[] {
  const isVi = input.locale === "vi";
  const targets = [
    ...input.weakSkills.map((s) => ({ skill: s, kind: "weak" as const })),
    ...input.missingSkills.map((s) => ({ skill: s, kind: "missing" as const })),
    ...input.matchedSkills.map((s) => ({ skill: s, kind: "matched" as const })),
  ];

  const uniqueTargets: Array<{ skill: string; kind: "weak" | "missing" | "matched" }> = [];
  const seen = new Set<string>();
  for (const item of targets) {
    const key = item.skill.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      uniqueTargets.push(item);
    }
    if (uniqueTargets.length >= 4) break;
  }

  if (uniqueTargets.length === 0) {
    uniqueTargets.push({ skill: input.targetRole, kind: "weak" });
  }

  while (uniqueTargets.length < 3) {
    uniqueTargets.push({
      skill: uniqueTargets.length === 1 ? "System Design" : "Debugging & Testing",
      kind: "weak",
    });
  }

  return uniqueTargets.map((item, idx) => {
    if (item.kind === "weak") {
      return {
        skill: item.skill,
        difficulty: idx === 0 ? "Deep-Dive" : "Scenario",
        question: isVi
          ? `Trong dự án gần nhất dùng ${item.skill} cho vị trí ${input.targetRole}, bạn đã xử lý nút thắt hiệu năng hoặc lỗi production nào khó nhất?`
          : `In your recent work with ${item.skill} for ${input.targetRole}, what was the toughest performance bottleneck or production bug you resolved?`,
        whatToLookFor: isVi
          ? `Kiểm tra chiều sâu thực tế với ${item.skill}: cách đo đạc, phân tích nguyên nhân gốc rễ và đánh đổi kỹ thuật.`
          : `Verify hands-on depth in ${item.skill}: root-cause analysis, metrics/profiling, and concrete trade-offs.`,
      };
    }
    if (item.kind === "missing") {
      return {
        skill: item.skill,
        difficulty: "Core",
        question: isVi
          ? `CV của bạn chưa thể hiện rõ ${item.skill}. Nếu cần áp dụng ${item.skill} ngay tuần đầu cho ${input.targetRole}, bạn sẽ tiếp cận kiến trúc và kiểm thử ra sao?`
          : `Your CV does not highlight ${item.skill}. If you needed to adopt ${item.skill} in week one as a ${input.targetRole}, how would you design and validate it?`,
        whatToLookFor: isVi
          ? `Đánh giá nền tảng tư duy chuyển đổi kỹ năng tương đương và khả năng tự học nhanh ${item.skill}.`
          : `Assess transferable fundamentals, structured learning approach, and practical grasp of ${item.skill}.`,
      };
    }
    return {
      skill: item.skill,
      difficulty: "Deep-Dive",
      question: isVi
        ? `Với thế mạnh ${item.skill}, bạn sẽ thiết kế tiêu chuẩn code review và khả năng mở rộng như thế nào cho đội ngũ ${input.targetRole}?`
        : `Given your strength in ${item.skill}, how would you establish code quality, testing, and scalability standards for ${input.targetRole}?`,
      whatToLookFor: isVi
        ? `Xác thực kinh nghiệm dẫn dắt kỹ thuật và mức độ làm chủ ${item.skill} ở môi trường production.`
        : `Confirm real production ownership and senior-level engineering judgment in ${item.skill}.`,
    };
  });
}

export async function generateInterviewQuestions(input: {
  targetRole: string;
  jobLevel?: string | null;
  weakSkills: string[];
  missingSkills: string[];
  matchedSkills: string[];
  summary?: string;
  locale?: Locale;
}): Promise<{ questions: InterviewQuestionItem[]; provider: GapAiProvider }> {
  const locale = input.locale ?? "en";

  const system = [
    "You are an experienced Staff Engineering Hiring Manager.",
    PROMPT_INJECTION_GUARD,
    `Generate 3 to 5 targeted technical interview questions in ${locale === "vi" ? "Vietnamese" : "English"}.`,
  ].join("\n");

  const prompt = [
    `Target Role: ${input.jobLevel ?? "Mid-Senior"} ${input.targetRole}.`,
    `Weak skills to probe: ${input.weakSkills.join(", ") || "None"}.`,
    `Missing skills to assess potential: ${input.missingSkills.join(", ") || "None"}.`,
    `Matched skills to verify depth: ${input.matchedSkills.join(", ") || "None"}.`,
    input.summary
      ? `Screening summary:\n${wrapUntrustedContent("untrusted_summary", input.summary, 4000)}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  const llmResult = await generateStructuredObject({
    schema: interviewQuestionsSchema,
    system,
    prompt,
    temperature: 0.3,
    maxTokens: 1600,
    timeoutMs: 15_000,
    logTag: "recruiter-screener",
  });

  if (llmResult) {
    return {
      questions: llmResult.object.questions,
      provider: llmResult.provider,
    };
  }

  return {
    questions: buildMockInterviewQuestions({ ...input, locale }),
    provider: "mock",
  };
}
