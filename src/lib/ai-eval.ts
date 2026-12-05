import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  analyzeCareerGap,
  analyzeGapMock,
  hasPositiveSkillInText,
  type GapAnalysisResult,
} from "@/lib/gap-analyzer";
import { DEFAULT_SKILL_RUBRICS, normalizeCareerLevel, resolveRoleFamily } from "@/lib/rubric";

export interface GoldenEvalCase {
  id: string;
  category: string;
  targetRole: string;
  jobLevel: string;
  requiredSkills: string[];
  cvText: string;
  locale: "en" | "vi";
  expectedScoreRange: [number, number];
  expectedMatched: string[];
  expectedMissing: string[];
}

export interface EvalCaseOutcome {
  id: string;
  category: string;
  passed: boolean;
  matchScore: number;
  expectedRange: [number, number];
  latencyMs: number;
  grounded: boolean;
  failures: string[];
}

export interface AiEvalSummary {
  mode: "mock" | "live";
  totalCases: number;
  passedCases: number;
  passRate: number;
  evidenceGroundingRate: number;
  scoreCalibrationMae: number;
  avgLatencyMs: number;
  outcomes: EvalCaseOutcome[];
}

function buildOfflineRubric(targetRole: string, jobLevel: string, skills: string[]) {
  const roleFamily = resolveRoleFamily(targetRole, skills);
  const level = normalizeCareerLevel(jobLevel);
  const found = DEFAULT_SKILL_RUBRICS.find(
    (r) => r.roleFamily === roleFamily && r.level === level,
  );
  return found ?? null;
}

export async function runAiEvaluation(options?: {
  mode?: "mock" | "live";
  datasetPath?: string;
}): Promise<AiEvalSummary> {
  const mode = options?.mode ?? "mock";
  const datasetPath =
    options?.datasetPath ??
    path.resolve(process.cwd(), "tests/evals/golden-dataset.json");
  const raw = await readFile(datasetPath, "utf8");
  const cases = JSON.parse(raw) as GoldenEvalCase[];

  const outcomes: EvalCaseOutcome[] = [];
  let groundedCount = 0;
  let totalAbsError = 0;
  let totalLatencyMs = 0;

  for (const item of cases) {
    const rubric = buildOfflineRubric(
      item.targetRole,
      item.jobLevel,
      item.requiredSkills,
    );
    const input = {
      targetRole: item.targetRole,
      jobLevel: item.jobLevel,
      requiredSkills: item.requiredSkills,
      cvText: item.cvText,
      locale: item.locale,
      rubric,
    };

    const startedAt = Date.now();
    const result: GapAnalysisResult =
      mode === "mock"
        ? analyzeGapMock(input, "no_api_key")
        : await analyzeCareerGap(input);
    const latencyMs = Date.now() - startedAt;
    totalLatencyMs += latencyMs;

    const failures: string[] = [];
    const [minScore, maxScore] = item.expectedScoreRange;
    if (result.matchScore < minScore || result.matchScore > maxScore) {
      failures.push(
        `matchScore ${result.matchScore} outside [${minScore}, ${maxScore}]`,
      );
    }

    const coveredLower = new Set(
      [...result.matchedSkills, ...result.weakSkills].map((s) =>
        s.toLowerCase(),
      ),
    );
    for (const expected of item.expectedMatched) {
      if (!coveredLower.has(expected.toLowerCase())) {
        failures.push(`expected matched/weak skill "${expected}" missing`);
      }
    }

    const missingLower = new Set(
      result.missingSkills.map((s) => s.toLowerCase()),
    );
    for (const expected of item.expectedMissing) {
      if (!missingLower.has(expected.toLowerCase())) {
        failures.push(`expected missing skill "${expected}" not marked missing`);
      }
    }

    const grounded = result.skillAssessments.every((a) => {
      if (a.candidateLevel <= 0) return true;
      return (
        Boolean(a.evidenceQuote && a.evidenceQuote.trim().length > 0) &&
        hasPositiveSkillInText(a.skill, item.cvText)
      );
    });
    if (!grounded) {
      failures.push("ungrounded or negated skill assessment");
    } else {
      groundedCount += 1;
    }

    const midpoint = (minScore + maxScore) / 2;
    totalAbsError += Math.abs(result.matchScore - midpoint);

    outcomes.push({
      id: item.id,
      category: item.category,
      passed: failures.length === 0,
      matchScore: result.matchScore,
      expectedRange: item.expectedScoreRange,
      latencyMs,
      grounded,
      failures,
    });
  }

  const totalCases = outcomes.length;
  const passedCases = outcomes.filter((o) => o.passed).length;

  return {
    mode,
    totalCases,
    passedCases,
    passRate: totalCases > 0 ? Math.round((passedCases / totalCases) * 100) : 0,
    evidenceGroundingRate:
      totalCases > 0 ? Math.round((groundedCount / totalCases) * 100) : 0,
    scoreCalibrationMae:
      totalCases > 0 ? Math.round((totalAbsError / totalCases) * 10) / 10 : 0,
    avgLatencyMs:
      totalCases > 0 ? Math.round((totalLatencyMs / totalCases) * 10) / 10 : 0,
    outcomes,
  };
}
