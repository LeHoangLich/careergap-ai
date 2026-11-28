import { afterAll, describe, expect, it, vi } from "vitest";
import { generateObject } from "ai";
import { prisma } from "@/lib/db";
import { parseJdMock, parseJobDescription } from "@/lib/jd-parser";
import { hashIp } from "@/lib/rate-limit";
import { POST as parseJdPost } from "@/app/api/career-gap/parse-jd/route";
import { withAiEnv } from "./helpers/env";

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ai")>();
  return {
    ...actual,
    generateObject: vi.fn(actual.generateObject),
  };
});

const TEST_IP = `203.0.113.${Math.floor(Math.random() * 200) + 10}`;

afterAll(async () => {
  try {
    await prisma.apiRateLimit.deleteMany({
      where: {
        key: `jd-parse:ip:${hashIp(TEST_IP)}`,
      },
    });
  } finally {
    await prisma.$disconnect();
  }
});

describe("parseJdMock", () => {
  it("parses English JD, splits must-have vs nice-to-have with zero overlap, and extracts years/level", () => {
    const enJd = `
      # Senior Backend Engineer
      We are looking for a backend engineer with 4+ years of experience.

      Requirements:
      - Strong TypeScript, Node.js, PostgreSQL, and Docker experience.
      - REST API design and automated testing.

      Nice to have:
      - Kubernetes, Redis, and AWS experience.
      - Docker in production is a bonus.
    `;

    const parsed = parseJdMock(enJd, "en");

    expect(parsed.provider).toBe("mock");
    expect(parsed.roleTitle).toBe("Senior Backend Engineer");
    expect(parsed.detectedLevel).toBe("Senior");
    expect(parsed.minYearsExperience).toBe(4);
    expect(parsed.mustHaveSkills).toEqual(
      expect.arrayContaining(["TypeScript", "Node.js", "PostgreSQL", "Docker"]),
    );
    expect(parsed.niceToHaveSkills).toEqual(
      expect.arrayContaining(["Kubernetes", "Redis", "AWS"]),
    );
    // Docker appeared in both sections — must NOT be duplicated in niceToHaveSkills
    expect(parsed.niceToHaveSkills).not.toContain("Docker");
    const mustLower = new Set(parsed.mustHaveSkills.map((s) => s.toLowerCase()));
    for (const nice of parsed.niceToHaveSkills) {
      expect(mustLower.has(nice.toLowerCase())).toBe(false);
    }
    expect(parsed.summary.length).toBeGreaterThan(10);
  });

  it("parses Vietnamese JD, splits Yêu cầu vs Ưu tiên/Điểm cộng, and infers level", () => {
    const viJd = `
      **Kỹ sư Frontend React / Next.js**
      Yêu cầu công việc:
      - Tối thiểu 2 năm kinh nghiệm làm việc với React, Next.js, TypeScript và Tailwind CSS.
      - Có kinh nghiệm làm việc với Git.

      Điểm cộng (Ưu tiên):
      - Biết Docker, GraphQL hoặc Redis.
      - Đã từng dùng TypeScript trong dự án lớn.
    `;

    const parsed = parseJdMock(viJd, "vi");

    expect(parsed.provider).toBe("mock");
    expect(parsed.roleTitle).toBe("Kỹ sư Frontend React / Next.js");
    expect(parsed.detectedLevel).toBe("Mid");
    expect(parsed.minYearsExperience).toBe(2);
    expect(parsed.mustHaveSkills).toEqual(
      expect.arrayContaining(["React", "Next.js", "TypeScript", "Tailwind CSS"]),
    );
    expect(parsed.niceToHaveSkills).toEqual(
      expect.arrayContaining(["Docker", "GraphQL", "Redis"]),
    );
    expect(parsed.niceToHaveSkills).not.toContain("TypeScript");
    expect(parsed.summary).toContain("Kỹ sư Frontend React / Next.js");
  });
});

