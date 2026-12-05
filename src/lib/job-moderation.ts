import { z } from "zod";
import {
  generateStructuredObject,
  PROMPT_INJECTION_GUARD,
  wrapUntrustedContent,
} from "@/lib/llm-client";

const BANNED_JOB_KEYWORDS = [
  "đặt cọc",
  "thu phí",
  "việc nhẹ lương cao",
  "chuyển khoản trước",
  "nộp tiền",
  "phí giữ chỗ",
  "đóng phí",
  "cọc trước",
  "hoa hồng khủng không cần kinh nghiệm",
  "deposit required",
  "upfront fee",
  "easy money",
  "pay to apply",
  "registration fee",
] as const;

/**
 * Strips punctuation/separators inserted between letters (e.g., "đ.ặt c.ọc" -> "đặt cọc", "thu-phí" -> "thu phí")
 * while collapsing whitespace so obfuscated scam phrases are still detected.
 */
function normalizeForModeration(text: string): string {
  return text
    .toLowerCase()
    .replace(/(?<=\p{L})[.*~\\]+(?=\p{L})/gu, "")
    .replace(/(?<=\p{L})[\-_/|]+(?=\p{L})/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Detects scam or banned job-board phrases in text (case-insensitive, obfuscation-aware, deduplicated).
 */
export function detectFlaggedKeywords(text: string): string[] {
  const lower = text.toLowerCase();
  const deobfuscated = normalizeForModeration(text);
  const matched = new Set<string>();
  for (const keyword of BANNED_JOB_KEYWORDS) {
    if (lower.includes(keyword) || deobfuscated.includes(keyword)) {
      matched.add(keyword);
    }
  }
  return Array.from(matched);
}

const semanticModerationSchema = z.object({
  isSuspicious: z.boolean(),
  reason: z.string(),
  matchedSignals: z.array(z.string()).max(5),
});

export interface JobModerationAssessment {
  flaggedKeywords: string[];
  aiRiskFlagged: boolean;
  aiReason: string | null;
}

/**
 * Two-layer moderation:
 * 1. Deterministic obfuscation-aware keyword filter (fast, zero-cost).
 * 2. Lightweight AI semantic scam/fraud check (4s timeout, fail-open if unavailable or in unit test mode).
 */
export async function assessJobModerationRisk(
  text: string,
): Promise<JobModerationAssessment> {
  const keywordMatches = detectFlaggedKeywords(text);
  if (keywordMatches.length > 0) {
    return {
      flaggedKeywords: keywordMatches,
      aiRiskFlagged: false,
      aiReason: null,
    };
  }

  // Skip external LLM calls inside automated Vitest runs unless explicitly tested
  if (process.env.VITEST) {
    return {
      flaggedKeywords: [],
      aiRiskFlagged: false,
      aiReason: null,
    };
  }

  const deepseekKey = process.env.DEEPSEEK_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openAiKey = process.env.OPENAI_API_KEY?.trim();

  if (!deepseekKey && !geminiKey && !openAiKey) {
    return {
      flaggedKeywords: [],
      aiRiskFlagged: false,
      aiReason: null,
    };
  }

  const system = [
    "You are a Trust & Safety reviewer for an IT job board.",
    PROMPT_INJECTION_GUARD,
    "Determine if the job posting shows clear signs of recruitment scam, advance-fee fraud, MLM/pyramid recruiting, or requesting money/deposits from applicants.",
    "Legitimate IT job postings with competitive salaries or standard benefits MUST have isSuspicious: false.",
  ].join("\n");

  const prompt = `Job Posting Content:\n${wrapUntrustedContent("untrusted_job_posting", text, 4000)}`;

  try {
    const llmResult = await generateStructuredObject({
      schema: semanticModerationSchema,
      system,
      prompt,
      temperature: 0,
      maxTokens: 400,
      timeoutMs: 4000,
      logTag: "job-moderation",
    });
    const result = llmResult?.object ?? null;

    if (result?.isSuspicious) {
      const signals = result.matchedSignals
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 3);
      return {
        flaggedKeywords: ["ai_risk_flagged", ...signals],
        aiRiskFlagged: true,
        aiReason: result.reason.trim() || "Flagged by AI semantic safety check.",
      };
    }
  } catch (err) {
    console.warn(
      "[job-moderation] semantic AI check skipped:",
      err instanceof Error ? err.message : String(err),
    );
  }

  return {
    flaggedKeywords: [],
    aiRiskFlagged: false,
    aiReason: null,
  };
}
