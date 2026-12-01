import { afterAll, describe, expect, it, vi } from "vitest";
import { generateObject } from "ai";
import { prisma } from "@/lib/db";
import {
  formatParsedCvForPrompt,
  parseCvMock,
  parseCvProfile,
} from "@/lib/cv-parser";
import { hashIp } from "@/lib/rate-limit";
import { POST as parseCvPost } from "@/app/api/career-gap/parse-cv/route";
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
        key: `cv-parse:ip:${hashIp(TEST_IP)}`,
      },
    });
  } finally {
    await prisma.$disconnect();
  }
});

describe("parseCvMock", () => {
  it("calculates totalYearsExperience from date ranges, extracts candidateName, experiences, and projects with techStack", () => {
    const cvText = `
      Nguyen Van A
      Summary: Full-stack developer passionate about scalable web apps.

      Experience
      Backend Developer | Acme Corp (06/2022 - 06/2024)
      - Built REST APIs with Node.js, TypeScript, and PostgreSQL
      - Containerized services with Docker

      Senior Fullstack Engineer @ Beta Tech (07/2024 - Present)
      - Built Next.js and React dashboards

      Projects
      - CareerGap AI: Built with Next.js, TypeScript, and PostgreSQL for skill gap analysis.
      - Realtime Chat | Node.js, Redis, Docker
    `;

    const parsed = parseCvMock(cvText, "en");

    expect(parsed.provider).toBe("mock");
    expect(parsed.candidateName).toBe("Nguyen Van A");
    expect(parsed.totalYearsExperience).toBeGreaterThan(2);
    expect(parsed.totalYearsExperience).toBeLessThanOrEqual(40);
    expect(Number.isInteger(parsed.totalYearsExperience * 10)).toBe(true);
    expect(parsed.skills).toEqual(
      expect.arrayContaining([
        "Node.js",
        "TypeScript",
        "PostgreSQL",
        "Docker",
        "Next.js",
        "React",
        "Redis",
      ]),
    );
    expect(parsed.experiences.length).toBe(2);
    expect(parsed.experiences[0].role).toBe("Backend Developer");
    expect(parsed.experiences[0].company).toBe("Acme Corp");
    expect(parsed.experiences[0].period).toBe("06/2022 - 06/2024");
    expect(parsed.experiences[0].highlights.length).toBe(2);

    expect(parsed.projects.length).toBe(2);
    expect(parsed.projects[0].name).toBe("CareerGap AI");
    expect(parsed.projects[0].techStack).toEqual(
      expect.arrayContaining(["Next.js", "TypeScript", "PostgreSQL"]),
    );
    expect(parsed.projects[1].name).toBe("Realtime Chat");
    expect(parsed.projects[1].techStack).toEqual(
      expect.arrayContaining(["Node.js", "Redis", "Docker"]),
    );
    expect(parsed.summary.length).toBeGreaterThan(10);
  });

  it("ignores section headings as candidateName and falls back to explicit years regex", () => {
    const viCv = `
      Kinh nghiệm
      Có 3.5+ năm kinh nghiệm phát triển ứng dụng Python, Docker và AWS.

      Dự án
      - Hệ thống phân tích dữ liệu: Sử dụng Python, PostgreSQL và AWS.
    `;

    const parsed = parseCvMock(viCv, "vi");

    expect(parsed.candidateName).toBeNull();
    expect(parsed.totalYearsExperience).toBe(3.5);
    expect(parsed.projects.length).toBe(1);
    expect(parsed.projects[0].techStack).toEqual(
      expect.arrayContaining(["Python", "PostgreSQL", "AWS"]),
    );
    expect(parsed.summary).toContain("3.5");
  });

  it("does not treat action-verb or sentence clauses after a dash as company and preserves them in highlights", () => {
    const cvText = `
      Experience
      • Senior Full-Stack Engineer — Architected customer-facing portals with Next.js and TypeScript.
      Backend Engineer - Xây dựng hệ thống microservice hiệu năng cao
      Platform Engineer — Acme Corp (01/2023 - Present)
    `;

    const parsed = parseCvMock(cvText, "en");

    expect(parsed.experiences.length).toBe(3);

    expect(parsed.experiences[0].role).toBe("Senior Full-Stack Engineer");
    expect(parsed.experiences[0].company).toBe("");
    expect(parsed.experiences[0].highlights).toEqual([
      "Architected customer-facing portals with Next.js and TypeScript.",
    ]);

    expect(parsed.experiences[1].role).toBe("Backend Engineer");
    expect(parsed.experiences[1].company).toBe("");
    expect(parsed.experiences[1].highlights).toEqual([
      "Xây dựng hệ thống microservice hiệu năng cao",
    ]);

    expect(parsed.experiences[2].role).toBe("Platform Engineer");
    expect(parsed.experiences[2].company).toBe("Acme Corp");
    expect(parsed.experiences[2].period).toBe("01/2023 - Present");
  });
});

