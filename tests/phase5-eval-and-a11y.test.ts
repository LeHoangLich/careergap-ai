import { describe, expect, it, vi } from "vitest";
import { generateObject } from "ai";
import { z } from "zod";
import { runAiEvaluation } from "@/lib/ai-eval";
import { generateStructuredObject } from "@/lib/llm-client";
import { withAiEnv } from "./helpers/env";

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ai")>();
  return {
    ...actual,
    generateObject: vi.fn(actual.generateObject),
  };
});

describe("Phase 5 AI Evaluation Harness & Telemetry", () => {
  it("passes 100% of Golden Dataset cases with 100% evidence grounding in offline mock mode", async () => {
    const summary = await runAiEvaluation({ mode: "mock" });
    expect(summary.totalCases).toBeGreaterThanOrEqual(10);
    expect(summary.passedCases).toBe(summary.totalCases);
    expect(summary.passRate).toBe(100);
    expect(summary.evidenceGroundingRate).toBe(100);
  });

  it("captures latencyMs and token usage in generateStructuredObject", async () => {
    const mockedGenerate = vi.mocked(generateObject);
    mockedGenerate.mockClear();
    mockedGenerate.mockResolvedValueOnce({
      object: { ok: true },
      usage: {
        promptTokens: 120,
        completionTokens: 45,
        totalTokens: 165,
      },
    } as never);

    await withAiEnv({ GEMINI_API_KEY: "mocked-telemetry-key" }, async () => {
      const res = await generateStructuredObject({
        schema: z.object({ ok: z.boolean() }),
        system: "Return ok: true",
        prompt: "ping",
        logTag: "telemetry-test",
      });

      expect(res).not.toBeNull();
      expect(res?.provider).toBe("gemini");
      expect(res?.latencyMs).toBeGreaterThanOrEqual(0);
      expect(res?.usage).toEqual({
        promptTokens: 120,
        completionTokens: 45,
        totalTokens: 165,
      });
    });
  });
});
