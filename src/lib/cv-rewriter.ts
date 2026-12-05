import { generateObject } from "ai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { z } from "zod";
import type { GapAiProvider } from "@/lib/gap-analyzer";
import type { Locale } from "@/lib/i18n";

export interface CvBulletSuggestion {
  skill: string;
  before: string;
  after: string;
  rationale: string;
}

export interface CvRewriteResult {
  suggestions: CvBulletSuggestion[];
  provider: GapAiProvider;
  locale: Locale;
}

const cvRewriteSchema = z.object({
  suggestions: z
    .array(
      z.object({
        skill: z.string(),
        before: z.string(),
        after: z.string(),
        rationale: z.string(),
      }),
    )
    .min(3)
    .max(5),
});

function extractSnippetForSkill(
  cvText: string,
  skill: string,
  locale: Locale,
): string {
  const lines = cvText
    .split(/\r?\n|[.;•]+/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 12);

  const lower = skill.toLowerCase();
  const matchedLine = lines.find((l) => l.toLowerCase().includes(lower));
  if (matchedLine) {
    return matchedLine.length > 160
      ? `${matchedLine.slice(0, 157)}...`
      : matchedLine;
  }

  return locale === "vi"
    ? `Chưa có gạch đầu dòng nêu bật thực chiến & kết quả định lượng cho ${skill}.`
    : `No dedicated bullet highlighting production depth and measurable impact for ${skill}.`;
}

function buildMockCvRewriteSuggestions(input: {
  cvText: string;
  targetRole: string;
  weakSkills: string[];
  missingSkills: string[];
  matchedSkills: string[];
  locale: Locale;
}): CvBulletSuggestion[] {
  const isVi = input.locale === "vi";
  const targets: Array<{ skill: string; kind: "weak" | "missing" | "matched" }> = [];
  const seen = new Set<string>();

  const pushUnique = (skill: string, kind: "weak" | "missing" | "matched") => {
    const clean = skill.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    targets.push({ skill: clean, kind });
  };

  for (const s of input.weakSkills) pushUnique(s, "weak");
  for (const s of input.missingSkills) pushUnique(s, "missing");
  for (const s of input.matchedSkills) pushUnique(s, "matched");

  if (targets.length === 0) {
    pushUnique(input.targetRole, "weak");
  }
  while (targets.length < 3) {
    pushUnique(
      targets.length === 1 ? "System Architecture" : "Automated Testing",
      "weak",
    );
  }

  return targets.slice(0, 4).map((item) => {
    const before = extractSnippetForSkill(input.cvText, item.skill, input.locale);

    if (item.kind === "missing") {
      return {
        skill: item.skill,
        before,
        after: isVi
          ? `[Mẫu dự án tự học] Xây dựng dịch vụ tích hợp ${item.skill} cho bài toán ${input.targetRole}, đạt độ trễ p95 < [N ms] và kiểm thử tự động [X%] coverage.`
          : `[Portfolio Project Template] Built a production-style ${item.skill} module for ${input.targetRole}, achieving p95 latency under [N ms] with [X%] automated test coverage.`,
        rationale: isVi
          ? `Gắn nhãn rõ là dự án tự thực hành sau khi hoàn thành lộ trình — giúp bổ sung bằng chứng ${item.skill} mà không bịa đặt kinh nghiệm làm việc.`
          : `Framed explicitly as a hands-on portfolio template to demonstrate ${item.skill} without fabricating past employment.`,
      };
    }

    if (item.kind === "weak") {
      return {
        skill: item.skill,
        before,
        after: isVi
          ? `Triển khai và tối ưu ${item.skill} trong hệ thống ${input.targetRole}, giúp giảm [X%] thời gian phản hồi / lỗi vận hành cho [N+] người dùng hàng tháng.`
          : `Architected and hardened ${item.skill} workflows for ${input.targetRole}, reducing latency/failures by [X%] across [N+] monthly active requests.`,
        rationale: isVi
          ? `Chuyển từ mô tả chung chung sang cấu trúc STAR/XYZ nêu rõ hành động kỹ thuật và placeholder [X%] để bạn điền số liệu thật.`
          : `Upgrades generic phrasing into STAR/XYZ format with explicit [X%] placeholders for your verified production metrics.`,
      };
    }

    return {
      skill: item.skill,
      before,
      after: isVi
        ? `Làm chủ ${item.skill} để thiết kế kiến trúc chịu tải cao cho ${input.targetRole}, cải thiện hiệu năng [X%] và chuẩn hóa quy trình CI/CD.`
        : `Led ${item.skill} architecture and code-quality standards for ${input.targetRole}, improving throughput by [X%] with zero-downtime deployments.`,
      rationale: isVi
        ? `Tôn bật vai trò chủ động và tác động đo lường được cho kỹ năng thế mạnh ${item.skill}.`
        : `Highlights technical ownership and measurable engineering impact on your core strength ${item.skill}.`,
    };
  });
}

