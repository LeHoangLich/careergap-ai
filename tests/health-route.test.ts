import { afterEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/db";
import { GET } from "@/app/api/health/route";

describe("GET /api/health", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("reports deepseek as activeProvider when DEEPSEEK_API_KEY is configured", async () => {
    vi.stubEnv("DEEPSEEK_API_KEY", "sk-test-deepseek");
    vi.spyOn(prisma, "$queryRaw").mockResolvedValueOnce([{ "?column?": 1 }]);

    const res = await GET();
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      ai: { activeProvider: string };
    };
    expect(data.ai.activeProvider).toBe("deepseek");
  });

  it("returns 200 with ok status and database latency when DB is healthy", async () => {
    vi.spyOn(prisma, "$queryRaw").mockResolvedValueOnce([{ "?column?": 1 }]);

    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");

    const data = (await res.json()) as {
      status: string;
      database: { connected: boolean; latencyMs: number; error?: string };
      ai: { activeProvider: string };
      runtime: { nodeEnv: string; region: string };
      timestamp: string;
    };

    expect(data.status).toBe("ok");
    expect(data.database.connected).toBe(true);
    expect(data.database.latencyMs).toBeGreaterThanOrEqual(0);
    expect(data.database.error).toBeUndefined();
    expect(["deepseek", "gemini", "openai", "mock"]).toContain(
      data.ai.activeProvider,
    );
    expect(typeof data.runtime.nodeEnv).toBe("string");
    expect(typeof data.runtime.region).toBe("string");
    expect(typeof data.timestamp).toBe("string");
  });

  it("returns 503 with degraded status and redacted DB URI when DB is unreachable", async () => {
    vi.spyOn(prisma, "$queryRaw").mockRejectedValueOnce(
      new Error(
        "Connection refused postgresql://user:secret_pass@ep-123.neon.tech/neondb?sslmode=require",
      ),
    );

    const res = await GET();
    expect(res.status).toBe(503);
    expect(res.headers.get("Cache-Control")).toContain("no-store");

    const data = (await res.json()) as {
      status: string;
      database: { connected: boolean; latencyMs: number; error?: string };
      ai: { activeProvider: string };
      runtime: { nodeEnv: string; region: string };
      timestamp: string;
    };

    expect(data.status).toBe("degraded");
    expect(data.database.connected).toBe(false);
    expect(data.database.latencyMs).toBeGreaterThanOrEqual(0);
    expect(data.database.error).toBeDefined();
    expect(data.database.error).not.toContain("secret_pass");
    expect(data.database.error).not.toContain("postgresql://");
    expect(data.database.error).toContain("[redacted-db-uri]");
    expect(["deepseek", "gemini", "openai", "mock"]).toContain(
      data.ai.activeProvider,
    );
  });
});
