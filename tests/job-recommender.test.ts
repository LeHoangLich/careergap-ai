import { afterAll, describe, expect, it } from "vitest";
import { POST as recommendPost } from "@/app/api/jobs/recommend/route";
import { prisma } from "@/lib/db";
import { recommendJobsForCv } from "@/lib/job-recommender";
import { hashIp } from "@/lib/rate-limit";
import { withAiEnv } from "./helpers/env";

const TEST_IP = `203.0.113.${Math.floor(Math.random() * 150) + 50}`;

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

describe("recommendJobsForCv (deterministic ranking engine)", () => {
  const sampleJobs = [
    {
      id: "job-ai",
      slug: "ai-mlops-engineer",
      title: "AI & MLOps Engineer",
      city: "Ho Chi Minh",
      workMode: "Hybrid",
      level: "Senior",
      salaryMin: 2500,
      salaryMax: 4000,
      currency: "USD",
      skills: ["AI", "Python", "AWS", "Kubernetes"],
      company: { name: "AI Labs" },
    },
    {
      id: "job-fs",
      slug: "fullstack-ts-react",
      title: "Full-Stack TypeScript Engineer",
      city: "Ho Chi Minh",
      workMode: "Hybrid",
      level: "Mid-Senior",
      salaryMin: 1800,
      salaryMax: 2800,
      currency: "USD",
      skills: ["TypeScript", "React", "Next.js", "Node.js", "PostgreSQL"],
      company: { name: "Product Co" },
    },
    {
      id: "job-dotnet",
      slug: "backend-dotnet-csharp",
      title: "Backend .NET / C# Developer",
      city: "Ha Noi",
      workMode: "At Office",
      level: "Mid-Senior",
      salaryMin: 1600,
      salaryMax: 2500,
      currency: "USD",
      skills: ["C#", ".NET", "SQL", "Docker"],
      company: { name: "Bank Corp" },
    },
  ];

  it("ranks open jobs strictly descending by matchScore and separates matched/missing skills", () => {
    const cvText =
      "Mid Full-Stack Developer with 3 years experience in TypeScript, React, Next.js, Node.js, PostgreSQL, and Docker.";

    const ranked = recommendJobsForCv({
      parsedCv: {
        skills: ["TypeScript", "React", "Next.js", "Node.js", "PostgreSQL", "Docker"],
        totalYearsExperience: 3,
      },
      cvText,
      jobs: sampleJobs,
    });

    expect(ranked).toHaveLength(3);
    expect(ranked[0].slug).toBe("fullstack-ts-react");
    expect(ranked[0].matchScore).toBe(100);
    expect(ranked[0].fitTier).toBe("strong");
    expect(ranked[0].matchedSkills).toHaveLength(5);
    expect(ranked[0].missingSkills).toHaveLength(0);

    // Verify descending order
    expect(ranked[0].matchScore).toBeGreaterThanOrEqual(ranked[1].matchScore);
    expect(ranked[1].matchScore).toBeGreaterThanOrEqual(ranked[2].matchScore);
  });

  it("matches special-character skills (C#, .NET) accurately and does not false-match AI inside email/detail", () => {
    const cvText =
      "Backend engineer handling email notifications and detail views in C# and .NET with SQL Server.";

    const ranked = recommendJobsForCv({
      parsedCv: {
        skills: ["C#", ".NET", "SQL"],
        totalYearsExperience: 3,
      },
      cvText,
      jobs: sampleJobs,
    });

    const dotnetJob = ranked.find((j) => j.slug === "backend-dotnet-csharp")!;
    const aiJob = ranked.find((j) => j.slug === "ai-mlops-engineer")!;

    expect(dotnetJob.matchedSkills).toEqual(
      expect.arrayContaining(["C#", ".NET", "SQL"]),
    );
    expect(aiJob.matchedSkills).not.toContain("AI");
    expect(aiJob.matchScore).toBeLessThanOrEqual(15);
  });

  it("caps matchScore <= 15% when candidate has zero relevant skills regardless of years of experience", () => {
    const ranked = recommendJobsForCv({
      parsedCv: {
        skills: [],
        totalYearsExperience: 8,
      },
      cvText:
        "Experienced barista and cafe store manager for 8 years making espresso and latte art.",
      jobs: sampleJobs,
    });

    for (const item of ranked) {
      expect(item.matchedSkills).toHaveLength(0);
      expect(item.matchScore).toBeLessThanOrEqual(15);
      expect(item.fitTier).toBe("weak");
    }
  });
});

describe("POST /api/jobs/recommend", () => {
  it("returns 200 with sorted recommendations from live DB jobs when given valid cvText", async () => {
    await withAiEnv(
      { DEEPSEEK_API_KEY: "", GEMINI_API_KEY: "", OPENAI_API_KEY: "" },
      async () => {
        const req = new Request("http://localhost:3000/api/jobs/recommend", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-forwarded-for": TEST_IP,
          },
          body: JSON.stringify({
            cvText:
              "Nguyen Minh Khoa\nWork Experience\nFull-Stack Engineer | TechCo (01/2022 - 06/2024)\n- Built web apps with TypeScript, React, Next.js, Node.js, PostgreSQL, Docker.",
            locale: "vi",
          }),
        });

        const res = await recommendPost(req);
        expect(res.status).toBe(200);
        const body = (await res.json()) as {
          parsedCv: { totalYearsExperience: number; skills: string[] };
          recommendations: Array<{ matchScore: number; slug: string }>;
          totalJobsEvaluated: number;
        };

        expect(body.totalJobsEvaluated).toBeGreaterThan(0);
        expect(body.recommendations.length).toBe(body.totalJobsEvaluated);
        for (let i = 1; i < body.recommendations.length; i += 1) {
          expect(body.recommendations[i - 1].matchScore).toBeGreaterThanOrEqual(
            body.recommendations[i].matchScore,
          );
        }
      },
    );
  });

  it("rejects short cvText with 400 and oversized file (>5MB) with 413", async () => {
    const shortReq = new Request("http://localhost:3000/api/jobs/recommend", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": TEST_IP,
      },
      body: JSON.stringify({ cvText: "Too short" }),
    });
    const shortRes = await recommendPost(shortReq);
    expect(shortRes.status).toBe(400);

    const formData = new FormData();
    const bigBytes = new Uint8Array(5 * 1024 * 1024 + 10);
    formData.append(
      "file",
      new File([bigBytes], "huge.pdf", { type: "application/pdf" }),
    );
    const bigReq = new Request("http://localhost:3000/api/jobs/recommend", {
      method: "POST",
      headers: { "x-forwarded-for": TEST_IP },
      body: formData,
    });
    const bigRes = await recommendPost(bigReq);
    expect(bigRes.status).toBe(413);
  });
});