async function generateRewriteWithFallback(
  prompt: string,
): Promise<{
  object: z.infer<typeof cvRewriteSchema>;
  provider: Exclude<GapAiProvider, "mock">;
} | null> {
  const deepseekKey = process.env.DEEPSEEK_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openAiKey = process.env.OPENAI_API_KEY?.trim();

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
        schema: cvRewriteSchema,
        prompt,
        maxRetries: 0,
        temperature: 0.3,
      });
      return { object, provider: "deepseek" };
    } catch (err) {
      console.warn(
        `[cv-rewriter] provider "deepseek" failed, falling back:`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  if (geminiKey) {
    try {
      const google = createGoogleGenerativeAI({ apiKey: geminiKey });
      const { object } = await generateObject({
        model: google("gemini-2.0-flash"),
        schema: cvRewriteSchema,
        prompt,
        maxRetries: 0,
        temperature: 0.3,
      });
      return { object, provider: "gemini" };
    } catch (err) {
      console.warn(
        `[cv-rewriter] provider "gemini" failed, falling back:`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  if (openAiKey) {
    try {
      const openai = createOpenAI({ apiKey: openAiKey });
      const { object } = await generateObject({
        model: openai("gpt-4o-mini"),
        schema: cvRewriteSchema,
        prompt,
        maxRetries: 0,
        temperature: 0.3,
      });
      return { object, provider: "openai" };
    } catch (err) {
      console.warn(
        `[cv-rewriter] provider "openai" failed, falling back to mock:`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  return null;
}

export async function rewriteCvBullets(input: {
  cvText: string;
  targetRole: string;
  weakSkills?: string[];
  missingSkills?: string[];
  matchedSkills?: string[];
  locale?: Locale;
}): Promise<CvRewriteResult> {
  const locale: Locale = input.locale === "vi" ? "vi" : "en";
  const weakSkills = input.weakSkills ?? [];
  const missingSkills = input.missingSkills ?? [];
  const matchedSkills = input.matchedSkills ?? [];

  const prompt = [
    "You are an expert Staff Engineering Career Coach and Technical Resume Reviewer.",
    `Target IT Role: "${input.targetRole}".`,
    `Write all suggestions (before, after, rationale) in ${locale === "vi" ? "Vietnamese" : "English"}.`,
    `Weak skills to strengthen: ${JSON.stringify(weakSkills)}`,
    `Missing skills to address via portfolio project templates: ${JSON.stringify(missingSkills)}`,
    `Matched skills to elevate impact: ${JSON.stringify(matchedSkills)}`,
    `Candidate CV:\n${input.cvText}`,
    "Strict Rules:",
    "- Generate 3 to 5 concrete CV bullet improvements targeting weak skills first, then missing/matched skills.",
    "- NEVER fabricate companies, job titles, or technologies not present in the CV.",
    "- Use explicit placeholders like [X%] or [N ms] for metrics so the candidate fills in real verified numbers.",
    "- For missing skills, label the 'after' bullet as a portfolio/side-project template to add after learning.",
  ].join("\n\n");

  const llm = await generateRewriteWithFallback(prompt);
  if (llm) {
    return {
      suggestions: llm.object.suggestions,
      provider: llm.provider,
      locale,
    };
  }

  return {
    suggestions: buildMockCvRewriteSuggestions({
      cvText: input.cvText,
      targetRole: input.targetRole,
      weakSkills,
      missingSkills,
      matchedSkills,
      locale,
    }),
    provider: "mock",
    locale,
  };
}
