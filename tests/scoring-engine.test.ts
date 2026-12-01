import { describe, expect, it } from "vitest";
import {
  computeDeterministicScore,
  type SkillAssessment,
} from "@/lib/scoring-engine";

describe("computeDeterministicScore", () => {
  it("returns empty zeroed result for empty assessments", () => {
    expect(computeDeterministicScore([])).toEqual({
      matchScore: 0,
      matchedSkills: [],
      weakSkills: [],
      missingSkills: [],
      skillAssessments: [],
      totalGapHours: 0,
    });
  });

  it("scores 100 with zero gap hours when all skills are matched", () => {
    const input: SkillAssessment[] = [
      {
        skill: "TypeScript",
        category: "must_have",
        requiredLevel: 4,
        candidateLevel: 5,
        evidenceQuote: "5 years building TypeScript services",
        estimatedGapHours: 12, // should be forced to 0 when matched
      },
      {
        skill: "Docker",
        category: "nice_to_have",
        requiredLevel: 3,
        candidateLevel: 3,
        evidenceQuote: "Containerized production workloads",
        estimatedGapHours: 0,
      },
    ];

    const result = computeDeterministicScore(input);

    expect(result.matchScore).toBe(100);
    expect(result.matchedSkills).toEqual(["TypeScript", "Docker"]);
    expect(result.weakSkills).toEqual([]);
    expect(result.missingSkills).toEqual([]);
    expect(result.totalGapHours).toBe(0);
    expect(result.skillAssessments.map((s) => s.estimatedGapHours)).toEqual([
      0, 0,
    ]);
  });

  it("scores 0 and clears evidenceQuote when all skills are missing", () => {
    const input: SkillAssessment[] = [
      {
        skill: "Kubernetes",
        category: "must_have",
        requiredLevel: 4,
        candidateLevel: 0,
        evidenceQuote: "Should be cleared because candidateLevel is 0",
        estimatedGapHours: 0, // falls back to 4 * 6 = 24
      },
      {
        skill: "Terraform",
        category: "nice_to_have",
        requiredLevel: 1,
        candidateLevel: 0,
        evidenceQuote: "   ",
        estimatedGapHours: 2, // falls back to min clamp 8
      },
    ];

    const result = computeDeterministicScore(input);

    expect(result.matchScore).toBe(0);
    expect(result.matchedSkills).toEqual([]);
    expect(result.weakSkills).toEqual([]);
    expect(result.missingSkills).toEqual(["Kubernetes", "Terraform"]);
    expect(result.skillAssessments[0].evidenceQuote).toBeNull();
    expect(result.skillAssessments[1].evidenceQuote).toBeNull();
    expect(result.skillAssessments[0].estimatedGapHours).toBe(24);
    expect(result.skillAssessments[1].estimatedGapHours).toBe(8);
    expect(result.totalGapHours).toBe(32);
  });

  it("penalizes missing a must_have skill more than missing a nice_to_have skill", () => {
    const matchedMustHave: SkillAssessment = {
      skill: "React",
      category: "must_have",
      requiredLevel: 4,
      candidateLevel: 4,
      evidenceQuote: "Built React SPA",
      estimatedGapHours: 0,
    };
    const matchedNiceToHave: SkillAssessment = {
      skill: "GraphQL",
      category: "nice_to_have",
      requiredLevel: 3,
      candidateLevel: 3,
      evidenceQuote: "Used Apollo Client",
      estimatedGapHours: 0,
    };

    const missingMustHave = computeDeterministicScore([
      { ...matchedMustHave, candidateLevel: 0, evidenceQuote: null },
      matchedNiceToHave,
    ]);
    const missingNiceToHave = computeDeterministicScore([
      matchedMustHave,
      { ...matchedNiceToHave, candidateLevel: 0, evidenceQuote: null },
    ]);

    expect(missingMustHave.matchScore).toBeLessThan(
      missingNiceToHave.matchScore,
    );
    expect(missingMustHave.matchScore).toBe(29);
    expect(missingNiceToHave.matchScore).toBe(71);
  });

  it("clamps out-of-bounds values, deduplicates skills, and preserves special characters", () => {
    const input = [
      {
        skill: "   ",
        category: "must_have",
        requiredLevel: 3,
        candidateLevel: 3,
        evidenceQuote: "ignored empty",
        estimatedGapHours: 0,
      },
      {
        skill: "  C# ",
        category: "must_have",
        requiredLevel: 99, // clamped to 5
        candidateLevel: 2.6, // rounded to 3 -> weak
        evidenceQuote: "  Built ASP.NET APIs  ",
        estimatedGapHours: 120, // clamped to 60
      },
      {
        skill: "c#", // duplicate of C# (case-insensitive)
        category: "nice_to_have",
        requiredLevel: 1,
        candidateLevel: 1,
        evidenceQuote: "duplicate",
        estimatedGapHours: 0,
      },
      {
        skill: ".NET",
        category: "invalid_category" as SkillAssessment["category"], // normalized to must_have
        requiredLevel: -3, // clamped to 1
        candidateLevel: 8, // clamped to 5 -> matched
        evidenceQuote: "   ",
        estimatedGapHours: 10,
      },
      {
        skill: "C++",
        category: "nice_to_have",
        requiredLevel: 0, // defaults to 3
        candidateLevel: -4, // clamped to 0 -> missing
        evidenceQuote: "Should be null",
        estimatedGapHours: 2, // clamped to min 8
      },
    ] satisfies SkillAssessment[];

    const result = computeDeterministicScore(input);

    expect(result.skillAssessments).toEqual([
      {
        skill: "C#",
        category: "must_have",
        requiredLevel: 5,
        candidateLevel: 3,
        evidenceQuote: "Built ASP.NET APIs",
        estimatedGapHours: 60,
      },
      {
        skill: ".NET",
        category: "must_have",
        requiredLevel: 1,
        candidateLevel: 5,
        evidenceQuote: null,
        estimatedGapHours: 0,
      },
      {
        skill: "C++",
        category: "nice_to_have",
        requiredLevel: 3,
        candidateLevel: 0,
        evidenceQuote: null,
        estimatedGapHours: 8,
      },
    ]);
    expect(result.matchedSkills).toEqual([".NET"]);
    expect(result.weakSkills).toEqual(["C#"]);
    expect(result.missingSkills).toEqual(["C++"]);
    expect(result.totalGapHours).toBe(68);
    // weights: C#(1.0 * 3/5 = 0.6) + .NET(1.0 * 1.0 = 1.0) + C++(0.4 * 0 = 0) = 1.6 / 2.4 = 66.67 -> 67
    expect(result.matchScore).toBe(67);
  });

  it("forces 0% match and clears evidence when all AI/MLOps assessments have candidateLevel 0", () => {
    const result = computeDeterministicScore([
      {
        skill: "AI",
        category: "must_have",
        requiredLevel: 4,
        candidateLevel: 0,
        evidenceQuote: "Hallucinated quote",
        estimatedGapHours: 24,
      },
      {
        skill: "MLOps",
        category: "must_have",
        requiredLevel: 3,
        candidateLevel: 0,
        evidenceQuote: null,
        estimatedGapHours: 18,
      },
      {
        skill: "PyTorch",
        category: "nice_to_have",
        requiredLevel: 3,
        candidateLevel: 0,
        evidenceQuote: null,
        estimatedGapHours: 18,
      },
    ]);

    expect(result.matchScore).toBe(0);
    expect(result.matchedSkills).toEqual([]);
    expect(result.weakSkills).toEqual([]);
    expect(result.missingSkills).toEqual(["AI", "MLOps", "PyTorch"]);
    expect(result.skillAssessments.every((a) => a.candidateLevel === 0)).toBe(
      true,
    );
    expect(result.skillAssessments.every((a) => a.evidenceQuote === null)).toBe(
      true,
    );
  });
});
