import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { generateObject } from "ai";
import { prisma } from "@/lib/db";
import { ANON_SESSION_COOKIE, AUTH_COOKIE } from "@/lib/i18n";
import { withAiEnv } from "./helpers/env";
import {
  analyzeCareerGap,
  analyzeGapMock,
  extractSkillsFromText,
  resolveVerifiedResourceUrl,
  sanitizeResourceUrl,
  validateGapInput,
} from "@/lib/gap-analyzer";
import { DEFAULT_SKILL_RUBRICS } from "@/lib/rubric";
import { POST as demoAuthPost } from "@/app/api/auth/demo/route";
import { POST as analyzePost } from "@/app/api/career-gap/analyze/route";
import { GET as historyGet } from "@/app/api/career-gap/history/route";

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ai")>();
  return {
    ...actual,
    generateObject: vi.fn(actual.generateObject),
  };
});

const createdAnalysisIds: string[] = [];
const TEST_MARKER = "[TEST-GAP-ANALYZER-MARKER]";
const TEST_IP = `203.0.113.${Math.floor(Math.random() * 200) + 10}`;

const prevUserLimit = process.env.RATE_LIMIT_USER_DAILY;

beforeAll(() => {
  process.env.RATE_LIMIT_USER_DAILY = "1000";
});

