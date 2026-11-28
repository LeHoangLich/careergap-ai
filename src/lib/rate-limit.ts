import { createHash } from "node:crypto";
import { prisma } from "@/lib/db";

export function parsePositiveIntEnv(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw || !/^\d+$/.test(raw)) {
    return fallback;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function extractClientIp(request: Request): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp) {
      return firstIp;
    }
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp;
  }

  return "local";
}

export function hashIp(ip: string): string {
  return createHash("sha256").update(ip.trim().toLowerCase()).digest("hex");
}

function normalizeSkillList(skills: string[]): string[] {
  return Array.from(
    new Set(skills.map((skill) => skill.trim().toLowerCase()).filter(Boolean)),
  ).sort();
}

export function computeAnalysisInputHash(params: {
  cvText: string;
  targetRole: string;
  jobSlug?: string | null;
  jobLevel?: string | null;
  currentSkills: string[];
  requiredSkills: string[];
  locale: string;
  provider: string;
}): string {
  const normalized = {
    cvText: params.cvText.replace(/\s+/g, " ").trim(),
    targetRole: params.targetRole.trim().toLowerCase(),
    jobSlug: (params.jobSlug ?? "").trim().toLowerCase(),
    jobLevel: (params.jobLevel ?? "").trim().toLowerCase(),
    currentSkills: normalizeSkillList(params.currentSkills),
    requiredSkills: normalizeSkillList(params.requiredSkills),
    locale: params.locale,
    provider: params.provider,
  };

  return createHash("sha256")
    .update(JSON.stringify(normalized))
    .digest("hex");
}

export interface AnalyzeRateLimitStatus {
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

function getRateLimitContext(params: {
  userId?: string | null;
  ip: string;
  now?: Date;
}) {
  const now = params.now ?? new Date();
  const windowKey = now.toISOString().slice(0, 10);

  const nextMidnightMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0,
    0,
  );
  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((nextMidnightMs - now.getTime()) / 1000),
  );

  const anonLimit = parsePositiveIntEnv("RATE_LIMIT_ANON_DAILY", 5);
  const userLimit = parsePositiveIntEnv("RATE_LIMIT_USER_DAILY", 15);
  const ipCeiling = Math.max(userLimit * 2, 30);

  const ipKey = `ip:${hashIp(params.ip)}`;
  const checks = params.userId
    ? [
        { key: `user:${params.userId}`, limit: userLimit },
        { key: ipKey, limit: ipCeiling },
      ]
    : [{ key: ipKey, limit: anonLimit }];

  return { windowKey, retryAfterSeconds, checks };
}

export async function getAnalyzeRateLimitStatus(params: {
  userId?: string | null;
  ip: string;
  now?: Date;
}): Promise<AnalyzeRateLimitStatus> {
  const { windowKey, retryAfterSeconds, checks } = getRateLimitContext(params);

  const existingRows = await prisma.apiRateLimit.findMany({
    where: {
      key: { in: checks.map((check) => check.key) },
      windowKey,
    },
  });

  const countByKey = new Map(existingRows.map((row) => [row.key, row.count]));

  for (const check of checks) {
    const currentCount = countByKey.get(check.key) ?? 0;
    if (currentCount >= check.limit) {
      return {
        limit: check.limit,
        remaining: 0,
        retryAfterSeconds,
      };
    }
  }

  const primary = checks[0];
  const primaryCount = countByKey.get(primary.key) ?? 0;
  return {
    limit: primary.limit,
    remaining: Math.max(0, primary.limit - primaryCount),
    retryAfterSeconds,
  };
}

export async function consumeAnalyzeRateLimit(params: {
  userId?: string | null;
  ip: string;
  now?: Date;
}): Promise<AnalyzeRateLimitStatus & { allowed: boolean }> {
  const { windowKey, retryAfterSeconds, checks } = getRateLimitContext(params);

  const existingRows = await prisma.apiRateLimit.findMany({
    where: {
      key: { in: checks.map((check) => check.key) },
      windowKey,
    },
  });

  const countByKey = new Map(existingRows.map((row) => [row.key, row.count]));

  for (const check of checks) {
    const currentCount = countByKey.get(check.key) ?? 0;
    if (currentCount >= check.limit) {
      return {
        allowed: false,
        limit: check.limit,
        remaining: 0,
        retryAfterSeconds,
      };
    }
  }

  const updatedRows = await Promise.all(
    checks.map((check) =>
      prisma.apiRateLimit.upsert({
        where: {
          key_windowKey: {
            key: check.key,
            windowKey,
          },
        },
        update: {
          count: { increment: 1 },
        },
        create: {
          key: check.key,
          windowKey,
          count: 1,
        },
      }),
    ),
  );

  const primaryLimit = checks[0].limit;
  const newPrimaryCount = updatedRows[0].count;

  return {
    allowed: true,
    limit: primaryLimit,
    remaining: Math.max(0, primaryLimit - newPrimaryCount),
    retryAfterSeconds,
  };
}
