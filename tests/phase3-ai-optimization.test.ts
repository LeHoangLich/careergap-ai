import { describe, expect, it, vi } from "vitest";
import { generateObject } from "ai";
import { z } from "zod";
import {
  analyzeCareerGap,
  analyzeGapMock,
  isQuoteGroundedInCv,
} from "@/lib/gap-analyzer";
import { parseCvMock } from "@/lib/cv-parser";
import { rewriteCvBullets } from "@/lib/cv-rewriter";
import { generateStructuredObject, redactPiiForLlm } from "@/lib/llm-client";
import { computeAnalysisInputHash } from "@/lib/rate-limit";
import { screenCandidateForJob } from "@/lib/recruiter-screener";
import { DEFAULT_SKILL_RUBRICS } from "@/lib/rubric";
import { withAiEnv } from "./helpers/env";

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ai")>();
  return {
    ...actual,
    generateObject: vi.fn(actual.generateObject),
  };
});

describe("Phase 3 AI Optimization Regression Suite", () => {
  it("AI-02: redactPiiForLlm masks emails, phone numbers, and social URLs while keeping technical skills", () => {
    const raw =
      "Nguyen Minh Khoa | khoa.dev@gmail.com | +84 912 345 678 | https://www.linkedin.com/in/khoa-dev | 4 years TypeScript & PostgreSQL (2021 - 2025).";
    const redacted = redactPiiForLlm(raw);

    expect(redacted).not.toContain("khoa.dev@gmail.com");
    expect(redacted).not.toContain("912 345 678");
    expect(redacted).not.toContain("linkedin.com/in/khoa-dev");
    expect(redacted).toContain("[REDACTED_EMAIL]");
    expect(redacted).toContain("[REDACTED_PHONE]");
    expect(redacted).toContain("[REDACTED_URL]");
    expect(redacted).toContain("TypeScript");
    expect(redacted).toContain("2021 - 2025");
  });

  it("AI-02: analyzeCareerGap, screenCandidateForJob, and rewriteCvBullets redact PII before calling LLM", async () => {
    const mockedGenerate = vi.mocked(generateObject);
    mockedGenerate.mockClear();

    const piiCv =
      "Tran Van B - secret.candidate@example.com - 0901234567\nBuilt Node.js and PostgreSQL services for 4 years.";

    mockedGenerate.mockResolvedValueOnce({
      object: {
        skillAssessments: [
          {
            skill: "Node.js",
            category: "must_have",
            requiredLevel: 3,
            candidateLevel: 4,
            evidenceQuote: "Built Node.js and PostgreSQL services",
            estimatedGapHours: 0,
          },
        ],
        extractedCvSkills: ["Node.js", "PostgreSQL"],
        summary: "Good fit.",
        roadmap: [
          {
            phase: "Phase 1 (Weeks 1-2)",
            title: "Scale",
            priority: "Medium",
            estimatedHours: 8,
            skillsCovered: ["Node.js"],
            actionItems: ["Practice profiling"],
            resources: [
              { title: "Node Docs", url: "https://nodejs.org/en", type: "Docs" },
            ],
          },
        ],
      },
    } as never);

    await withAiEnv({ GEMINI_API_KEY: "mocked-pii-gap" }, async () => {
      await analyzeCareerGap({
        targetRole: "Backend Engineer",
        requiredSkills: ["Node.js"],
        cvText: piiCv,
      });
    });

    const gapPrompt = String(mockedGenerate.mock.calls[0]?.[0]?.prompt ?? "");
    expect(gapPrompt).not.toContain("secret.candidate@example.com");
    expect(gapPrompt).not.toContain("0901234567");
    expect(gapPrompt).toContain("[REDACTED_EMAIL]");

    mockedGenerate.mockResolvedValueOnce({
      object: {
        skillAssessments: [
          {
            skill: "Node.js",
            category: "must_have",
            requiredLevel: 3,
            candidateLevel: 4,
            evidenceQuote: "Built Node.js and PostgreSQL services",
            estimatedGapHours: 0,
          },
        ],
        summary: "Strong backend fit.",
      },
    } as never);

    await withAiEnv({ GEMINI_API_KEY: "mocked-pii-screen" }, async () => {
      await screenCandidateForJob({
        cvText: piiCv,
        targetRole: "Backend Engineer",
        jobLevel: "Mid",
        requiredSkills: ["Node.js"],
      });
    });

    const screenPrompt = String(mockedGenerate.mock.calls[1]?.[0]?.prompt ?? "");
    expect(screenPrompt).not.toContain("secret.candidate@example.com");
    expect(screenPrompt).not.toContain("0901234567");

    mockedGenerate.mockResolvedValueOnce({
      object: {
        suggestions: [
          {
            skill: "Node.js",
            before: "Built Node.js",
            after: "Architected Node.js services",
            rationale: "Impact",
          },
          {
            skill: "PostgreSQL",
            before: "Used PostgreSQL",
            after: "Indexed PostgreSQL",
            rationale: "Performance",
          },
          {
            skill: "Testing",
            before: "Wrote tests",
            after: "Added integration tests",
            rationale: "Reliability",
          },
        ],
      },
    } as never);

    await withAiEnv({ GEMINI_API_KEY: "mocked-pii-rewrite" }, async () => {
      await rewriteCvBullets({
        cvText: piiCv,
        targetRole: "Backend Engineer",
        weakSkills: ["Node.js"],
      });
    });

    const rewritePrompt = String(mockedGenerate.mock.calls[2]?.[0]?.prompt ?? "");
    expect(rewritePrompt).not.toContain("secret.candidate@example.com");
    expect(rewritePrompt).not.toContain("0901234567");
  });

  it("AI-01 & AI-04: normalizes PDF quotes, preserves conceptual skills, and locks requiredLevel to SkillRubric", async () => {
    const pdfWrappedCv =
      "Senior Backend Engineer\n• Designed   distributed\nmicroservices handling 10k RPS with PostgreSQL indexing.";

    expect(
      isQuoteGroundedInCv(
        "Designed distributed microservices handling 10k RPS",
        pdfWrappedCv,
      ),
    ).toBe(true);
    expect(
      isQuoteGroundedInCv(
        "No experience with distributed microservices",
        pdfWrappedCv,
      ),
    ).toBe(false);

    const seniorBackendRubric = DEFAULT_SKILL_RUBRICS.find(
      (r) => r.roleFamily === "backend" && r.level === "Senior",
    )!;

    const mockedGenerate = vi.mocked(generateObject);
    mockedGenerate.mockClear();
    mockedGenerate.mockResolvedValueOnce({
      object: {
        skillAssessments: [
          {
            skill: "System Design",
            category: "must_have",
            requiredLevel: 2, // LLM tries to drift Senior System Design down to 2
            candidateLevel: 4,
            evidenceQuote: "Designed distributed microservices handling 10k RPS",
            estimatedGapHours: 0,
          },
        ],
        extractedCvSkills: ["PostgreSQL"],
        summary: "Strong distributed systems background.",
        roadmap: [
          {
            phase: "Phase 1 (Weeks 1-2)",
            title: "Observability",
            priority: "Medium",
            estimatedHours: 8,
            skillsCovered: ["System Design"],
            actionItems: ["Review distributed tracing"],
            resources: [
              { title: "Microservices", url: "https://microservices.io/patterns/index.html", type: "Docs" },
            ],
          },
        ],
      },
    } as never);

    await withAiEnv({ GEMINI_API_KEY: "mocked-rubric-lock" }, async () => {
      const res = await analyzeCareerGap({
        targetRole: "Senior Backend Engineer",
        jobLevel: "Senior",
        requiredSkills: ["System Design"],
        rubric: seniorBackendRubric,
        cvText: pdfWrappedCv,
      });

      expect(res.matchedSkills).toEqual(["System Design"]);
      expect(res.skillAssessments[0]?.requiredLevel).toBe(4); // Locked to Senior rubric
      expect(res.matchScore).toBe(100);
    });
  });

  it("AI-03: generateStructuredObject enforces totalTimeoutMs budget across fallback providers", async () => {
    const mockedGenerate = vi.mocked(generateObject);
    mockedGenerate.mockClear();

    mockedGenerate.mockImplementationOnce(async () => {
      await new Promise((r) => setTimeout(r, 80));
      throw new Error("DeepSeek timeout");
    });

    await withAiEnv(
      {
        DEEPSEEK_API_KEY: "ds-key",
        GEMINI_API_KEY: "gem-key",
        OPENAI_API_KEY: "oa-key",
      },
      async () => {
        const res = await generateStructuredObject({
          schema: z.object({ ok: z.boolean() }),
          system: "test",
          prompt: "test",
          timeoutMs: 100,
          totalTimeoutMs: 50,
          logTag: "budget-test",
        });
        expect(res).toBeNull();
        // Remaining budget < 1500ms after DeepSeek failed -> Gemini & OpenAI skipped
        expect(mockedGenerate).toHaveBeenCalledTimes(1);
      },
    );
  });

  it("AI-05: parseCvMock excludes Education date ranges, merges overlapping work intervals, and scopes mock strong context per skill", () => {
    const fresherCv = `
      Le Van C
      Education
      B.Sc. Computer Science - University (2019 - 2023)

      Experience
      Intern Developer @ Startup X (01/2023 - 07/2023)
      Backend Intern @ Startup Y (04/2023 - 01/2024)
    `;
    const parsed = parseCvMock(fresherCv, "en");
    // 01/2023 - 01/2024 merged = 1.0 year (NOT 4 + 0.5 + 0.75 = 5.25 years)
    expect(parsed.totalYearsExperience).toBe(1);

    const scopedGap = analyzeGapMock({
      targetRole: "Senior Fullstack Engineer",
      jobLevel: "Senior",
      requiredSkills: ["React", "Kubernetes"],
      cvText:
        "5+ years production expertise in React architecture. Also used Kubernetes in a small internal script.",
    });
    const reactAssessment = scopedGap.skillAssessments.find(
      (s) => s.skill === "React",
    );
    const k8sAssessment = scopedGap.skillAssessments.find(
      (s) => s.skill === "Kubernetes",
    );
    expect(reactAssessment?.candidateLevel).toBe(4);
    expect(k8sAssessment?.candidateLevel).toBe(3);
  });

  it("AI-04: computeAnalysisInputHash differentiates minYearsExperience and parsedCvKey", () => {
    const base = {
      cvText: "Senior TypeScript developer",
      targetRole: "Backend Engineer",
      currentSkills: ["TypeScript"],
      requiredSkills: ["TypeScript", "PostgreSQL"],
      locale: "en",
      provider: "gemini",
    };
    const hBase = computeAnalysisInputHash(base);
    const hYears = computeAnalysisInputHash({ ...base, minYearsExperience: 5 });
    const hParsed = computeAnalysisInputHash({
      ...base,
      parsedCvKey: JSON.stringify({ y: 5, s: ["typescript"] }),
    });
    expect(hYears).not.toBe(hBase);
    expect(hParsed).not.toBe(hBase);
    expect(hYears).not.toBe(hParsed);
  });
});
