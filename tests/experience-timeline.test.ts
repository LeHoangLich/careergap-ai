import { describe, expect, it, vi } from "vitest";
import { generateObject } from "ai";
import {
  computeExperienceTimeline,
  parseCvMock,
  parseCvProfile,
} from "@/lib/cv-parser";
import { withAiEnv } from "./helpers/env";

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ai")>();
  return {
    ...actual,
    generateObject: vi.fn(actual.generateObject),
  };
});

describe("computeExperienceTimeline — interval merging & multi-format dates", () => {
  it("merges overlapping intervals when working at 2 companies concurrently without double-counting", () => {
    const cvText = `
      Nguyen Duc Anh
      Work Experience
      Backend Developer | FinTech Corp (01/2022 - 12/2023)
      - Built Node.js and PostgreSQL services

      Part-time Backend Engineer | Startup Studio (06/2022 - 06/2024)
      - Built REST APIs with TypeScript and Docker
    `;

    const breakdown = computeExperienceTimeline(cvText);

    // 01/2022 -> 12/2023 = 23 months; 06/2022 -> 06/2024 = 24 months; raw = 47 months (3.9 yrs)
    // Merged: 01/2022 -> 06/2024 = 29 months (2.4 yrs); overlapped = 18 months
    expect(breakdown.calculationMethod).toBe("interval_merge");
    expect(breakdown.overlappedMonths).toBe(18);
    expect(breakdown.mergedYears).toBe(2.4);
    expect(breakdown.rawSumYears).toBe(3.9);
    expect(breakdown.intervals).toHaveLength(2);
    expect(breakdown.intervals[0].startYm).toBe("2022-01");
    expect(breakdown.intervals[1].endYm).toBe("2024-06");
  });

  it("merges 3 nested and chained intervals accurately", () => {
    const breakdown = computeExperienceTimeline("", [
      {
        role: "Backend Engineer",
        company: "Company A",
        period: "01/2021 - 01/2024",
        highlights: [],
      },
      {
        role: "Freelance Consultant",
        company: "Company B",
        period: "06/2021 - 06/2022",
        highlights: [],
      },
      {
        role: "Tech Lead",
        company: "Company C",
        period: "07/2023 - 07/2024",
        highlights: [],
      },
    ]);

    // Raw: 36 + 12 + 12 = 60 months (5.0 yrs)
    // Merged: 01/2021 -> 07/2024 = 42 months (3.5 yrs)
    // Overlapped: 18 months
    expect(breakdown.mergedYears).toBe(3.5);
    expect(breakdown.rawSumYears).toBe(5);
    expect(breakdown.overlappedMonths).toBe(18);
    expect(breakdown.intervals).toHaveLength(3);
  });

  it("excludes Education date ranges from work experience calculation", () => {
    const cvText = `
      Tran Gia Huy
      Education
      B.Sc. Computer Science | HCMC University of Technology (09/2019 - 06/2023)

      Work Experience
      Frontend Intern | Webify Lab (01/2024 - 07/2024)
      - Built React components with TypeScript
    `;

    const breakdown = computeExperienceTimeline(cvText);

    expect(breakdown.calculationMethod).toBe("interval_merge");
    expect(breakdown.mergedYears).toBe(0.5);
    expect(breakdown.overlappedMonths).toBe(0);
    expect(breakdown.intervals).toHaveLength(1);
    expect(breakdown.intervals[0].startYm).toBe("2024-01");
  });

  it("supports English month names, Vietnamese month formats, and dot/ISO formats", () => {
    const fixedNow = new Date(Date.UTC(2025, 0, 15)); // Jan 2025
    const cvText = `
      Kinh nghiệm làm việc
      Software Engineer @ Alpha (Jan 2022 - Mar 2023)
      Backend Developer @ Beta (Tháng 3/2023 - Hiện tại)
      Side Project Dev @ Gamma (06.2023 - 12.2023)
    `;

    const breakdown = computeExperienceTimeline(cvText, undefined, undefined, fixedNow);

    // Jan 2022 -> Mar 2023 = 14m; Mar 2023 -> Jan 2025 = 22m; Jun 2023 -> Dec 2023 = 6m
    // Raw = 42m (3.5 yrs); Merged = Jan 2022 -> Jan 2025 = 36m (3.0 yrs); Overlapped = 6m
    expect(breakdown.calculationMethod).toBe("interval_merge");
    expect(breakdown.mergedYears).toBe(3);
    expect(breakdown.rawSumYears).toBe(3.5);
    expect(breakdown.overlappedMonths).toBe(6);
    expect(breakdown.intervals).toHaveLength(3);
  });

  it("attaches experienceBreakdown in parseCvMock", () => {
    const cvText = `
      Le Minh
      Experience
      Engineer @ Co1 (01/2022 - 01/2024)
      Contractor @ Co2 (07/2022 - 07/2023)
    `;

    const parsed = parseCvMock(cvText, "vi");
    expect(parsed.totalYearsExperience).toBe(2);
    expect(parsed.experienceBreakdown).toBeDefined();
    expect(parsed.experienceBreakdown?.overlappedMonths).toBe(12);
    expect(parsed.experienceBreakdown?.rawSumYears).toBe(3);
  });

  it("overrides double-counted LLM totalYearsExperience using deterministic interval merging", async () => {
    const mockedGenerateObject = vi.mocked(generateObject);
    mockedGenerateObject.mockResolvedValueOnce({
      object: {
        candidateName: "Nguyen Duc Anh",
        // LLM naively sums 2.0 + 2.0 = 4.0 instead of merging overlap
        totalYearsExperience: 4.0,
        summary: "Backend developer with Node.js and PostgreSQL.",
        skills: ["Node.js", "PostgreSQL", "TypeScript"],
        experiences: [
          {
            role: "Backend Engineer",
            company: "Company A",
            period: "01/2022 - 01/2024",
            highlights: ["Built payment APIs"],
          },
          {
            role: "Part-time Backend Developer",
            company: "Company B",
            period: "01/2023 - 01/2025",
            highlights: ["Built analytics pipelines"],
          },
        ],
        projects: [],
      },
      usage: { promptTokens: 100, completionTokens: 80, totalTokens: 180 },
    } as never);

    const result = await withAiEnv(
      { DEEPSEEK_API_KEY: "test-key", GEMINI_API_KEY: "", OPENAI_API_KEY: "" },
      () =>
        parseCvProfile(
          "Nguyen Duc Anh\nExperience\nCompany A (01/2022 - 01/2024)\nCompany B (01/2023 - 01/2025)",
          "en",
        ),
    );

    // 01/2022 -> 01/2025 = 3.0 years merged (12 months overlap removed from LLM's 4.0)
    expect(result.provider).toBe("deepseek");
    expect(result.totalYearsExperience).toBe(3);
    expect(result.experienceBreakdown?.mergedYears).toBe(3);
    expect(result.experienceBreakdown?.rawSumYears).toBe(4);
    expect(result.experienceBreakdown?.overlappedMonths).toBe(12);
    expect(result.experienceBreakdown?.calculationMethod).toBe("interval_merge");
  });
});
