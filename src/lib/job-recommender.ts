import type { ParsedCvProfile } from "@/lib/cv-parser";
import {
  extractSkillsFromText,
  hasPositiveSkillInText,
} from "@/lib/gap-analyzer";
import type { SerializedJob } from "@/lib/job-filters";
import { normalizeCareerLevel } from "@/lib/rubric";

export type JobFitTier = "strong" | "potential" | "weak";
export type LevelFitStatus = "match" | "under" | "over";

export interface JobRecommendation {
  jobId: string;
  slug: string;
  title: string;
  companyName: string;
  city: string;
  workMode: string;
  level: string;
  salaryMin: number;
  salaryMax: number;
  currency: string;
  matchScore: number; // integer 0..100
  skillScore: number; // integer 0..100
  experienceScore: number; // integer 0..100
  fitTier: JobFitTier;
  levelFit: LevelFitStatus;
  matchedSkills: string[];
  missingSkills: string[];
}

export function classifyFitTier(score: number): JobFitTier {
  if (score >= 75) return "strong";
  if (score >= 50) return "potential";
  return "weak";
}

export function scoreExperienceForLevel(
  years: number,
  rawLevel: string,
): { score: number; levelFit: LevelFitStatus } {
  const safeYears = Number.isFinite(years) && years > 0 ? years : 0;
  const level = normalizeCareerLevel(rawLevel);

  switch (level) {
    case "Intern":
      if (safeYears <= 1.5) return { score: 100, levelFit: "match" };
      return { score: 75, levelFit: "over" };
    case "Fresher":
      if (safeYears <= 2) return { score: 100, levelFit: "match" };
      return { score: 80, levelFit: "over" };
    case "Junior":
      if (safeYears >= 0.5 && safeYears <= 3) {
        return { score: 100, levelFit: "match" };
      }
      if (safeYears < 0.5) {
        return {
          score: Math.round(60 + (safeYears / 0.5) * 40),
          levelFit: "under",
        };
      }
      return { score: 85, levelFit: "over" };
    case "Mid":
      if (safeYears >= 2 && safeYears <= 6) {
        return { score: 100, levelFit: "match" };
      }
      if (safeYears < 2) {
        return {
          score: Math.round(Math.max(20, (safeYears / 2) * 100)),
          levelFit: "under",
        };
      }
      return { score: 90, levelFit: "over" };
    case "Senior":
      if (safeYears >= 4) return { score: 100, levelFit: "match" };
      return {
        score: Math.round(Math.max(15, (safeYears / 4) * 100)),
        levelFit: "under",
      };
    case "Lead":
      if (safeYears >= 6) return { score: 100, levelFit: "match" };
      return {
        score: Math.round(Math.max(10, (safeYears / 6) * 100)),
        levelFit: "under",
      };
  }
}

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * Deterministically scores and ranks all open IT jobs against a parsed CV profile.
 * Weighting: 80% canonical skill overlap + 20% seniority/experience fit.
 * When zero required skills match, score is capped strictly to prevent inflation.
 */
export function recommendJobsForCv(params: {
  parsedCv: Pick<ParsedCvProfile, "skills" | "totalYearsExperience">;
  cvText: string;
  jobs: Array<
    Pick<
      SerializedJob,
      | "id"
      | "slug"
      | "title"
      | "city"
      | "workMode"
      | "level"
      | "salaryMin"
      | "salaryMax"
      | "currency"
      | "skills"
    > & { company: { name: string } }
  >;
}): JobRecommendation[] {
  const { parsedCv, cvText, jobs } = params;

  const candidateSkillSet = new Set<string>(
    [...parsedCv.skills, ...extractSkillsFromText(cvText)]
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );

  const recommendations = jobs.map((job) => {
    const matchedSkills: string[] = [];
    const missingSkills: string[] = [];

    const seenReq = new Set<string>();
    for (const rawSkill of job.skills) {
      const skill = rawSkill.trim();
      if (!skill) continue;
      const key = skill.toLowerCase();
      if (seenReq.has(key)) continue;
      seenReq.add(key);

      const isMatched =
        candidateSkillSet.has(key) ||
        (cvText.trim().length > 0 && hasPositiveSkillInText(skill, cvText));

      if (isMatched) {
        matchedSkills.push(skill);
      } else {
        missingSkills.push(skill);
      }
    }

    const totalRequired = matchedSkills.length + missingSkills.length;
    const skillScore =
      totalRequired > 0
        ? clampPercent((matchedSkills.length / totalRequired) * 100)
        : 0;

    const { score: experienceScore, levelFit } = scoreExperienceForLevel(
      parsedCv.totalYearsExperience,
      job.level,
    );

    const matchScore =
      matchedSkills.length === 0
        ? Math.min(15, Math.round(experienceScore * 0.15))
        : clampPercent(skillScore * 0.8 + experienceScore * 0.2);

    return {
      jobId: job.id,
      slug: job.slug,
      title: job.title,
      companyName: job.company.name,
      city: job.city,
      workMode: job.workMode,
      level: job.level,
      salaryMin: job.salaryMin,
      salaryMax: job.salaryMax,
      currency: job.currency,
      matchScore,
      skillScore,
      experienceScore,
      fitTier: classifyFitTier(matchScore),
      levelFit,
      matchedSkills,
      missingSkills,
    };
  });

  recommendations.sort((a, b) => {
    if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
    if (b.matchedSkills.length !== a.matchedSkills.length) {
      return b.matchedSkills.length - a.matchedSkills.length;
    }
    return a.title.localeCompare(b.title);
  });

  return recommendations;
}
