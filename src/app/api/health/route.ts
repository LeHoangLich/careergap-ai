import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import type { GapAiProvider } from "@/lib/gap-analyzer";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

function resolveActiveProvider(): GapAiProvider {
  if (process.env.DEEPSEEK_API_KEY?.trim()) {
    return "deepseek";
  }
  if (process.env.GEMINI_API_KEY?.trim()) {
    return "gemini";
  }
  if (process.env.OPENAI_API_KEY?.trim()) {
    return "openai";
  }
  return "mock";
}

function sanitizeDatabaseError(error: unknown): string {
  const message =
    error instanceof Error ? error.message : "Database connectivity check failed";
  return message.replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted-db-uri]");
}

export async function GET() {
  const start = performance.now();
  const activeProvider = resolveActiveProvider();
  const runtime = {
    nodeEnv: process.env.NODE_ENV ?? "development",
    region: process.env.VERCEL_REGION ?? process.env.RENDER_REGION ?? "local",
  };
  const timestamp = new Date().toISOString();

  try {
    await prisma.$queryRaw`SELECT 1`;
    const latencyMs = Math.max(0, Math.round(performance.now() - start));

    return NextResponse.json(
      {
        status: "ok",
        database: { connected: true, latencyMs },
        ai: { activeProvider },
        runtime,
        timestamp,
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    const latencyMs = Math.max(0, Math.round(performance.now() - start));

    return NextResponse.json(
      {
        status: "degraded",
        database: {
          connected: false,
          latencyMs,
          error: sanitizeDatabaseError(error),
        },
        ai: { activeProvider },
        runtime,
        timestamp,
      },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
}
