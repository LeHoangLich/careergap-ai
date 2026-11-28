import { afterAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/db";
import { AUTH_COOKIE } from "@/lib/i18n";
import {
  analyzeCareerGap,
  analyzeGapMock,
  extractSkillsFromText,
  validateGapInput,
} from "@/lib/gap-analyzer";
import { POST as analyzePost } from "@/app/api/career-gap/analyze/route";
import { GET as historyGet } from "@/app/api/career-gap/history/route";

const createdAnalysisIds: string[] = [];
const TEST_MARKER = "[TEST-GAP-ANALYZER-MARKER]";

afterAll(async () => {
  try {
    await prisma.careerGapAnalysis.deleteMany({
      where: {
        OR: [
          { id: { in: createdAnalysisIds } },
          { cvText: { contains: TEST_MARKER } },
        ],
      },
    });
  } finally {
    await prisma.$disconnect();
  }
});

describe("extractSkillsFromText", () => {
  it("extracts special-character and standard skills accurately with boundary matching", () => {
    const extracted = extractSkillsFromText(
      "Experienced in C#, .NET, C++, Next.js, and AWS Cloud",
    );

    expect(extracted).toEqual(
      expect.arrayContaining(["C#", ".NET", "C++", "Next.js", "AWS", "Cloud"]),
    );
  });

  it("does not false-match Java inside JavaScript or AI inside English prose words", () => {
    const extracted = extractSkillsFromText(
      "Built responsive detail views and email templates with JavaScript, Tailwind CSS, Node.js, and CI/CD.",
    );

    expect(extracted).toEqual(
      expect.arrayContaining(["JavaScript", "Tailwind CSS", "Node.js", "CI/CD"]),
    );
    expect(extracted).not.toContain("Java");
    expect(extracted).not.toContain("AI");
  });
});

describe("validateGapInput", () => {
  it("rejects empty CV text combined with empty currentSkills", () => {
    const result = validateGapInput({
      targetRole: "Backend Engineer",
      cvText: "   ",
      currentSkills: [],
    });

    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.error.length).toBeGreaterThan(0);
    }
  });

  it("rejects missing or blank targetRole", () => {
    const result = validateGapInput({
      targetRole: "  ",
      cvText: "5 years of Python and Docker",
      currentSkills: ["Python"],
    });

    expect(result.valid).toBe(false);
  });

  it("accepts valid targetRole when either cvText or currentSkills is provided", () => {
    expect(
      validateGapInput({
        targetRole: "Frontend Engineer",
        cvText: "",
        currentSkills: ["React"],
      }),
    ).toEqual({ valid: true });

    expect(
      validateGapInput({
        targetRole: "Backend Engineer",
        cvText: "Experienced with PostgreSQL and Golang",
        currentSkills: [],
      }),
    ).toEqual({ valid: true });
  });
});

describe("analyzeGapMock & analyzeCareerGap", () => {
  it("computes deterministic mock analysis with matched, weak, and missing skills plus localized roadmap", async () => {
    const originalGemini = process.env.GEMINI_API_KEY;
    const originalOpenAi = process.env.OPENAI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;

    try {
      const result = await analyzeCareerGap({
        targetRole: "Lead C# / .NET Cloud Architect",
        requiredSkills: ["C#", ".NET", "Cloud", "Security", "SQL"],
        cvText:
          "5 years building enterprise APIs in C# and .NET. Familiar with SQL databases and Docker.",
        currentSkills: ["Git"],
        locale: "vi",
      });

      expect(result.provider).toBe("mock");
      expect(result.matchScore).toBeGreaterThanOrEqual(0);
      expect(result.matchScore).toBeLessThanOrEqual(100);
      expect(Number.isInteger(result.matchScore)).toBe(true);
      expect(result.matchedSkills).toEqual(["C#", ".NET"]);
      expect(result.weakSkills).toEqual(["SQL"]);
      expect(result.missingSkills).toEqual(["Cloud", "Security"]);
      expect(result.extractedCvSkills).toEqual(
        expect.arrayContaining(["C#", ".NET", "SQL", "Docker"]),
      );
      expect(result.summary.length).toBeGreaterThan(20);
      expect(result.roadmap.length).toBeGreaterThanOrEqual(3);
      expect(result.roadmap.length).toBeLessThanOrEqual(4);
      expect(result.roadmap[0]?.resources.length).toBeGreaterThan(0);
    } finally {
      if (originalGemini !== undefined) process.env.GEMINI_API_KEY = originalGemini;
      if (originalOpenAi !== undefined) process.env.OPENAI_API_KEY = originalOpenAi;
    }
  });

  it("infers canonical skills for custom targetRole when requiredSkills is empty", () => {
    const result = analyzeGapMock({
      targetRole: "Senior AI & Machine Learning Engineer",
      requiredSkills: [],
      currentSkills: ["Python"],
      locale: "en",
    });

    expect(result.provider).toBe("mock");
    expect(result.matchedSkills).toContain("Python");
    expect(result.missingSkills.length).toBeGreaterThan(0);
    expect(result.roadmap.length).toBeGreaterThanOrEqual(3);
  });

  it("falls back gracefully to mock provider when LLM call fails instead of throwing 500", async () => {
    const originalGemini = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = "invalid-key-for-offline-fallback-test";
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Simulated network failure"));

    try {
      const result = await analyzeCareerGap({
        targetRole: "Backend Engineer",
        requiredSkills: ["Golang", "Kubernetes", "PostgreSQL"],
        currentSkills: ["Golang"],
      });

      expect(result.provider).toBe("mock");
      expect(result.matchedSkills).toEqual(["Golang"]);
      expect(result.missingSkills).toEqual(["Kubernetes", "PostgreSQL"]);
    } finally {
      fetchSpy.mockRestore();
      if (originalGemini === undefined) {
        delete process.env.GEMINI_API_KEY;
      } else {
        process.env.GEMINI_API_KEY = originalGemini;
      }
    }
  });
});

