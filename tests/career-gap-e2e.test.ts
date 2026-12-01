import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { withAiEnv } from "./helpers/env";
import type { RoadmapMilestone } from "@/lib/gap-analyzer";
import { POST as demoAuthPost } from "@/app/api/auth/demo/route";
import { POST as analyzePost } from "@/app/api/career-gap/analyze/route";
import { GET as historyGet } from "@/app/api/career-gap/history/route";
import CareerGapPage from "@/app/career-gap/page";
import {
  CareerGapStudio,
  extractReadablePdfText,
  type StudioJobOption,
} from "@/components/CareerGapStudio";

const createdAnalysisIds: string[] = [];
const E2E_MARKER = "[E2E-CAREER-GAP-STUDIO-TEST]";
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
          { cvText: { contains: E2E_MARKER } },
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

describe("Career Gap Studio E2E Round-Trip (/career-gap + APIs)", () => {
  it("hydrates /career-gap server page with seeded IT jobs, popular skills, and ?job=<slug> preselection", async () => {
    const targetSlug = "senior-ai-llm-engineer-naver";
    const element = await CareerGapPage({
      searchParams: Promise.resolve({ job: targetSlug }),
    });

    expect(element.type).toBe(CareerGapStudio);

    const props = element.props as {
      jobs: StudioJobOption[];
      popularSkills: string[];
      initialJobSlug?: string;
    };

    expect(props.initialJobSlug).toBe(targetSlug);
    expect(props.jobs.length).toBeGreaterThanOrEqual(12);
    expect(props.popularSkills.length).toBeGreaterThanOrEqual(20);
    expect(props.popularSkills).toContain("AI");
    expect(props.popularSkills).toContain("C#");

    const naverJob = props.jobs.find((job) => job.slug === targetSlug);
    expect(naverJob).toBeDefined();
    expect(naverJob?.company.name).toBe("NAVER Vietnam");
    expect(Array.isArray(naverJob?.skills)).toBe(true);
    expect(naverJob?.skills).toEqual(
      expect.arrayContaining(["AI", "Python", "TypeScript", "Docker", "Kubernetes"]),
    );
  });

  it("completes full round-trip: POST /api/career-gap/analyze (seeded job + sample CV) -> GET /api/career-gap/history", async () => {
    await withAiEnv({}, async () => {
      const authRes = await demoAuthPost(
        new Request("http://localhost:3000/api/auth/demo", { method: "POST" }),
      );
      const authCookiePair =
        (authRes.headers.get("set-cookie") ?? "").split(";")[0] ?? "";

      const sampleCv = `${E2E_MARKER} Full-Stack & Backend Engineer with 4 years of production experience in TypeScript, React, Next.js, and Python. Familiar with basic Kubernetes cluster deployments.`;

      const postReq = new Request(
        "http://localhost:3000/api/career-gap/analyze",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: authCookiePair,
            "x-forwarded-for": TEST_IP,
          },
          body: JSON.stringify({
            jobSlug: "senior-ai-llm-engineer-naver",
            cvText: sampleCv,
            currentSkills: ["Docker"],
            locale: "en",
          }),
        },
      );

      const postRes = await analyzePost(postReq);
      expect(postRes.status).toBe(200);

      const postBody = (await postRes.json()) as {
        analysis: {
          id: string;
          targetRole: string;
          jobId: string | null;
          matchScore: number;
          matchedSkills: string[];
          missingSkills: string[];
          weakSkills: string[];
          extractedCvSkills: string[];
          currentSkills: string[];
          summary: string;
          roadmap: RoadmapMilestone[];
          provider: "gemini" | "openai" | "mock";
          job: {
            title: string;
            slug: string;
            company: { name: string };
          } | null;
        };
      };

      const { analysis } = postBody;
      expect(analysis.id).toBeTruthy();
      createdAnalysisIds.push(analysis.id);

      expect(analysis.job?.slug).toBe("senior-ai-llm-engineer-naver");
      expect(analysis.job?.company.name).toBe("NAVER Vietnam");
      expect(analysis.matchScore).toBeGreaterThan(0);
      expect(analysis.matchScore).toBeLessThanOrEqual(100);

      // Required skills on senior-ai-llm-engineer-naver: AI, Python, TypeScript, Docker, Kubernetes
      expect(analysis.matchedSkills).toEqual(
        expect.arrayContaining(["Python", "TypeScript", "Docker"]),
      );
      expect(analysis.weakSkills).toContain("Kubernetes");
      expect(analysis.missingSkills).toContain("AI");
      expect(analysis.extractedCvSkills).toEqual(
        expect.arrayContaining(["TypeScript", "React", "Python", "Kubernetes"]),
      );
      expect(analysis.roadmap.length).toBeGreaterThanOrEqual(3);
      expect(analysis.roadmap[0]?.resources.length).toBeGreaterThan(0);

      // Round-trip verification via GET /api/career-gap/history
      const historyReq = new Request(
        "http://localhost:3000/api/career-gap/history",
        {
          method: "GET",
          headers: {
            Cookie: authCookiePair,
          },
        },
      );

      const historyRes = await historyGet(historyReq);
      expect(historyRes.status).toBe(200);

      const historyBody = (await historyRes.json()) as {
        history: Array<{
          id: string;
          targetRole: string;
          matchScore: number;
          matchedSkills: string[];
          missingSkills: string[];
          weakSkills: string[];
          extractedCvSkills: string[];
          currentSkills: string[];
          summary: string;
          roadmap: RoadmapMilestone[];
          provider: string;
          job: {
            title: string;
            slug: string;
            company: { name: string };
          } | null;
        }>;
      };

      const saved = historyBody.history.find((item) => item.id === analysis.id);
      expect(saved).toBeDefined();
      expect(saved?.matchScore).toBe(analysis.matchScore);
      expect(saved?.matchedSkills).toEqual(analysis.matchedSkills);
      expect(saved?.missingSkills).toEqual(analysis.missingSkills);
      expect(saved?.weakSkills).toEqual(analysis.weakSkills);
      expect(saved?.extractedCvSkills).toEqual(
        expect.arrayContaining(["TypeScript", "React", "Python"]),
      );
      expect(Array.isArray(saved?.roadmap)).toBe(true);
      expect(saved?.roadmap.length).toBe(analysis.roadmap.length);
      expect(saved?.roadmap[0]?.title).toBe(analysis.roadmap[0]?.title);
      expect(saved?.job?.slug).toBe("senior-ai-llm-engineer-naver");
      expect(saved?.job?.company.name).toBe("NAVER Vietnam");
    });
  });

  it("supports custom target role round-trip in Vietnamese locale and client PDF text extraction", async () => {
    const customReq = new Request(
      "http://localhost:3000/api/career-gap/analyze",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": TEST_IP,
        },
        body: JSON.stringify({
          targetRole: "Senior DevOps & Cloud Engineer",
          cvText: `${E2E_MARKER} Kỹ sư vận hành thành thạo Docker, Linux và đang học Kubernetes.`,
          currentSkills: ["Git"],
          locale: "vi",
        }),
      },
    );

    const customRes = await withAiEnv({}, () => analyzePost(customReq));
    expect(customRes.status).toBe(200);

    const customData = (await customRes.json()) as {
      analysis: {
        id: string;
        jobId: string | null;
        job: null;
        targetRole: string;
        matchedSkills: string[];
        weakSkills: string[];
        missingSkills: string[];
        roadmap: RoadmapMilestone[];
      };
    };

    createdAnalysisIds.push(customData.analysis.id);
    expect(customData.analysis.jobId).toBeNull();
    expect(customData.analysis.job).toBeNull();
    expect(customData.analysis.matchedSkills).toEqual(
      expect.arrayContaining(["Docker", "Linux"]),
    );
    expect(customData.analysis.weakSkills).toContain("Kubernetes");
    expect(customData.analysis.missingSkills.length).toBeGreaterThan(0);
    expect(customData.analysis.roadmap[0]?.phase).toContain("Giai đoạn");

    // Verify client-side PDF stream text extractor helper
    const minimalPdf = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
4 0 obj << /Length 88 >>
stream
BT
/F1 12 Tf
72 720 Td
(Senior Developer skilled in C#, .NET, React, and AWS Cloud) Tj
ET
endstream
endobj
%%EOF`;
    const pdfBytes = new TextEncoder().encode(minimalPdf);
    const extracted = await extractReadablePdfText(pdfBytes);
    expect(extracted).toContain("C#");
    expect(extracted).toContain(".NET");
    expect(extracted).toContain("AWS Cloud");
  });
});
