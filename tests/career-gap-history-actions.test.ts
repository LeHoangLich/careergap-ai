import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { ANON_SESSION_COOKIE } from "@/lib/i18n";
import {
  buildExportFilename,
  formatAnalysisMarkdown,
} from "@/lib/roadmap-export";
import { withAiEnv } from "./helpers/env";
import { POST as demoAuthPost } from "@/app/api/auth/demo/route";
import { POST as analyzePost } from "@/app/api/career-gap/analyze/route";
import { GET as historyGet } from "@/app/api/career-gap/history/route";
import {
  DELETE as historyDelete,
  PATCH as historyPatch,
} from "@/app/api/career-gap/history/[id]/route";

const createdIds: string[] = [];
const TEST_MARKER = "[TEST-HISTORY-ACTIONS]";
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
        OR: [{ id: { in: createdIds } }, { cvText: { contains: TEST_MARKER } }],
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

describe("/api/career-gap/history/[id] (PATCH & DELETE)", () => {
  it("persists deduplicated completedActions for owner, enforces 401/404/400, and deletes own record", async () => {
    const authRes = await demoAuthPost(
      new Request("http://localhost:3000/api/auth/demo", { method: "POST" }),
    );
    const authCookie =
      (authRes.headers.get("set-cookie") ?? "").split(";")[0] ?? "";

    const createRes = await withAiEnv({}, () =>
      analyzePost(
        new Request("http://localhost:3000/api/career-gap/analyze", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: authCookie,
            "x-forwarded-for": TEST_IP,
          },
          body: JSON.stringify({
            targetRole: "Backend Engineer",
            cvText: `${TEST_MARKER} Experienced in Node.js and PostgreSQL.`,
            currentSkills: ["Node.js"],
          }),
        }),
      ),
    );
    expect(createRes.status).toBe(200);
    const createdBody = (await createRes.json()) as {
      analysis: { id: string; completedActions: string[] };
    };
    const id = createdBody.analysis.id;
    createdIds.push(id);
    expect(createdBody.analysis.completedActions).toEqual([]);

    // Unauthenticated requests -> 401
    const unauthPatch = await historyPatch(
      new Request(`http://localhost:3000/api/career-gap/history/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ completedActions: ["0-0"] }),
      }),
      { params: Promise.resolve({ id }) },
    );
    expect(unauthPatch.status).toBe(401);

    const unauthDelete = await historyDelete(
      new Request(`http://localhost:3000/api/career-gap/history/${id}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id }) },
    );
    expect(unauthDelete.status).toBe(401);

    // Cross-session IDOR -> 404
    const otherCookie = `${ANON_SESSION_COOKIE}=${randomUUID()}`;
    const idorPatch = await historyPatch(
      new Request(`http://localhost:3000/api/career-gap/history/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: otherCookie,
        },
        body: JSON.stringify({ completedActions: ["0-0"] }),
      }),
      { params: Promise.resolve({ id }) },
    );
    expect(idorPatch.status).toBe(404);

    const idorDelete = await historyDelete(
      new Request(`http://localhost:3000/api/career-gap/history/${id}`, {
        method: "DELETE",
        headers: { Cookie: otherCookie },
      }),
      { params: Promise.resolve({ id }) },
    );
    expect(idorDelete.status).toBe(404);

    // Invalid payload -> 400
    const badPayload = await historyPatch(
      new Request(`http://localhost:3000/api/career-gap/history/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: authCookie,
        },
        body: JSON.stringify({ completedActions: ["invalid-key"] }),
      }),
      { params: Promise.resolve({ id }) },
    );
    expect(badPayload.status).toBe(400);

    // Valid owner PATCH with duplicates -> 200 deduplicated
    const patchRes = await historyPatch(
      new Request(`http://localhost:3000/api/career-gap/history/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: authCookie,
        },
        body: JSON.stringify({ completedActions: ["0-0", "1-0", "0-0"] }),
      }),
      { params: Promise.resolve({ id }) },
    );
    expect(patchRes.status).toBe(200);
    expect(await patchRes.json()).toEqual({
      id,
      completedActions: ["0-0", "1-0"],
    });

    // Verify GET /api/career-gap/history reflects completedActions
    const historyRes = await historyGet(
      new Request("http://localhost:3000/api/career-gap/history", {
        headers: { Cookie: authCookie },
      }),
    );
    const historyBody = (await historyRes.json()) as {
      history: Array<{ id: string; completedActions: string[] }>;
    };
    const item = historyBody.history.find((entry) => entry.id === id);
    expect(item?.completedActions).toEqual(["0-0", "1-0"]);

    // Owner DELETE -> 200 and removed from history
    const delRes = await historyDelete(
      new Request(`http://localhost:3000/api/career-gap/history/${id}`, {
        method: "DELETE",
        headers: { Cookie: authCookie },
      }),
      { params: Promise.resolve({ id }) },
    );
    expect(delRes.status).toBe(200);
    expect(await delRes.json()).toEqual({ ok: true, id });

    const afterDeleteRes = await historyGet(
      new Request("http://localhost:3000/api/career-gap/history", {
        headers: { Cookie: authCookie },
      }),
    );
    const afterDeleteBody = (await afterDeleteRes.json()) as {
      history: Array<{ id: string }>;
    };
    expect(afterDeleteBody.history.some((entry) => entry.id === id)).toBe(false);
  }, 15000);

  it("allows anonymous session owner to PATCH and DELETE their own analysis", async () => {
    const anonCreateRes = await withAiEnv({}, () =>
      analyzePost(
        new Request("http://localhost:3000/api/career-gap/analyze", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": TEST_IP,
          },
          body: JSON.stringify({
            targetRole: "Frontend Engineer",
            cvText: `${TEST_MARKER} Anonymous React developer.`,
            currentSkills: ["React"],
          }),
        }),
      ),
    );
    expect(anonCreateRes.status).toBe(200);
    const anonBody = (await anonCreateRes.json()) as {
      analysis: { id: string };
    };
    const id = anonBody.analysis.id;
    createdIds.push(id);

    const anonCookie =
      (anonCreateRes.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    expect(anonCookie).toContain(`${ANON_SESSION_COOKIE}=`);

    const patchRes = await historyPatch(
      new Request(`http://localhost:3000/api/career-gap/history/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: anonCookie,
        },
        body: JSON.stringify({ completedActions: ["0-1"] }),
      }),
      { params: Promise.resolve({ id }) },
    );
    expect(patchRes.status).toBe(200);

    // Sequential cumulative PATCH preserves all completed actions
    const patchRes2 = await historyPatch(
      new Request(`http://localhost:3000/api/career-gap/history/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: anonCookie,
        },
        body: JSON.stringify({ completedActions: ["0-1", "1-0"] }),
      }),
      { params: Promise.resolve({ id }) },
    );
    expect(patchRes2.status).toBe(200);
    expect(await patchRes2.json()).toEqual({
      id,
      completedActions: ["0-1", "1-0"],
    });

    const delRes = await historyDelete(
      new Request(`http://localhost:3000/api/career-gap/history/${id}`, {
        method: "DELETE",
        headers: { Cookie: anonCookie },
      }),
      { params: Promise.resolve({ id }) },
    );
    expect(delRes.status).toBe(200);
  });
});