describe("Career Gap API routes (/api/career-gap/analyze & /api/career-gap/history)", () => {
  it("returns 400 when both cvText and currentSkills are empty", async () => {
    const req = new Request("http://localhost:3000/api/career-gap/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetRole: "Backend Engineer",
        cvText: "   ",
        currentSkills: [],
      }),
    });

    const res = await analyzePost(req);
    expect(res.status).toBe(400);
    const data = (await res.json()) as { error?: string };
    expect(typeof data.error).toBe("string");
  });

  it("persists CareerGapAnalysis in SQLite for a seeded job slug and returns parsed history", async () => {
    const req = new Request("http://localhost:3000/api/career-gap/analyze", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `${AUTH_COOKIE}=demo@careergapai.vn`,
      },
      body: JSON.stringify({
        jobId: "principal-csharp-dotnet-architect-motorola",
        cvText: `${TEST_MARKER} Senior engineer skilled in C#, .NET, and basic SQL.`,
        currentSkills: ["Git"],
        locale: "en",
      }),
    });

    const res = await analyzePost(req);
    expect(res.status).toBe(200);

    const payload = (await res.json()) as {
      analysis: {
        id: string;
        targetRole: string;
        jobId: string | null;
        matchScore: number;
        matchedSkills: string[];
        missingSkills: string[];
        weakSkills: string[];
        roadmap: unknown[];
        provider: string;
      };
    };

    expect(payload.analysis.id).toBeTruthy();
    createdAnalysisIds.push(payload.analysis.id);

    expect(payload.analysis.targetRole).toBe("Lead C# / .NET Cloud Architect");
    expect(payload.analysis.jobId).toBeTruthy();
    expect(payload.analysis.matchedSkills).toEqual(["C#", ".NET"]);
    expect(payload.analysis.weakSkills).toEqual(["SQL"]);
    expect(payload.analysis.missingSkills).toEqual(["Cloud", "Security"]);
    expect(payload.analysis.roadmap.length).toBeGreaterThanOrEqual(3);

    const historyReq = new Request("http://localhost:3000/api/career-gap/history", {
      method: "GET",
      headers: {
        Cookie: `${AUTH_COOKIE}=demo@careergapai.vn`,
      },
    });
    const historyRes = await historyGet(historyReq);
    expect(historyRes.status).toBe(200);

    const historyData = (await historyRes.json()) as {
      history: Array<{
        id: string;
        matchedSkills: string[];
        missingSkills: string[];
        weakSkills: string[];
        currentSkills: string[];
        roadmap: unknown[];
        job: { title: string; slug: string; company: { name: string } } | null;
      }>;
    };

    const savedItem = historyData.history.find(
      (item) => item.id === payload.analysis.id,
    );
    expect(savedItem).toBeDefined();
    expect(Array.isArray(savedItem?.matchedSkills)).toBe(true);
    expect(Array.isArray(savedItem?.missingSkills)).toBe(true);
    expect(Array.isArray(savedItem?.weakSkills)).toBe(true);
    expect(Array.isArray(savedItem?.currentSkills)).toBe(true);
    expect(Array.isArray(savedItem?.roadmap)).toBe(true);
    expect(savedItem?.job?.slug).toBe("principal-csharp-dotnet-architect-motorola");
    expect(savedItem?.job?.company.name).toBe("Motorola Solutions");

    // Anonymous history lookup (no AUTH_COOKIE) also returns latest analyses
    const anonHistoryRes = await historyGet(
      new Request("http://localhost:3000/api/career-gap/history"),
    );
    expect(anonHistoryRes.status).toBe(200);
    const anonHistoryData = (await anonHistoryRes.json()) as {
      history: Array<{ id: string }>;
    };
    expect(
      anonHistoryData.history.some((item) => item.id === payload.analysis.id),
    ).toBe(true);
  });
});