afterAll(async () => {
  if (prevUserLimit === undefined) delete process.env.RATE_LIMIT_USER_DAILY;
  else process.env.RATE_LIMIT_USER_DAILY = prevUserLimit;

  try {
    await prisma.careerGapAnalysis.deleteMany({
      where: {
        OR: [
          { id: { in: createdAnalysisIds } },
          { cvText: { contains: TEST_MARKER } },
        ],
      },
    });
    const { hashIp } = await import("@/lib/rate-limit");
    const demoUser = await prisma.user.findUnique({
      where: { email: "demo@careergapai.vn" },
      select: { id: true },
    });
    await prisma.apiRateLimit.deleteMany({
      where: {
        key: {
          in: [
            `ip:${hashIp(TEST_IP)}`,
            ...(demoUser ? [`user:${demoUser.id}`] : []),
          ],
        },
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
    await withAiEnv({}, async () => {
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
    });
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

  it("scores the same basic CV higher at Junior with a Junior rubric than at Senior with a Senior rubric", () => {
    const juniorRubric = DEFAULT_SKILL_RUBRICS.find(
      (r) => r.roleFamily === "backend" && r.level === "Junior",
    );
    const seniorRubric = DEFAULT_SKILL_RUBRICS.find(
      (r) => r.roleFamily === "backend" && r.level === "Senior",
    );
    expect(juniorRubric).toBeDefined();
    expect(seniorRubric).toBeDefined();

    const juniorResult = analyzeGapMock({
      targetRole: "Backend Engineer",
      jobLevel: "Junior",
      requiredSkills: ["PostgreSQL", "Docker"],
      cvText: "Built CRUD APIs with PostgreSQL and Docker.",
      rubric: juniorRubric,
      locale: "en",
    });

    const seniorResult = analyzeGapMock({
      targetRole: "Backend Engineer",
      jobLevel: "Senior",
      requiredSkills: ["PostgreSQL", "Docker"],
      cvText: "Built CRUD APIs with PostgreSQL and Docker.",
      rubric: seniorRubric,
      locale: "en",
    });

    expect(juniorResult.matchScore).toBeGreaterThan(seniorResult.matchScore);
    expect(juniorResult.matchedSkills).toEqual(["PostgreSQL", "Docker"]);
    expect(seniorResult.weakSkills).toEqual(["PostgreSQL", "Docker"]);
  });

  it("assigns must_have and nice_to_have categories in skillAssessments from mustHaveSkills and niceToHaveSkills", () => {
    const result = analyzeGapMock({
      targetRole: "Backend Engineer",
      requiredSkills: [],
      mustHaveSkills: ["PostgreSQL", "Docker"],
      niceToHaveSkills: ["Docker", "Kubernetes", "Redis"],
      cvText: "5 years production PostgreSQL and Docker.",
      locale: "en",
    });

    const bySkill = new Map(
      result.skillAssessments.map((item) => [item.skill, item.category]),
    );
    expect(bySkill.get("PostgreSQL")).toBe("must_have");
    expect(bySkill.get("Docker")).toBe("must_have");
    expect(bySkill.get("Kubernetes")).toBe("nice_to_have");
    expect(bySkill.get("Redis")).toBe("nice_to_have");
  });

  it("reconciles mock roadmap estimatedHours to the RoadmapContext budget", () => {
    const result = analyzeGapMock({
      targetRole: "Senior Fullstack Engineer",
      requiredSkills: ["TypeScript", "React", "Next.js", "PostgreSQL", "Docker", "Kubernetes"],
      currentSkills: ["TypeScript"],
      roadmapContext: {
        hoursPerWeek: 5,
        targetWeeks: 4,
        companyType: "Startup",
      },
      locale: "en",
    });

    const totalHours = result.roadmap.reduce(
      (sum, milestone) => sum + milestone.estimatedHours,
      0,
    );
    expect(result.roadmap.length).toBeGreaterThanOrEqual(1);
    expect(totalHours).toBeLessThanOrEqual(20);
  });

  it("falls back gracefully to mock provider when LLM call fails instead of throwing 500", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Simulated network failure"));

    try {
      await withAiEnv(
        { GEMINI_API_KEY: "invalid-key-for-offline-fallback-test" },
        async () => {
          const result = await analyzeCareerGap({
            targetRole: "Backend Engineer",
            requiredSkills: ["Golang", "Kubernetes", "PostgreSQL"],
            currentSkills: ["Golang"],
          });

          expect(result.provider).toBe("mock");
          expect(result.matchedSkills).toEqual(["Golang"]);
          expect(result.missingSkills).toEqual(["Kubernetes", "PostgreSQL"]);
        },
      );
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("sanitizes unsafe or malformed resource URLs via sanitizeResourceUrl and LLM output", async () => {
    expect(sanitizeResourceUrl("javascript:alert(1)")).toBe("https://roadmap.sh");
    expect(sanitizeResourceUrl("data:text/html,<script>alert(1)</script>")).toBe(
      "https://roadmap.sh",
    );
    expect(sanitizeResourceUrl("vbscript:msgbox(1)")).toBe("https://roadmap.sh");
    expect(sanitizeResourceUrl("https://")).toBe("https://roadmap.sh");
    expect(sanitizeResourceUrl("   ")).toBe("https://roadmap.sh");
    expect(sanitizeResourceUrl("https://nextjs.org/docs")).toBe(
      "https://nextjs.org/docs",
    );
    expect(sanitizeResourceUrl("  http://localhost:3000/guide  ")).toBe(
      "http://localhost:3000/guide",
    );

    vi.mocked(generateObject).mockResolvedValueOnce({
      object: {
        skillAssessments: [
          {
            skill: "React",
            category: "must_have",
            requiredLevel: 3,
            candidateLevel: 3,
            evidenceQuote: "Listed in selected skills",
            estimatedGapHours: 0,
          },
          {
            skill: "Next.js",
            category: "must_have",
            requiredLevel: 3,
            candidateLevel: 0,
            evidenceQuote: null,
            estimatedGapHours: 18,
          },
        ],
        extractedCvSkills: ["React"],
        summary: "Good frontend foundation; add Next.js App Router experience.",
        roadmap: [
          {
            phase: "Phase 1 (Weeks 1-2)",
            title: "Next.js App Router",
            priority: "High",
            estimatedHours: 14,
            skillsCovered: ["Next.js"],
            actionItems: ["Build a Server Components app"],
            resources: [
              {
                title: "XSS Payload Link",
                url: "javascript:alert(1)",
                type: "Docs",
              },
              {
                title: "Official Next.js Docs",
                url: "https://nextjs.org/docs",
                type: "Docs",
              },
            ],
          },
          {
            phase: "Phase 2 (Weeks 3-4)",
            title: "Data Fetching & Caching",
            priority: "Medium",
            estimatedHours: 12,
            skillsCovered: ["Next.js"],
            actionItems: ["Configure ISR and streaming"],
            resources: [
              {
                title: "Data URI Link",
                url: "data:text/html,<h1>bad</h1>",
                type: "Course",
              },
            ],
          },
          {
            phase: "Phase 3 (Weeks 5-6)",
            title: "Production Capstone",
            priority: "Optional",
            estimatedHours: 16,
            skillsCovered: ["React", "Next.js"],
            actionItems: ["Deploy full-stack app"],
            resources: [
              {
                title: "Malformed URL",
                url: "https://",
                type: "Project",
              },
            ],
          },
        ],
      },
    } as never);

    await withAiEnv({ GEMINI_API_KEY: "mocked-gemini-key" }, async () => {
      const llmResult = await analyzeCareerGap({
        targetRole: "Frontend Engineer",
        requiredSkills: ["React", "Next.js"],
        currentSkills: ["React"],
      });

      expect(llmResult.provider).toBe("gemini");
      expect(llmResult.matchScore).toBe(50);
      expect(llmResult.matchedSkills).toEqual(["React"]);
      expect(llmResult.missingSkills).toEqual(["Next.js"]);
      expect(llmResult.totalGapHours).toBe(18);
      expect(llmResult.skillAssessments).toHaveLength(2);
      expect(llmResult.roadmap[0]?.resources[0]?.url).toBe("https://roadmap.sh");
      expect(llmResult.roadmap[0]?.resources[1]?.url).toBe(
        "https://nextjs.org/docs",
      );
      expect(llmResult.roadmap[1]?.resources[0]?.url).toBe("https://roadmap.sh");
      expect(llmResult.roadmap[2]?.resources[0]?.url).toBe("https://roadmap.sh");
    });
  });

  it("uses DeepSeek provider when DEEPSEEK_API_KEY is configured and sanitizes URLs", async () => {
    vi.mocked(generateObject).mockResolvedValueOnce({
      object: {
        skillAssessments: [
          {
            skill: "TypeScript",
            category: "must_have",
            requiredLevel: 3,
            candidateLevel: 3,
            evidenceQuote: "Listed in selected skills",
            estimatedGapHours: 0,
          },
          {
            skill: "Kubernetes",
            category: "must_have",
            requiredLevel: 3,
            candidateLevel: 0,
            evidenceQuote: null,
            estimatedGapHours: 20,
          },
        ],
        extractedCvSkills: ["TypeScript"],
        summary: "Strong TypeScript background; focus on Kubernetes next.",
        roadmap: [
          {
            phase: "Phase 1 (Weeks 1-2)",
            title: "Kubernetes Core",
            priority: "High",
            estimatedHours: 16,
            skillsCovered: ["Kubernetes"],
            actionItems: ["Deploy a multi-pod app"],
            resources: [
              {
                title: "Bad Scheme",
                url: "javascript:void(0)",
                type: "Docs",
              },
              {
                title: "Kubernetes Docs",
                url: "https://kubernetes.io/docs/home/",
                type: "Docs",
              },
            ],
          },
        ],
      },
    } as never);

    await withAiEnv({ DEEPSEEK_API_KEY: "mocked-deepseek-key" }, async () => {
      const result = await analyzeCareerGap({
        targetRole: "Backend Engineer",
        requiredSkills: ["TypeScript", "Kubernetes"],
        currentSkills: ["TypeScript"],
      });

      expect(result.provider).toBe("deepseek");
      expect(result.matchScore).toBe(50);
      expect(result.matchedSkills).toEqual(["TypeScript"]);
      expect(result.missingSkills).toEqual(["Kubernetes"]);
      expect(result.totalGapHours).toBe(20);
      expect(result.skillAssessments).toHaveLength(2);
      expect(result.roadmap[0]?.resources[0]?.url).toBe("https://roadmap.sh");
      expect(result.roadmap[0]?.resources[1]?.url).toBe(
        "https://kubernetes.io/docs/home/",
      );
    });
  });

  it("scores 0% with all required skills at candidateLevel 0 when CV is empty and currentSkills are unrelated to AI/MLOps", async () => {
    await withAiEnv({}, async () => {
      const result = await analyzeCareerGap({
        targetRole: "AI & MLOps Engineer",
        requiredSkills: ["AI", "MLOps", "PyTorch"],
        cvText: "",
        currentSkills: ["React", "Tailwind CSS"],
        locale: "en",
      });

      expect(result.provider).toBe("mock");
      expect(result.matchScore).toBe(0);
      expect(result.matchedSkills).toEqual([]);
      expect(result.weakSkills).toEqual([]);
      expect(result.missingSkills).toEqual(["AI", "MLOps", "PyTorch"]);
      expect(result.skillAssessments).toHaveLength(3);
      expect(result.skillAssessments.every((s) => s.candidateLevel === 0)).toBe(
        true,
      );
      expect(result.skillAssessments.every((s) => s.evidenceQuote === null)).toBe(
        true,
      );
    });
  });

  it("locks skillAssessments to required skills and forces un-evidenced LLM candidateLevel > 0 to 0", async () => {
    vi.mocked(generateObject).mockResolvedValueOnce({
      object: {
        skillAssessments: [
          {
            skill: "AI",
            category: "must_have",
            requiredLevel: 4,
            candidateLevel: 2,
            evidenceQuote: null,
            estimatedGapHours: 12,
          },
          {
            skill: "MLOps",
            category: "must_have",
            requiredLevel: 3,
            candidateLevel: 1,
            evidenceQuote: "Some fabricated quote not in CV",
            estimatedGapHours: 12,
          },
          {
            skill: "React", // unrelated skill not in requiredSkills
            category: "must_have",
            requiredLevel: 3,
            candidateLevel: 5,
            evidenceQuote: null,
            estimatedGapHours: 0,
          },
          // PyTorch omitted by LLM -> should be synthesized with candidateLevel 0
        ],
        extractedCvSkills: [],
        summary: "Missing core AI and MLOps experience.",
        roadmap: [
          {
            phase: "Phase 1 (Weeks 1-4)",
            title: "AI & MLOps Foundations",
            priority: "High",
            estimatedHours: 24,
            skillsCovered: ["AI", "MLOps", "PyTorch"],
            actionItems: ["Build and deploy a PyTorch model with MLOps pipelines"],
            resources: [
              {
                title: "PyTorch Docs",
                url: "https://pytorch.org/docs/stable/index.html",
                type: "Docs",
              },
            ],
          },
        ],
      },
    } as never);

    await withAiEnv({ GEMINI_API_KEY: "mocked-gemini-key" }, async () => {
      const result = await analyzeCareerGap({
        targetRole: "AI & MLOps Engineer",
        requiredSkills: ["AI", "MLOps", "PyTorch"],
        cvText: "",
        currentSkills: ["React"],
        locale: "en",
      });

      expect(result.provider).toBe("gemini");
      expect(result.matchScore).toBe(0);
      expect(result.matchedSkills).toEqual([]);
      expect(result.weakSkills).toEqual([]);
      expect(result.missingSkills).toEqual(["AI", "MLOps", "PyTorch"]);
      expect(result.skillAssessments.map((s) => s.skill)).toEqual([
        "AI",
        "MLOps",
        "PyTorch",
      ]);
      expect(result.skillAssessments.every((s) => s.candidateLevel === 0)).toBe(
        true,
      );
      expect(result.skillAssessments.every((s) => s.evidenceQuote === null)).toBe(
        true,
      );
    });
  });
});

describe("Career Gap API routes (/api/career-gap/analyze & /api/career-gap/history)", () => {
  it("returns 400 when request body is JSON null or array on POST /api/career-gap/analyze", async () => {
    const nullRes = await analyzePost(
      new Request("http://localhost:3000/api/career-gap/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "null",
      }),
    );
    expect(nullRes.status).toBe(400);

    const arrayRes = await analyzePost(
      new Request("http://localhost:3000/api/career-gap/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "[]",
      }),
    );
    expect(arrayRes.status).toBe(400);
  });

  it("handles malformed percent-encoded cookies gracefully on /api/career-gap/history", async () => {
    const res = await historyGet(
      new Request("http://localhost:3000/api/career-gap/history", {
        method: "GET",
        headers: {
          Cookie: `${AUTH_COOKIE}=%E0%A4%A`,
        },
      }),
    );
    expect(res.status).toBe(200);
    const data = (await res.json()) as { history?: unknown[] };
    expect(Array.isArray(data.history)).toBe(true);
  });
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

    const res = await withAiEnv({}, () => analyzePost(req));
    expect(res.status).toBe(400);
    const data = (await res.json()) as { error?: string };
    expect(typeof data.error).toBe("string");
  });

  it("persists CareerGapAnalysis in DB for authenticated user and isolates history from unauthenticated or other sessions", async () => {
    const authRes = await demoAuthPost(
      new Request("http://localhost:3000/api/auth/demo", { method: "POST" }),
    );
    const authCookiePair = (authRes.headers.get("set-cookie") ?? "").split(";")[0] ?? "";

    const req = new Request("http://localhost:3000/api/career-gap/analyze", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: authCookiePair,
        "x-forwarded-for": TEST_IP,
      },
      body: JSON.stringify({
        jobId: "principal-csharp-dotnet-architect-motorola",
        cvText: `${TEST_MARKER} Senior engineer skilled in C#, .NET, and basic SQL.`,
        currentSkills: ["Git"],
        locale: "en",
      }),
    });

    const res = await withAiEnv({}, () => analyzePost(req));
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
        Cookie: authCookiePair,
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

    // Unauthenticated lookup (no cookies) must NOT leak other users' analyses
    const noCookieHistoryRes = await historyGet(
      new Request("http://localhost:3000/api/career-gap/history"),
    );
    expect(noCookieHistoryRes.status).toBe(200);
    expect(await noCookieHistoryRes.json()).toMatchObject({ history: [] });

    // Unsigned raw email cookie must NOT grant access to demo user's history
    const unsignedCookieRes = await historyGet(
      new Request("http://localhost:3000/api/career-gap/history", {
        headers: { Cookie: `${AUTH_COOKIE}=demo@careergapai.vn` },
      }),
    );
    expect(unsignedCookieRes.status).toBe(200);
    expect(await unsignedCookieRes.json()).toMatchObject({ history: [] });

    // Anonymous analysis gets its own cg_anon_session cookie and is isolated from other anon sessions
    const anonAnalyzeRes = await withAiEnv({}, () =>
      analyzePost(
        new Request("http://localhost:3000/api/career-gap/analyze", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": TEST_IP,
          },
          body: JSON.stringify({
            targetRole: "Backend Engineer",
            cvText: `${TEST_MARKER} Anonymous candidate with Node.js and PostgreSQL.`,
            currentSkills: ["Node.js"],
          }),
        }),
      ),
    );
    expect(anonAnalyzeRes.status).toBe(200);
    const anonAnalyzeData = (await anonAnalyzeRes.json()) as {
      analysis: { id: string };
    };
    createdAnalysisIds.push(anonAnalyzeData.analysis.id);

    const anonCookiePair =
      (anonAnalyzeRes.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    expect(anonCookiePair).toContain(`${ANON_SESSION_COOKIE}=`);

    const ownAnonHistory = await historyGet(
      new Request("http://localhost:3000/api/career-gap/history", {
        headers: { Cookie: anonCookiePair },
      }),
    );
    const ownAnonData = (await ownAnonHistory.json()) as {
      history: Array<{ id: string }>;
    };
    expect(
      ownAnonData.history.some((item) => item.id === anonAnalyzeData.analysis.id),
    ).toBe(true);
    expect(
      ownAnonData.history.some((item) => item.id === payload.analysis.id),
    ).toBe(false);

    const otherAnonHistory = await historyGet(
      new Request("http://localhost:3000/api/career-gap/history", {
        headers: { Cookie: `${ANON_SESSION_COOKIE}=${randomUUID()}` },
      }),
    );
    expect(await otherAnonHistory.json()).toMatchObject({ history: [] });
  }, 15000);

  it("replaces untrusted hallucinated resource URLs with verified skill documentation URLs", () => {
    expect(
      resolveVerifiedResourceUrl("https://nextjs.org/docs", ["Next.js"], "en"),
    ).toBe("https://nextjs.org/docs");
    expect(
      resolveVerifiedResourceUrl(
        "https://docs.docker.com/get-started/",
        ["Docker"],
        "en",
      ),
    ).toBe("https://docs.docker.com/get-started/");
    expect(
      resolveVerifiedResourceUrl(
        "https://hallucinated-blog-404.invalid/tutorial",
        ["Kubernetes"],
        "vi",
      ),
    ).toBe("https://kubernetes.io/docs/tutorials/");
    expect(
      resolveVerifiedResourceUrl("https://hallucinated-blog-404.invalid/x", [], "en"),
    ).toBe("https://roadmap.sh");
  });

  it("reports fallbackReason='no_api_key' when running analyzeCareerGap without LLM keys", async () => {
    const result = await withAiEnv({}, () =>
      analyzeCareerGap({
        targetRole: "Backend Engineer",
        requiredSkills: ["Node.js", "PostgreSQL"],
        cvText: "Backend engineer with 3 years experience in Node.js and PostgreSQL.",
        locale: "vi",
      }),
    );
    expect(result.provider).toBe("mock");
    expect(result.fallbackReason).toBe("no_api_key");
  });
});