describe("formatParsedCvForPrompt", () => {
  it("formats candidate, experience, summary, skills, experiences, and projects into a compact block", () => {
    const formatted = formatParsedCvForPrompt({
      candidateName: "Tran Thi B",
      totalYearsExperience: 3.2,
      summary: "Backend engineer specializing in TypeScript and PostgreSQL.",
      skills: ["TypeScript", "Node.js", "PostgreSQL"],
      experiences: [
        {
          role: "Backend Engineer",
          company: "TechCo",
          period: "01/2022 - 03/2025",
          highlights: ["Designed REST APIs"],
        },
      ],
      projects: [
        {
          name: "Billing Service",
          techStack: ["TypeScript", "PostgreSQL"],
          summary: "Automated invoicing pipeline.",
        },
      ],
      provider: "mock",
    });

    expect(formatted).toContain("Candidate: Tran Thi B");
    expect(formatted).toContain("Total Experience: 3.2 years");
    expect(formatted).toContain("Skills: TypeScript, Node.js, PostgreSQL");
    expect(formatted).toContain("Backend Engineer @ TechCo (01/2022 - 03/2025)");
    expect(formatted).toContain("Billing Service [Tech: TypeScript, PostgreSQL]");
  });
});

describe("parseCvProfile (LLM & fallback)", () => {
  it("uses DeepSeek when configured, merges canonical skills, and clamps/rounds years", async () => {
    vi.mocked(generateObject).mockResolvedValueOnce({
      object: {
        candidateName: "  Le Van C  ",
        totalYearsExperience: 45.67,
        summary: "Experienced cloud and Kubernetes engineer.",
        skills: ["Kubernetes", "Terraform", "kubernetes"],
        experiences: [
          {
            role: "Platform Engineer",
            company: "CloudInc",
            period: "2020 - Present",
            highlights: ["Managed EKS clusters"],
          },
        ],
        projects: [
          {
            name: "Infra Automation",
            techStack: ["Terraform"],
            summary: "Automated AWS provisioning with Docker.",
          },
        ],
      },
    } as never);

    await withAiEnv({ DEEPSEEK_API_KEY: "mocked-deepseek-key" }, async () => {
      const result = await parseCvProfile(
        "Le Van C\nPlatform Engineer using Kubernetes, AWS, and Docker since 2020.",
        "en",
      );

      expect(result.provider).toBe("deepseek");
      expect(result.candidateName).toBe("Le Van C");
      expect(result.totalYearsExperience).toBe(40);
      expect(result.skills).toEqual(
        expect.arrayContaining(["Kubernetes", "Terraform", "AWS", "Docker"]),
      );
      expect(result.projects[0].techStack).toEqual(
        expect.arrayContaining(["Terraform", "AWS", "Docker"]),
      );
    });
  });

  it("falls back gracefully to parseCvMock when LLM call throws an error", async () => {
    vi.mocked(generateObject).mockRejectedValueOnce(new Error("API error"));

    await withAiEnv({ DEEPSEEK_API_KEY: "mocked-deepseek-key" }, async () => {
      const result = await parseCvProfile(
        "Pham Van D\nExperience\nDeveloper | StudioX (01/2021 - 01/2024)\n- React and TypeScript",
        "en",
      );

      expect(result.provider).toBe("mock");
      expect(result.candidateName).toBe("Pham Van D");
      expect(result.totalYearsExperience).toBe(3);
      expect(result.skills).toEqual(
        expect.arrayContaining(["React", "TypeScript"]),
      );
    });
  });
});

describe("POST /api/career-gap/parse-cv", () => {
  it("returns 400 on short or blank CV (<30 chars)", async () => {
    const req = new Request("http://localhost/api/career-gap/parse-cv", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": TEST_IP,
      },
      body: JSON.stringify({ cvText: "   too short   " }),
    });

    const res = await parseCvPost(req);
    expect(res.status).toBe(400);
    const json = (await res.json()) as { error: string };
    expect(json.error.length).toBeGreaterThan(0);
  });

  it("returns 400 on non-object JSON body", async () => {
    const req = new Request("http://localhost/api/career-gap/parse-cv", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": TEST_IP,
      },
      body: JSON.stringify(["invalid"]),
    });

    const res = await parseCvPost(req);
    expect(res.status).toBe(400);
  });

  it("returns 200 with parsed CV profile and rateLimit metadata on valid CV", async () => {
    await withAiEnv({}, async () => {
      const req = new Request("http://localhost/api/career-gap/parse-cv", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": TEST_IP,
        },
        body: JSON.stringify({
          cvText:
            "Hoang Van E\nExperience\nFrontend Engineer | WebCo (06/2022 - 06/2024)\n- Built React, Next.js, and TypeScript apps.\nProjects\n- Portfolio: Next.js and Tailwind CSS.",
          locale: "en",
        }),
      });

      const res = await parseCvPost(req);
      expect(res.status).toBe(200);
      const json = (await res.json()) as {
        parsed: {
          candidateName: string | null;
          totalYearsExperience: number;
          skills: string[];
          provider: string;
        };
        rateLimit: {
          limit: number;
          remaining: number;
          retryAfterSeconds: number;
        };
      };

      expect(json.parsed.candidateName).toBe("Hoang Van E");
      expect(json.parsed.totalYearsExperience).toBe(2);
      expect(json.parsed.skills).toEqual(
        expect.arrayContaining(["React", "Next.js", "TypeScript", "Tailwind CSS"]),
      );
      expect(json.parsed.provider).toBe("mock");
      expect(json.rateLimit.limit).toBeGreaterThan(0);
      expect(json.rateLimit.remaining).toBeLessThan(json.rateLimit.limit);
      expect(json.rateLimit.retryAfterSeconds).toBeGreaterThan(0);
    });
  });
});
