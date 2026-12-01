import { afterAll, describe, expect, it, vi } from "vitest";
import { generateObject } from "ai";
import { prisma } from "@/lib/db";
import {
  computeAnalysisInputHash,
  extractClientIp,
  hashIp,
  parsePositiveIntEnv,
} from "@/lib/rate-limit";
import { withAiEnv } from "./helpers/env";
import { POST as analyzePost } from "@/app/api/career-gap/analyze/route";

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ai")>();
  return {
    ...actual,
    generateObject: vi.fn(actual.generateObject),
  };
});

const createdAnalysisIds: string[] = [];
const usedIps: string[] = [];
const TEST_MARKER = `[TEST-CACHE-RATELIMIT-${Date.now()}]`;

function makeUniqueTestIp(): string {
  const octet = Math.floor(Math.random() * 200) + 10;
  const ip = `203.0.113.${octet}`;
  usedIps.push(ip);
  return ip;
}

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
    if (usedIps.length > 0) {
      await prisma.apiRateLimit.deleteMany({
        where: {
          key: { in: usedIps.map((ip) => `ip:${hashIp(ip)}`) },
        },
      });
    }
  } finally {
    await prisma.$disconnect();
  }
});

describe("rate-limit helpers", () => {
  it("parses positive integer env vars with fallback", () => {
    const key = "TEST_RATE_LIMIT_POS_INT";
    const prev = process.env[key];
    try {
      delete process.env[key];
      expect(parsePositiveIntEnv(key, 5)).toBe(5);

      process.env[key] = "12";
      expect(parsePositiveIntEnv(key, 5)).toBe(12);

      process.env[key] = "0";
      expect(parsePositiveIntEnv(key, 5)).toBe(5);

      process.env[key] = "-3";
      expect(parsePositiveIntEnv(key, 5)).toBe(5);

      process.env[key] = "abc";
      expect(parsePositiveIntEnv(key, 5)).toBe(5);
    } finally {
      if (prev === undefined) delete process.env[key];
      else process.env[key] = prev;
    }
  });

  it("extracts client IP from x-forwarded-for, x-real-ip, or falls back to local", () => {
    expect(
      extractClientIp(
        new Request("http://localhost:3000", {
          headers: { "x-forwarded-for": "198.51.100.1, 10.0.0.1" },
        }),
      ),
    ).toBe("198.51.100.1");

    expect(
      extractClientIp(
        new Request("http://localhost:3000", {
          headers: { "x-real-ip": "198.51.100.2" },
        }),
      ),
    ).toBe("198.51.100.2");

    expect(extractClientIp(new Request("http://localhost:3000"))).toBe("local");
  });

  it("produces deterministic normalized input hashes", () => {
    const h1 = computeAnalysisInputHash({
      cvText: "  Senior   TypeScript  developer ",
      targetRole: " Backend Engineer ",
      jobSlug: "Backend-Lead",
      jobLevel: "Senior",
      currentSkills: ["TypeScript", "React", "typescript"],
      requiredSkills: ["Node.js", "SQL"],
      locale: "en",
      provider: "gemini",
    });
    const h2 = computeAnalysisInputHash({
      cvText: "Senior TypeScript developer",
      targetRole: "backend engineer",
      jobSlug: "backend-lead",
      jobLevel: "senior",
      currentSkills: ["react", "TypeScript"],
      requiredSkills: ["sql", "node.js"],
      locale: "en",
      provider: "gemini",
    });
    expect(h1).toBe(h2);

    const hDifferentLevel = computeAnalysisInputHash({
      cvText: "Senior TypeScript developer",
      targetRole: "backend engineer",
      jobSlug: "backend-lead",
      jobLevel: "junior",
      currentSkills: ["react", "TypeScript"],
      requiredSkills: ["sql", "node.js"],
      locale: "en",
      provider: "gemini",
    });
    expect(hDifferentLevel).not.toBe(h1);

    const hWithJd = computeAnalysisInputHash({
      cvText: "Senior TypeScript developer",
      targetRole: "backend engineer",
      jobSlug: "backend-lead",
      jobLevel: "senior",
      jdText: "Looking for Senior Backend Engineer with PostgreSQL.",
      currentSkills: ["react", "TypeScript"],
      requiredSkills: ["sql", "node.js"],
      locale: "en",
      provider: "gemini",
    });
    expect(hWithJd).not.toBe(h1);

    const hWithRoadmapCtx = computeAnalysisInputHash({
      cvText: "Senior TypeScript developer",
      targetRole: "backend engineer",
      jobSlug: "backend-lead",
      jobLevel: "senior",
      currentSkills: ["react", "TypeScript"],
      requiredSkills: ["sql", "node.js"],
      roadmapContext: {
        hoursPerWeek: 5,
        targetWeeks: 4,
        companyType: "Startup",
      },
      locale: "en",
      provider: "gemini",
    });
    expect(hWithRoadmapCtx).not.toBe(h1);

    const hWithDifferentRoadmapCtx = computeAnalysisInputHash({
      cvText: "Senior TypeScript developer",
      targetRole: "backend engineer",
      jobSlug: "backend-lead",
      jobLevel: "senior",
      currentSkills: ["react", "TypeScript"],
      requiredSkills: ["sql", "node.js"],
      roadmapContext: {
        hoursPerWeek: 20,
        targetWeeks: 12,
        companyType: "Enterprise",
      },
      locale: "en",
      provider: "gemini",
    });
    expect(hWithDifferentRoadmapCtx).not.toBe(hWithRoadmapCtx);
  });
});

