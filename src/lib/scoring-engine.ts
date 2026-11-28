export type SkillCategory = "must_have" | "nice_to_have";

export interface SkillAssessment {
  skill: string;
  category: SkillCategory;
  requiredLevel: number; // integer 1..5
  candidateLevel: number; // integer 0..5
  evidenceQuote: string | null;
  estimatedGapHours: number; // integer 0..60 (0 when matched)
}

export interface DeterministicScoreOutput {
  matchScore: number; // integer 0..100
  matchedSkills: string[];
  weakSkills: string[];
  missingSkills: string[];
  skillAssessments: SkillAssessment[];
  totalGapHours: number;
}

function clampRounded(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

function normalizeAssessment(raw: SkillAssessment): SkillAssessment | null {
  const skill = typeof raw.skill === "string" ? raw.skill.trim() : "";
  if (!skill) {
    return null;
  }

  const category: SkillCategory =
    raw.category === "nice_to_have" ? "nice_to_have" : "must_have";

  const rawRequired =
    Number.isFinite(raw.requiredLevel) && raw.requiredLevel !== 0
      ? raw.requiredLevel
      : 3;
  const requiredLevel = clampRounded(rawRequired, 1, 5);

  const rawCandidate = Number.isFinite(raw.candidateLevel)
    ? raw.candidateLevel
    : 0;
  const candidateLevel = clampRounded(rawCandidate, 0, 5);

  let evidenceQuote =
    typeof raw.evidenceQuote === "string" && raw.evidenceQuote.trim().length > 0
      ? raw.evidenceQuote.trim()
      : null;

  const rawHours =
    Number.isFinite(raw.estimatedGapHours) && raw.estimatedGapHours > 0
      ? raw.estimatedGapHours
      : 0;

  let estimatedGapHours: number;
  if (candidateLevel >= requiredLevel) {
    estimatedGapHours = 0;
  } else if (candidateLevel > 0) {
    const fallbackHours = (requiredLevel - candidateLevel) * 6;
    estimatedGapHours = clampRounded(
      rawHours > 0 ? rawHours : fallbackHours,
      4,
      60,
    );
  } else {
    const fallbackHours = requiredLevel * 6;
    estimatedGapHours = clampRounded(
      rawHours > 0 ? rawHours : fallbackHours,
      8,
      60,
    );
    evidenceQuote = null;
  }

  return {
    skill,
    category,
    requiredLevel,
    candidateLevel,
    evidenceQuote,
    estimatedGapHours,
  };
}

/**
 * Computes a deterministic match score, skill buckets, and gap-hour totals
 * from normalized per-skill assessments.
 */
export function computeDeterministicScore(
  assessments: SkillAssessment[],
): DeterministicScoreOutput {
  const seen = new Set<string>();
  const normalized: SkillAssessment[] = [];

  for (const item of assessments) {
    const clean = normalizeAssessment(item);
    if (!clean) {
      continue;
    }

    const key = clean.skill.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    normalized.push(clean);
  }

  if (normalized.length === 0) {
    return {
      matchScore: 0,
      matchedSkills: [],
      weakSkills: [],
      missingSkills: [],
      skillAssessments: [],
      totalGapHours: 0,
    };
  }

  const matchedSkills: string[] = [];
  const weakSkills: string[] = [];
  const missingSkills: string[] = [];

  let weightedSum = 0;
  let totalWeight = 0;
  let totalGapHours = 0;

  for (const item of normalized) {
    if (item.candidateLevel >= item.requiredLevel) {
      matchedSkills.push(item.skill);
    } else if (item.candidateLevel > 0) {
      weakSkills.push(item.skill);
    } else {
      missingSkills.push(item.skill);
    }

    const weight = item.category === "nice_to_have" ? 0.4 : 1.0;
    const fulfillment =
      Math.min(item.candidateLevel, item.requiredLevel) / item.requiredLevel;
    weightedSum += weight * fulfillment;
    totalWeight += weight;
    totalGapHours += item.estimatedGapHours;
  }

  const matchScore = clampRounded((weightedSum / totalWeight) * 100, 0, 100);

  return {
    matchScore,
    matchedSkills,
    weakSkills,
    missingSkills,
    skillAssessments: normalized,
    totalGapHours,
  };
}
