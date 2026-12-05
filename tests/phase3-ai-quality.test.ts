import { describe, expect, it, vi } from "vitest";
import { generateObject } from "ai";
import {
  analyzeCareerGap,
  analyzeGapMock,
  extractSkillsFromText,
  hasPositiveSkillInText,
} from "@/lib/gap-analyzer";
import { screenCandidateForJob } from "@/lib/recruiter-screener";
import { reconcileRoadmapToBudget } from "@/lib/roadmap-context";
import { withAiEnv } from "./helpers/env";

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ai")>();
  return {
    ...actual,
    generateObject: vi.fn(actual.generateObject),
  };
});

describe("Phase 3 AI Quality, Negation, Dictionary & Summary Sync", () => {
  it("ignores negated skills in English and Vietnamese CVs", () => {
    const enCv =
      "Senior Engineer with 4 years TypeScript. No experience with Kubernetes yet, and never used Terraform.";
    expect(hasPositiveSkillInText("TypeScript", enCv)).toBe(true);
    expect(hasPositiveSkillInText("Kubernetes", enCv)).toBe(false);
    expect(hasPositiveSkillInText("Terraform", enCv)).toBe(false);

    const extractedEn = extractSkillsFromText(enCv);
    expect(extractedEn).toContain("TypeScript");
    expect(extractedEn).not.toContain("Kubernetes");
    expect(extractedEn).not.toContain("Terraform");

    const viCv =
      "Thành thạo Node.js và PostgreSQL. Chưa từng sử dụng AWS và chưa có kinh nghiệm Docker.";
    const mockRes = analyzeGapMock({
      targetRole: "Backend Engineer",
      requiredSkills: ["Node.js", "PostgreSQL", "AWS", "Docker"],
      cvText: viCv,
      locale: "vi",
    });
    expect(mockRes.matchedSkills).toEqual(["Node.js", "PostgreSQL"]);
    expect(mockRes.missingSkills).toEqual(["AWS", "Docker"]);
  });

  it("extracts expanded modern IT skills and does not false-match Design in System Design", () => {
    const cv =
      "Built mobile apps with Flutter, Kotlin, and NestJS; backend APIs with FastAPI and Laravel; tested with Playwright; deployed with Terraform and LangChain + Elasticsearch. Strong in System Design and API Design.";
    const extracted = extractSkillsFromText(cv);
    expect(extracted).toEqual(
      expect.arrayContaining([
        "Flutter",
        "Kotlin",
        "NestJS",
        "FastAPI",
        "Laravel",
        "Playwright",
        "Terraform",
        "LangChain",
        "Elasticsearch",
      ]),
    );
    expect(extracted).not.toContain("Design");
    expect(extractSkillsFromText("Product Design & UI/UX Design with Figma")).toContain(
      "Design",
    );
  });

  it("synchronizes contradictory LLM summary when backend evidence gating overrides hallucinated skills", async () => {
    const mockedGenerate = vi.mocked(generateObject);
    mockedGenerate.mockClear();

    mockedGenerate.mockResolvedValueOnce({
      object: {
        skillAssessments: [
          {
            skill: "TypeScript",
            category: "must_have",
            requiredLevel: 3,
            candidateLevel: 4,
            evidenceQuote: "4 years TypeScript",
            estimatedGapHours: 0,
          },
          {
            skill: "Kubernetes",
            category: "must_have",
            requiredLevel: 4,
            candidateLevel: 4,
            evidenceQuote: "Kubernetes cluster",
            estimatedGapHours: 0,
          },
        ],
        extractedCvSkills: ["TypeScript", "Kubernetes"],
        summary: "Excellent Kubernetes and TypeScript background!",
        roadmap: [
          {
            phase: "Phase 1 (Weeks 1-2)",
            title: "Architecture",
            priority: "Medium",
            estimatedHours: 10,
            skillsCovered: ["TypeScript"],
            actionItems: ["Review distributed patterns"],
            resources: [
              {
                title: "TypeScript Docs",
                url: "https://www.typescriptlang.org/docs/handbook/intro.html",
                type: "Docs",
              },
            ],
          },
        ],
      },
    } as never);

    await withAiEnv({ GEMINI_API_KEY: "mocked-phase3-sync-test" }, async () => {
      const gapRes = await analyzeCareerGap({
        targetRole: "Backend Engineer",
        requiredSkills: ["TypeScript", "Kubernetes"],
        cvText: "4 years TypeScript. No experience with Kubernetes.",
        locale: "en",
      });

      expect(gapRes.matchedSkills).toEqual(["TypeScript"]);
      expect(gapRes.missingSkills).toEqual(["Kubernetes"]);
      expect(gapRes.matchScore).toBe(50);
      expect(gapRes.summary).toContain("50%");
      expect(gapRes.summary).toContain("Kubernetes");
      expect(gapRes.summary).not.toContain("Excellent Kubernetes");
    });

    mockedGenerate.mockResolvedValueOnce({
      object: {
        skillAssessments: [
          {
            skill: "TypeScript",
            category: "must_have",
            requiredLevel: 3,
            candidateLevel: 4,
            evidenceQuote: "4 years TypeScript",
            estimatedGapHours: 0,
          },
          {
            skill: "Kubernetes",
            category: "must_have",
            requiredLevel: 4,
            candidateLevel: 4,
            evidenceQuote: "No experience with Kubernetes",
            estimatedGapHours: 0,
          },
        ],
        summary: "Strong Kubernetes fit!",
      },
    } as never);

    await withAiEnv({ GEMINI_API_KEY: "mocked-phase3-screener-sync" }, async () => {
      const screenRes = await screenCandidateForJob({
        cvText: "4 years TypeScript. No experience with Kubernetes.",
        targetRole: "Backend Engineer",
        jobLevel: "Mid",
        requiredSkills: ["TypeScript", "Kubernetes"],
        locale: "en",
      });

      expect(screenRes.matchedSkills).toEqual(["TypeScript"]);
      expect(screenRes.missingSkills).toEqual(["Kubernetes"]);
      expect(screenRes.matchScore).toBe(50);
      expect(screenRes.summary).toContain("50%");
      expect(screenRes.summary).not.toContain("Strong Kubernetes fit!");
    });
  });

  it("reconciles roadmap phase week labels to stay within targetWeeks", () => {
    const roadmap = [
      { phase: "Phase 1 (Weeks 1-3)", title: "M1", estimatedHours: 30 },
      { phase: "Phase 2 (Weeks 4-6)", title: "M2", estimatedHours: 30 },
      { phase: "Phase 3 (Weeks 7-8)", title: "M3", estimatedHours: 20 },
      { phase: "Phase 4 (Weeks 9-10)", title: "M4", estimatedHours: 20 },
    ];
    const reconciled = reconcileRoadmapToBudget(roadmap, {
      hoursPerWeek: 5,
      targetWeeks: 4,
      companyType: "Startup",
    });

    expect(reconciled.reduce((sum, m) => sum + m.estimatedHours, 0)).toBeLessThanOrEqual(
      20,
    );
    expect(reconciled[0]?.phase).toMatch(/\(Week 1|\(Weeks 1-/);
    expect(reconciled[3]?.phase).toMatch(/4\)/);
  });
});