describe("parseJobDescription (LLM & fallback)", () => {
  it("uses DeepSeek when configured, normalizes level, and removes overlap", async () => {
    vi.mocked(generateObject).mockResolvedValueOnce({
      object: {
        roleTitle: "## Staff Platform Engineer",
        detectedLevel: "Staff Engineer",
        minYearsExperience: 7,
        mustHaveSkills: ["Kubernetes", "Go", "kubernetes"],
        niceToHaveSkills: ["Terraform", "Go", "AWS"],
        summary: "Lead platform engineering role focused on Kubernetes and Go.",
      },
    } as never);

    await withAiEnv({ DEEPSEEK_API_KEY: "mocked-deepseek-key" }, async () => {
      const result = await parseJobDescription(
        "Staff Platform Engineer with 7+ years in Kubernetes and Go. Preferred: Terraform, AWS.",
        "en",
      );

      expect(result.provider).toBe("deepseek");
      expect(result.roleTitle).toBe("Staff Platform Engineer");
      expect(result.detectedLevel).toBe("Lead");
      expect(result.minYearsExperience).toBe(7);
      expect(result.mustHaveSkills).toEqual(["Kubernetes", "Go"]);
      expect(result.niceToHaveSkills).toEqual(["Terraform", "AWS"]);
    });
  });

  it("uses Gemini when configured", async () => {
    vi.mocked(generateObject).mockResolvedValueOnce({
      object: {
        roleTitle: "Junior Python Developer",
        detectedLevel: "Junior",
        minYearsExperience: 1,
        mustHaveSkills: ["Python", "FastAPI"],
        niceToHaveSkills: ["Docker"],
        summary: "Entry-to-junior Python backend role.",
      },
    } as never);

    await withAiEnv({ GEMINI_API_KEY: "mocked-gemini-key" }, async () => {
      const result = await parseJobDescription(
        "Junior Python Developer with 1 year experience in Python and FastAPI. Bonus: Docker.",
        "en",
      );

      expect(result.provider).toBe("gemini");
      expect(result.detectedLevel).toBe("Junior");
      expect(result.minYearsExperience).toBe(1);
    });
  });

  it("falls back gracefully to parseJdMock when LLM call throws a network error", async () => {
    vi.mocked(generateObject).mockRejectedValueOnce(new Error("Network timeout"));

    await withAiEnv({ DEEPSEEK_API_KEY: "mocked-deepseek-key" }, async () => {
      const result = await parseJobDescription(
        "Senior Fullstack Engineer\n3+ years with React, Node.js, PostgreSQL.\nNice to have: Redis.",
        "en",
      );

      expect(result.provider).toBe("mock");
      expect(result.detectedLevel).toBe("Senior");
      expect(result.minYearsExperience).toBe(3);
      expect(result.mustHaveSkills).toEqual(
        expect.arrayContaining(["React", "Node.js", "PostgreSQL"]),
      );
      expect(result.niceToHaveSkills).toEqual(expect.arrayContaining(["Redis"]));
    });
  });
});

describe("POST /api/career-gap/parse-jd", () => {
  it("returns 400 on short or blank JD (<30 chars)", async () => {
    const req = new Request("http://localhost/api/career-gap/parse-jd", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": TEST_IP,
      },
      body: JSON.stringify({ jdText: "   too short   " }),
    });

    const res = await parseJdPost(req);
    expect(res.status).toBe(400);
    const json = (await res.json()) as { error: string };
    expect(json.error.length).toBeGreaterThan(0);
  });

  it("returns 400 on malformed or non-object JSON", async () => {
    const req = new Request("http://localhost/api/career-gap/parse-jd", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": TEST_IP,
      },
      body: JSON.stringify(["not", "an", "object"]),
    });

    const res = await parseJdPost(req);
    expect(res.status).toBe(400);
  });

  it("returns 200 with parsed JD and rateLimit metadata on valid JD", async () => {
    await withAiEnv({}, async () => {
      const req = new Request("http://localhost/api/career-gap/parse-jd", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": TEST_IP,
        },
        body: JSON.stringify({
          jdText:
            "Mid-level Backend Engineer\nWe need 3+ years of Node.js, TypeScript, and PostgreSQL.\nPreferred: Kubernetes and Redis.",
          locale: "en",
        }),
      });

      const res = await parseJdPost(req);
      expect(res.status).toBe(200);
      const json = (await res.json()) as {
        parsed: {
          roleTitle: string;
          detectedLevel: string;
          minYearsExperience: number | null;
          mustHaveSkills: string[];
          niceToHaveSkills: string[];
          provider: string;
        };
        rateLimit: {
          limit: number;
          remaining: number;
          retryAfterSeconds: number;
        };
      };

      expect(json.parsed.roleTitle).toBe("Mid-level Backend Engineer");
      expect(json.parsed.detectedLevel).toBe("Mid");
      expect(json.parsed.minYearsExperience).toBe(3);
      expect(json.parsed.mustHaveSkills).toEqual(
        expect.arrayContaining(["Node.js", "TypeScript", "PostgreSQL"]),
      );
      expect(json.parsed.niceToHaveSkills).toEqual(
        expect.arrayContaining(["Kubernetes", "Redis"]),
      );
      expect(json.parsed.provider).toBe("mock");
      expect(json.rateLimit.limit).toBeGreaterThan(0);
      expect(json.rateLimit.remaining).toBeLessThan(json.rateLimit.limit);
      expect(json.rateLimit.retryAfterSeconds).toBeGreaterThan(0);
    });
  });
});
