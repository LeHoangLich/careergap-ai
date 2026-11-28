import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import {
  CAREER_LEVELS,
  DEFAULT_SKILL_RUBRICS,
  formatRubricForPrompt,
  getRubricRequiredLevel,
  loadSkillRubric,
  normalizeCareerLevel,
  resolveRoleFamily,
} from "@/lib/rubric";

afterAll(async () => {
  await prisma.$disconnect();
});

describe("normalizeCareerLevel", () => {
  it("normalizes common level variants and defaults unknown values to Mid", () => {
    expect(normalizeCareerLevel("Mid-Senior")).toBe("Mid");
    expect(normalizeCareerLevel("fresher")).toBe("Fresher");
    expect(normalizeCareerLevel("Staff Engineer")).toBe("Lead");
    expect(normalizeCareerLevel("Principal Architect")).toBe("Lead");
    expect(normalizeCareerLevel("Senior")).toBe("Senior");
    expect(normalizeCareerLevel("Junior Developer")).toBe("Junior");
    expect(normalizeCareerLevel("Intern")).toBe("Intern");
    expect(normalizeCareerLevel("unknown-level")).toBe("Mid");
    expect(normalizeCareerLevel(null)).toBe("Mid");
    expect(normalizeCareerLevel(undefined)).toBe("Mid");
  });
});

describe("resolveRoleFamily", () => {
  it("resolves role families from targetRole and skills", () => {
    expect(
      resolveRoleFamily("Senior Backend Engineer", ["Golang", "PostgreSQL"]),
    ).toBe("backend");
    expect(
      resolveRoleFamily("Frontend Developer", ["React", "Next.js", "TypeScript"]),
    ).toBe("frontend");
    expect(
      resolveRoleFamily("Full-Stack Engineer", ["React", "Node.js", "PostgreSQL"]),
    ).toBe("fullstack");
    expect(
      resolveRoleFamily("AI / LLM Engineer", ["Python", "PyTorch", "Docker"]),
    ).toBe("ai-ml");
    expect(
      resolveRoleFamily("Cloud Platform & SRE", ["Kubernetes", "AWS", "Docker"]),
    ).toBe("devops-cloud");
    expect(resolveRoleFamily("Software Engineer", ["Git", "Agile"])).toBe(
      "general",
    );
  });
});

describe("DEFAULT_SKILL_RUBRICS & DB-backed loadSkillRubric", () => {
  it("defines all 6 role families x 6 career levels (36 rubrics)", () => {
    expect(DEFAULT_SKILL_RUBRICS).toHaveLength(36);
    expect(CAREER_LEVELS).toEqual([
      "Intern",
      "Fresher",
      "Junior",
      "Mid",
      "Senior",
      "Lead",
    ]);
  });

  it("loads seeded DB rubrics and differentiates requiredLevel between Junior and Senior", async () => {
    const dbCount = await prisma.skillRubric.count();
    expect(dbCount).toBeGreaterThanOrEqual(36);

    const juniorBackend = await loadSkillRubric("backend", "Junior");
    const seniorBackend = await loadSkillRubric("backend", "Senior");

    expect(juniorBackend.roleFamily).toBe("backend");
    expect(juniorBackend.level).toBe("Junior");
    expect(seniorBackend.roleFamily).toBe("backend");
    expect(seniorBackend.level).toBe("Senior");

    const juniorPg = getRubricRequiredLevel(juniorBackend, "postgresql");
    const seniorPg = getRubricRequiredLevel(seniorBackend, "PostgreSQL");
    expect(seniorPg).toBeGreaterThan(juniorPg);

    const juniorDocker = getRubricRequiredLevel(juniorBackend, "Docker");
    const seniorDocker = getRubricRequiredLevel(seniorBackend, "docker");
    expect(seniorDocker).toBeGreaterThan(juniorDocker);

    // Unknown skill falls back to level default
    expect(getRubricRequiredLevel(seniorBackend, "UnlistedSkill")).toBe(4);
    expect(getRubricRequiredLevel(null, "UnlistedSkill", "Intern")).toBe(1);
    expect(getRubricRequiredLevel(null, "UnlistedSkill", "Lead")).toBe(5);
  });
});

describe("formatRubricForPrompt", () => {
  it("formats bilingual rubric text cleanly for en and vi", async () => {
    const seniorBackend = await loadSkillRubric("backend", "Senior");

    const enText = formatRubricForPrompt(seniorBackend, "en");
    expect(enText).toContain("Evaluation Rubric (backend / Senior)");
    expect(enText).toContain("PostgreSQL (Level 4/5)");
    expect(enText).toContain("EXPLAIN ANALYZE");

    const viText = formatRubricForPrompt(seniorBackend, "vi");
    expect(viText).toContain("Chuẩn đánh giá (backend / Senior)");
    expect(viText).toContain("PostgreSQL (Level 4/5)");
    expect(viText).toContain("EXPLAIN ANALYZE");
  });
});
