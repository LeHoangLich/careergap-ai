export interface GapDiffSnapshot {
  id: string;
  targetRole: string;
  matchScore: number;
  totalGapHours?: number;
  matchedSkills: string[];
  weakSkills: string[];
  missingSkills: string[];
  createdAt: string | Date;
}

export interface GapDiffResult {
  scoreDelta: number;
  gapHoursDelta: number | null;
  newlyMatchedSkills: string[];
  resolvedMissingSkills: string[];
  newlyMissingSkills: string[];
  sameRole: boolean;
}

function toLowerSet(skills: string[]): Set<string> {
  return new Set(skills.map((s) => s.trim().toLowerCase()).filter(Boolean));
}

export function computeGapDiff(
  before: GapDiffSnapshot,
  after: GapDiffSnapshot,
): GapDiffResult {
  const beforeMatched = toLowerSet(before.matchedSkills);
  const afterMatched = toLowerSet(after.matchedSkills);
  const beforeMissing = toLowerSet(before.missingSkills);
  const sameRole =
    before.targetRole.trim().toLowerCase() ===
    after.targetRole.trim().toLowerCase();

  const newlyMatchedSkills = after.matchedSkills.filter(
    (s) => !beforeMatched.has(s.trim().toLowerCase()),
  );
  const resolvedMissingSkills = before.missingSkills.filter((s) =>
    afterMatched.has(s.trim().toLowerCase()),
  );
  const newlyMissingSkills = after.missingSkills.filter(
    (s) => !beforeMissing.has(s.trim().toLowerCase()),
  );

  const gapHoursDelta =
    typeof before.totalGapHours === "number" &&
    typeof after.totalGapHours === "number"
      ? after.totalGapHours - before.totalGapHours
      : null;

  return {
    scoreDelta: after.matchScore - before.matchScore,
    gapHoursDelta,
    newlyMatchedSkills: Array.from(new Set(newlyMatchedSkills)),
    resolvedMissingSkills: Array.from(new Set(resolvedMissingSkills)),
    newlyMissingSkills: Array.from(new Set(newlyMissingSkills)),
    sameRole,
  };
}