describe("input hash caching & Neon rate limiting", () => {
  it("returns cached: true on identical input, calls generateObject once, and does not deduct quota on cache hit", async () => {
    const testIp = makeUniqueTestIp();
    const mockedGenerate = vi.mocked(generateObject);
    mockedGenerate.mockClear();

    const makeLlmResponse = () => ({
      object: {
        skillAssessments: [
          {
            skill: "React",
            category: "must_have",
            requiredLevel: 3,
            candidateLevel: 3,
            evidenceQuote: "4 years React",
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
        summary: "Solid React base; learn Next.js.",
        roadmap: [
          {
            phase: "Phase 1 (Weeks 1-2)",
            title: "Next.js Fundamentals",
            priority: "High",
            estimatedHours: 18,
            skillsCovered: ["Next.js"],
            actionItems: ["Build App Router project"],
            resources: [
              {
                title: "Next.js Docs",
                url: "https://nextjs.org/docs",
                type: "Docs",
              },
            ],
          },
        ],
      },
    });

    mockedGenerate.mockResolvedValueOnce(makeLlmResponse() as never);
    mockedGenerate.mockResolvedValueOnce(makeLlmResponse() as never);

    await withAiEnv({ GEMINI_API_KEY: "mocked-gemini-cache-test" }, async () => {
      const payload = {
        targetRole: "Frontend Engineer",
        requiredSkills: ["React", "Next.js"],
        cvText: `${TEST_MARKER} 4 years React experience.`,
        currentSkills: ["React"],
        locale: "en",
      };

      const res1 = await analyzePost(
        new Request("http://localhost:3000/api/career-gap/analyze", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": testIp,
          },
          body: JSON.stringify(payload),
        }),
      );
      expect(res1.status).toBe(200);
      const data1 = (await res1.json()) as {
        analysis: { id: string; cached: boolean; totalGapHours: number };
        rateLimit: { limit: number; remaining: number };
      };
      createdAnalysisIds.push(data1.analysis.id);
      expect(data1.analysis.cached).toBe(false);
      expect(data1.analysis.totalGapHours).toBe(18);
      expect(data1.rateLimit.limit).toBe(5);
      expect(data1.rateLimit.remaining).toBe(4);
      expect(mockedGenerate).toHaveBeenCalledTimes(1);

      const cookiePair =
        (res1.headers.get("set-cookie") ?? "").split(";")[0] ?? "";

      // Second identical request -> cache hit, no extra generateObject call, does NOT deduct caller quota
      const res2 = await analyzePost(
        new Request("http://localhost:3000/api/career-gap/analyze", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": testIp,
            Cookie: cookiePair,
          },
          body: JSON.stringify(payload),
        }),
      );
      expect(res2.status).toBe(200);
      const data2 = (await res2.json()) as {
        analysis: { id: string; cached: boolean; totalGapHours: number };
        rateLimit: { limit: number; remaining: number };
      };
      expect(data2.analysis.cached).toBe(true);
      expect(data2.analysis.id).toBe(data1.analysis.id);
      expect(data2.rateLimit.limit).toBe(5);
      expect(data2.rateLimit.remaining).toBe(4);
      expect(mockedGenerate).toHaveBeenCalledTimes(1);

      const rateRowAfterHit = await prisma.apiRateLimit.findFirst({
        where: { key: `ip:${hashIp(testIp)}` },
      });
      expect(rateRowAfterHit?.count).toBe(1);

      // Changed cvText -> cache miss, calls generateObject again
      const res3 = await analyzePost(
        new Request("http://localhost:3000/api/career-gap/analyze", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": testIp,
            Cookie: cookiePair,
          },
          body: JSON.stringify({
            ...payload,
            cvText: `${TEST_MARKER} 5 years React experience.`,
          }),
        }),
      );
      expect(res3.status).toBe(200);
      const data3 = (await res3.json()) as {
        analysis: { id: string; cached: boolean };
      };
      createdAnalysisIds.push(data3.analysis.id);
      expect(data3.analysis.cached).toBe(false);
      expect(mockedGenerate).toHaveBeenCalledTimes(2);

      // Different session/account submitting the exact same input as `payload`:
      // saves AI call (cached: true), clones own row, and does NOT deduct its own quota
      const otherIp = makeUniqueTestIp();
      const crossRes = await analyzePost(
        new Request("http://localhost:3000/api/career-gap/analyze", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": otherIp,
          },
          body: JSON.stringify(payload),
        }),
      );
      expect(crossRes.status).toBe(200);
      const crossData = (await crossRes.json()) as {
        analysis: { id: string; cached: boolean };
        rateLimit: { limit: number; remaining: number };
      };
      createdAnalysisIds.push(crossData.analysis.id);
      expect(crossData.analysis.cached).toBe(true);
      expect(crossData.analysis.id).not.toBe(data1.analysis.id);
      expect(crossData.rateLimit.limit).toBe(5);
      expect(crossData.rateLimit.remaining).toBe(5);
      expect(mockedGenerate).toHaveBeenCalledTimes(2);

      await prisma.apiRateLimit.deleteMany({
        where: { key: `ip:${hashIp(otherIp)}` },
      });
    });
  });

  it("enforces RATE_LIMIT_ANON_DAILY and returns 429 with Retry-After", async () => {
    const testIp = makeUniqueTestIp();
    const prevLimit = process.env.RATE_LIMIT_ANON_DAILY;
    process.env.RATE_LIMIT_ANON_DAILY = "2";

    try {
      await withAiEnv({}, async () => {
        for (let i = 1; i <= 2; i++) {
          const res = await analyzePost(
            new Request("http://localhost:3000/api/career-gap/analyze", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-forwarded-for": testIp,
              },
              body: JSON.stringify({
                targetRole: "Backend Engineer",
                cvText: `${TEST_MARKER} Rate limit test run #${i} with Node.js.`,
                currentSkills: ["Node.js"],
                locale: "en",
              }),
            }),
          );
          expect(res.status).toBe(200);
          const body = (await res.json()) as { analysis: { id: string } };
          createdAnalysisIds.push(body.analysis.id);
        }

        // 3rd uncached request should be rate limited -> 429
        const blockedRes = await analyzePost(
          new Request("http://localhost:3000/api/career-gap/analyze", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-forwarded-for": testIp,
            },
            body: JSON.stringify({
              targetRole: "Backend Engineer",
              cvText: `${TEST_MARKER} Rate limit test run #3 with Node.js.`,
              currentSkills: ["Node.js"],
              locale: "en",
            }),
          }),
        );
        expect(blockedRes.status).toBe(429);
        const retryAfter = Number(blockedRes.headers.get("Retry-After"));
        expect(retryAfter).toBeGreaterThanOrEqual(1);
        const blockedBody = (await blockedRes.json()) as {
          error: string;
          retryAfterSeconds: number;
          limit: number;
          remaining: number;
        };
        expect(blockedBody.limit).toBe(2);
        expect(blockedBody.remaining).toBe(0);
        expect(blockedBody.retryAfterSeconds).toBe(retryAfter);

        // Cached request still succeeds even when rate limit is exhausted (remaining === 0)
        const cachedWhileExhausted = await analyzePost(
          new Request("http://localhost:3000/api/career-gap/analyze", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-forwarded-for": testIp,
            },
            body: JSON.stringify({
              targetRole: "Backend Engineer",
              cvText: `${TEST_MARKER} Rate limit test run #1 with Node.js.`,
              currentSkills: ["Node.js"],
              locale: "en",
            }),
          }),
        );
        expect(cachedWhileExhausted.status).toBe(200);
        const cachedBody = (await cachedWhileExhausted.json()) as {
          analysis: { id: string; cached: boolean };
          rateLimit: { limit: number; remaining: number };
        };
        createdAnalysisIds.push(cachedBody.analysis.id);
        expect(cachedBody.analysis.cached).toBe(true);
        expect(cachedBody.rateLimit.limit).toBe(2);
        expect(cachedBody.rateLimit.remaining).toBe(0);
      });
    } finally {
      if (prevLimit === undefined) delete process.env.RATE_LIMIT_ANON_DAILY;
      else process.env.RATE_LIMIT_ANON_DAILY = prevLimit;
    }
  });
});
