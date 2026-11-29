import { describe, expect, it } from "vitest";
import {
  COMPANY_TYPE_OPTIONS,
  DEFAULT_ROADMAP_CONTEXT,
  formatRoadmapContextForPrompt,
  getRoadmapBudgetHours,
  HOURS_PER_WEEK_OPTIONS,
  normalizeRoadmapContext,
  parseRoadmapContextJson,
  reconcileRoadmapToBudget,
  TARGET_WEEKS_OPTIONS,
  type RoadmapContext,
} from "@/lib/roadmap-context";

describe("normalizeRoadmapContext", () => {
  it("returns default context when input is null, undefined, or empty", () => {
    expect(normalizeRoadmapContext()).toEqual(DEFAULT_ROADMAP_CONTEXT);
    expect(normalizeRoadmapContext(null)).toEqual(DEFAULT_ROADMAP_CONTEXT);
    expect(normalizeRoadmapContext({})).toEqual(DEFAULT_ROADMAP_CONTEXT);
  });

  it("preserves valid option values", () => {
    for (const hoursPerWeek of HOURS_PER_WEEK_OPTIONS) {
      for (const targetWeeks of TARGET_WEEKS_OPTIONS) {
        for (const companyType of COMPANY_TYPE_OPTIONS) {
          const ctx = normalizeRoadmapContext({
            hoursPerWeek,
            targetWeeks,
            companyType,
          });
          expect(ctx).toEqual({ hoursPerWeek, targetWeeks, companyType });
        }
      }
    }
  });

  it("falls back to defaults for invalid option values", () => {
    const ctx = normalizeRoadmapContext({
      hoursPerWeek: 15 as unknown as RoadmapContext["hoursPerWeek"],
      targetWeeks: 6 as unknown as RoadmapContext["targetWeeks"],
      companyType: "Agency" as unknown as RoadmapContext["companyType"],
    });
    expect(ctx).toEqual(DEFAULT_ROADMAP_CONTEXT);
  });
});

describe("parseRoadmapContextJson", () => {
  it("returns null for empty, invalid JSON, or non-object values", () => {
    expect(parseRoadmapContextJson()).toBeNull();
    expect(parseRoadmapContextJson(null)).toBeNull();
    expect(parseRoadmapContextJson("")).toBeNull();
    expect(parseRoadmapContextJson("   ")).toBeNull();
    expect(parseRoadmapContextJson("{not-json")).toBeNull();
    expect(parseRoadmapContextJson("null")).toBeNull();
    expect(parseRoadmapContextJson("[]")).toBeNull();
    expect(parseRoadmapContextJson('"Product"')).toBeNull();
    expect(parseRoadmapContextJson("42")).toBeNull();
  });

  it("parses valid JSON and normalizes fields", () => {
    expect(
      parseRoadmapContextJson(
        JSON.stringify({
          hoursPerWeek: 20,
          targetWeeks: 12,
          companyType: "Enterprise",
        }),
      ),
    ).toEqual({
      hoursPerWeek: 20,
      targetWeeks: 12,
      companyType: "Enterprise",
    });

    expect(
      parseRoadmapContextJson(
        JSON.stringify({
          hoursPerWeek: 99,
          companyType: "Startup",
        }),
      ),
    ).toEqual({
      hoursPerWeek: DEFAULT_ROADMAP_CONTEXT.hoursPerWeek,
      targetWeeks: DEFAULT_ROADMAP_CONTEXT.targetWeeks,
      companyType: "Startup",
    });
  });
});

describe("getRoadmapBudgetHours", () => {
  it("multiplies hoursPerWeek by targetWeeks", () => {
    expect(
      getRoadmapBudgetHours({
        hoursPerWeek: 5,
        targetWeeks: 4,
        companyType: "Product",
      }),
    ).toBe(20);
    expect(
      getRoadmapBudgetHours({
        hoursPerWeek: 20,
        targetWeeks: 12,
        companyType: "Enterprise",
      }),
    ).toBe(240);
  });
});