describe("roadmap-export Markdown helpers", () => {
  it("builds safe filenames and formats bilingual Markdown with checked items, special-char skills, and sanitized URLs", () => {
    expect(buildExportFilename("Lead C# / .NET Architect")).toBe(
      "careergap-lead-c-net-architect.md",
    );
    expect(buildExportFilename("   ")).toBe("careergap-report.md");

    const sampleAnalysis = {
      targetRole: "Lead C# / .NET Cloud Architect",
      matchScore: 78,
      matchedSkills: ["C#", ".NET", "C++"],
      weakSkills: ["SQL"],
      missingSkills: ["Kubernetes"],
      summary: "Solid .NET foundation; add Kubernetes.",
      provider: "mock",
      createdAt: "2026-11-29T00:00:00.000Z",
      job: {
        title: "Lead C# / .NET Cloud Architect",
        company: { name: "Motorola Solutions" },
      },
      roadmap: [
        {
          phase: "Phase 1 (Weeks 1-2)",
          title: "Kubernetes Core",
          priority: "High" as const,
          estimatedHours: 14,
          skillsCovered: ["Kubernetes"],
          actionItems: ["Deploy cluster", "Configure ingress"],
          resources: [
            {
              title: "Unsafe Link",
              url: "javascript:alert(1)",
              type: "Docs" as const,
            },
            {
              title: "Kubernetes Docs",
              url: "https://kubernetes.io/docs/",
              type: "Docs" as const,
            },
          ],
        },
      ],
    };

    const mdEn = formatAnalysisMarkdown(sampleAnalysis, ["0-0"], "en");
    expect(mdEn).toContain("# CareerGap AI Report — Lead C# / .NET Cloud Architect");
    expect(mdEn).toContain("**Company:** Motorola Solutions");
    expect(mdEn).toContain("**Roadmap Progress:** 1/2");
    expect(mdEn).toContain("C#, .NET, C++");
    expect(mdEn).toContain("- [x] Deploy cluster");
    expect(mdEn).toContain("- [ ] Configure ingress");
    expect(mdEn).toContain("(https://roadmap.sh)");
    expect(mdEn).toContain("(https://kubernetes.io/docs/)");

    const mdVi = formatAnalysisMarkdown(sampleAnalysis, ["0-0"], "vi");
    expect(mdVi).toContain("# Báo cáo CareerGap AI — Lead C# / .NET Cloud Architect");
    expect(mdVi).toContain("**Tiến độ lộ trình:** 1/2");
  });
});