describe("formatRoadmapContextForPrompt", () => {
  it("includes weekly hours, target weeks, total budget, and company focus in EN and VI for all 4 company types", () => {
    const enPrompts = COMPANY_TYPE_OPTIONS.map((companyType) =>
      formatRoadmapContextForPrompt(
        { hoursPerWeek: 10, targetWeeks: 8, companyType },
        "en",
      ),
    );
    const viPrompts = COMPANY_TYPE_OPTIONS.map((companyType) =>
      formatRoadmapContextForPrompt(
        { hoursPerWeek: 10, targetWeeks: 8, companyType },
        "vi",
      ),
    );

    COMPANY_TYPE_OPTIONS.forEach((companyType, idx) => {
      const en = enPrompts[idx];
      const vi = viPrompts[idx];

      expect(en).toContain("10");
      expect(en).toContain("8");
      expect(en).toContain("80");
      expect(en).toContain(companyType);

      expect(vi).toContain("10");
      expect(vi).toContain("8");
      expect(vi).toContain("80");
      expect(vi).toContain(companyType);
    });

    // Each company type produces distinct tailored focus
    expect(new Set(enPrompts).size).toBe(COMPANY_TYPE_OPTIONS.length);
    expect(new Set(viPrompts).size).toBe(COMPANY_TYPE_OPTIONS.length);
  });
});

describe("reconcileRoadmapToBudget", () => {
  it("returns empty array for empty roadmap", () => {
    expect(reconcileRoadmapToBudget([], DEFAULT_ROADMAP_CONTEXT)).toEqual([]);
  });

  it("scales down 160h roadmap to <= 20h for 5h/week x 4 weeks", () => {
    const roadmap = [
      { title: "M1", estimatedHours: 40 },
      { title: "M2", estimatedHours: 50 },
      { title: "M3", estimatedHours: 35 },
      { title: "M4", estimatedHours: 35 },
    ];
    const ctx: RoadmapContext = {
      hoursPerWeek: 5,
      targetWeeks: 4,
      companyType: "Startup",
    };

    const result = reconcileRoadmapToBudget(roadmap, ctx);
    const total = result.reduce((sum, m) => sum + m.estimatedHours, 0);

    expect(result).toHaveLength(4);
    expect(total).toBeLessThanOrEqual(20);
    for (const m of result) {
      expect(Number.isInteger(m.estimatedHours)).toBe(true);
      expect(m.estimatedHours).toBeGreaterThanOrEqual(2);
    }
    // Does not mutate input
    expect(roadmap[0].estimatedHours).toBe(40);
  });

  it("preserves 15h roadmap under 80h budget", () => {
    const roadmap = [
      { title: "M1", estimatedHours: 5 },
      { title: "M2", estimatedHours: 6 },
      { title: "M3", estimatedHours: 4 },
    ];
    const ctx: RoadmapContext = {
      hoursPerWeek: 10,
      targetWeeks: 8,
      companyType: "Product",
    };

    const result = reconcileRoadmapToBudget(roadmap, ctx);
    expect(result.map((m) => m.estimatedHours)).toEqual([5, 6, 4]);
    expect(result.reduce((sum, m) => sum + m.estimatedHours, 0)).toBe(15);
  });

  it("trims rounding excess so total never exceeds budget", () => {
    // 3 milestones with [54, 53, 53] = 160h -> scaled to 20h:
    // round(54/160*20)=7, round(53/160*20)=7, round(53/160*20)=7 -> sum 21 > 20
    const roadmap = [
      { title: "M1", estimatedHours: 54 },
      { title: "M2", estimatedHours: 53 },
      { title: "M3", estimatedHours: 53 },
    ];
    const ctx: RoadmapContext = {
      hoursPerWeek: 5,
      targetWeeks: 4,
      companyType: "Outsourcing",
    };

    const result = reconcileRoadmapToBudget(roadmap, ctx);
    const total = result.reduce((sum, m) => sum + m.estimatedHours, 0);
    expect(total).toBeLessThanOrEqual(20);
    expect(total).toBe(20);
  });

  it("uses minimum 1h per milestone when budget < roadmap.length * 2", () => {
    const roadmap = Array.from({ length: 12 }, (_, idx) => ({
      title: `M${idx + 1}`,
      estimatedHours: 10,
    }));
    const ctx: RoadmapContext = {
      hoursPerWeek: 5,
      targetWeeks: 4,
      companyType: "Enterprise",
    };

    const result = reconcileRoadmapToBudget(roadmap, ctx);
    const total = result.reduce((sum, m) => sum + m.estimatedHours, 0);
    expect(total).toBeLessThanOrEqual(20);
    for (const m of result) {
      expect(m.estimatedHours).toBeGreaterThanOrEqual(1);
    }
  });
});
