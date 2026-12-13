import { createHash, randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import type { RoadmapContext } from "@/lib/roadmap-context";

export function parsePositiveIntEnv(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw || !/^\d+$/.test(raw)) {
    return fallback;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function extractClientIp(request: Request): string {
  if (process.env.VERCEL === "1") {
    const vercelIp = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
    if (vercelIp) {
      return vercelIp;
    }
  }

  if (process.env.TRUST_CLOUDFLARE_HEADERS === "true") {
    const cfIp = request.headers.get("cf-connecting-ip")?.trim();
    if (cfIp) {
      return cfIp;
    }
  }

  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const parts = forwardedFor
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length > 0) {
      return process.env.RENDER === "true" ? parts[parts.length - 1] : parts[0];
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
  jdText?: string | null;
  currentSkills: string[];
  requiredSkills: string[];
  mustHaveSkills?: string[];
  niceToHaveSkills?: string[];
  minYearsExperience?: number | null;
  parsedCvKey?: string | null;
  roadmapContext?: RoadmapContext | null;
  locale: string;
  provider: string;
}): string {
  const normalized = {
    cvText: params.cvText.replace(/\s+/g, " ").trim(),
    targetRole: params.targetRole.trim().toLowerCase(),
    jobSlug: (params.jobSlug ?? "").trim().toLowerCase(),
    jobLevel: (params.jobLevel ?? "").trim().toLowerCase(),
    jdText: (params.jdText ?? "").replace(/\s+/g, " ").trim(),
    currentSkills: normalizeSkillList(params.currentSkills),
    requiredSkills: normalizeSkillList(params.requiredSkills),
    mustHaveSkills: normalizeSkillList(params.mustHaveSkills ?? []),
    niceToHaveSkills: normalizeSkillList(params.niceToHaveSkills ?? []),
    ...(params.minYearsExperience !== undefined && params.minYearsExperience !== null
      ? { minYearsExperience: params.minYearsExperience }
      : {}),
    ...(params.parsedCvKey ? { parsedCvKey: params.parsedCvKey } : {}),
    roadmapContext: params.roadmapContext
      ? {
          hoursPerWeek: params.roadmapContext.hoursPerWeek,
          targetWeeks: params.roadmapContext.targetWeeks,
          companyType: params.roadmapContext.companyType,
        }
      : null,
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

interface RateLimitContextConfig {
  prefix?: string;
  anonEnvName?: string;
  anonDefault?: number;
  userEnvName?: string;
  userDefault?: number;
  minIpCeiling?: number;
}

function getRateLimitContext(
  params: {
    userId?: string | null;
    ip: string;
    now?: Date;
  },
  config: RateLimitContextConfig = {},
) {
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

  const prefix = config.prefix ?? "";
  const anonLimit = parsePositiveIntEnv(
    config.anonEnvName ?? "RATE_LIMIT_ANON_DAILY",
    config.anonDefault ?? 5,
  );
  const userLimit = parsePositiveIntEnv(
    config.userEnvName ?? "RATE_LIMIT_USER_DAILY",
    config.userDefault ?? 15,
  );
  const ipCeiling = Math.max(userLimit * 2, config.minIpCeiling ?? 30);

  const ipKey = `${prefix}ip:${hashIp(params.ip)}`;
  const checks = params.userId
    ? [
        { key: `${prefix}user:${params.userId}`, limit: userLimit },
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

type RateLimitDbClient = Pick<typeof prisma, "apiRateLimit">;

async function runConsumeRateLimit(
  db: RateLimitDbClient,
  context: ReturnType<typeof getRateLimitContext>,
): Promise<AnalyzeRateLimitStatus & { allowed: boolean }> {
  const { windowKey, retryAfterSeconds, checks } = context;

  const existingRows = await db.apiRateLimit.findMany({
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

  const updatedRows = [];
  for (const check of checks) {
    const row = await db.apiRateLimit.upsert({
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
    });
    updatedRows.push(row);
  }

  const primaryLimit = checks[0].limit;
  const newPrimaryCount = updatedRows[0].count;

  return {
    allowed: true,
    limit: primaryLimit,
    remaining: Math.max(0, primaryLimit - newPrimaryCount),
    retryAfterSeconds,
  };
}

class RateLimitExceededError extends Error {
  constructor(
    public readonly limit: number,
    public readonly retryAfterSeconds: number,
  ) {
    super("Rate limit exceeded");
  }
}

async function consumeRateLimitWithContext(
  context: ReturnType<typeof getRateLimitContext>,
): Promise<AnalyzeRateLimitStatus & { allowed: boolean }> {
  if (typeof prisma.$transaction === "function" && typeof prisma.$queryRaw === "function") {
    const { windowKey, retryAfterSeconds, checks } = context;
    const primary = checks[0];
    // Sort by key to avoid AB-BA row-lock deadlocks across overlapping checks.
    const sortedChecks = [...checks].sort((a, b) => a.key.localeCompare(b.key));

    try {
      const countsByKey = await prisma.$transaction(async (tx) => {
        const result = new Map<string, number>();
        for (const check of sortedChecks) {
          const rows = await tx.$queryRaw<Array<{ count: number }>>`
            INSERT INTO "ApiRateLimit" ("id", "key", "windowKey", "count", "updatedAt")
            VALUES (${randomUUID()}, ${check.key}, ${windowKey}, 1, NOW())
            ON CONFLICT ("key", "windowKey") DO UPDATE
              SET "count" = "ApiRateLimit"."count" + 1, "updatedAt" = NOW()
              WHERE "ApiRateLimit"."count" < ${check.limit}
            RETURNING "count"
          `;
          if (rows.length === 0) {
            throw new RateLimitExceededError(check.limit, retryAfterSeconds);
          }
          result.set(check.key, Number(rows[0].count));
        }
        return result;
      });

      const newPrimaryCount = countsByKey.get(primary.key) ?? 0;
      return {
        allowed: true,
        limit: primary.limit,
        remaining: Math.max(0, primary.limit - newPrimaryCount),
        retryAfterSeconds,
      };
    } catch (err) {
      if (err instanceof RateLimitExceededError) {
        return {
          allowed: false,
          limit: err.limit,
          remaining: 0,
          retryAfterSeconds: err.retryAfterSeconds,
        };
      }
      throw err;
    }
  }
  return runConsumeRateLimit(prisma, context);
}

export async function cleanupExpiredRateLimits(
  retentionDays = 7,
  now: Date = new Date(),
): Promise<number> {
  const cutoffMs = now.getTime() - Math.max(1, retentionDays) * 24 * 60 * 60 * 1000;
  const cutoffKey = new Date(cutoffMs).toISOString().slice(0, 10);
  const deleted = await prisma.apiRateLimit.deleteMany({
    where: { windowKey: { lt: cutoffKey } },
  });
  return deleted.count;
}

export async function consumeAnalyzeRateLimit(params: {
  userId?: string | null;
  ip: string;
  now?: Date;
}): Promise<AnalyzeRateLimitStatus & { allowed: boolean }> {
  return consumeRateLimitWithContext(getRateLimitContext(params));
}

export async function consumeJdParseRateLimit(params: {
  userId?: string | null;
  ip: string;
  now?: Date;
}): Promise<AnalyzeRateLimitStatus & { allowed: boolean }> {
  return consumeRateLimitWithContext(
    getRateLimitContext(params, {
      prefix: "jd-parse:",
      anonEnvName: "RATE_LIMIT_JD_ANON_DAILY",
      anonDefault: 20,
      userEnvName: "RATE_LIMIT_JD_USER_DAILY",
      userDefault: 50,
      minIpCeiling: 100,
    }),
  );
}

export async function consumeCvParseRateLimit(params: {
  userId?: string | null;
  ip: string;
  now?: Date;
}): Promise<AnalyzeRateLimitStatus & { allowed: boolean }> {
  return consumeRateLimitWithContext(
    getRateLimitContext(params, {
      prefix: "cv-parse:",
      anonEnvName: "RATE_LIMIT_CV_ANON_DAILY",
      anonDefault: 20,
      userEnvName: "RATE_LIMIT_CV_USER_DAILY",
      userDefault: 50,
      minIpCeiling: 100,
    }),
  );
}

export async function consumeRecruiterScreenRateLimit(params: {
  userId?: string | null;
  ip: string;
  now?: Date;
}): Promise<AnalyzeRateLimitStatus & { allowed: boolean }> {
  return consumeRateLimitWithContext(
    getRateLimitContext(params, {
      prefix: "recruiter-screen:",
      anonEnvName: "RATE_LIMIT_RECRUITER_SCREEN_ANON_DAILY",
      anonDefault: 5,
      userEnvName: "RATE_LIMIT_RECRUITER_SCREEN_DAILY",
      userDefault: 15,
      minIpCeiling: 30,
    }),
  );
}

export async function consumeInterviewQuestionsRateLimit(params: {
  userId?: string | null;
  ip: string;
  now?: Date;
}): Promise<AnalyzeRateLimitStatus & { allowed: boolean }> {
  return consumeRateLimitWithContext(
    getRateLimitContext(params, {
      prefix: "interview-q:",
      anonEnvName: "RATE_LIMIT_INTERVIEW_Q_ANON_DAILY",
      anonDefault: 5,
      userEnvName: "RATE_LIMIT_INTERVIEW_Q_DAILY",
      userDefault: 30,
      minIpCeiling: 60,
    }),
  );
}

export async function consumeCvRewriteRateLimit(params: {
  userId?: string | null;
  ip: string;
  now?: Date;
}): Promise<AnalyzeRateLimitStatus & { allowed: boolean }> {
  return consumeRateLimitWithContext(
    getRateLimitContext(params, {
      prefix: "cv-rewrite:",
      anonEnvName: "RATE_LIMIT_REWRITE_ANON_DAILY",
      anonDefault: 10,
      userEnvName: "RATE_LIMIT_REWRITE_USER_DAILY",
      userDefault: 30,
      minIpCeiling: 60,
    }),
  );
}

export async function consumeAuthRateLimit(params: {
  userId?: string | null;
  ip: string;
  email?: string | null;
  now?: Date;
}): Promise<AnalyzeRateLimitStatus & { allowed: boolean }> {
  const context = getRateLimitContext(params, {
    prefix: "auth:",
    anonEnvName: "RATE_LIMIT_AUTH_DAILY",
    anonDefault: 60,
    userEnvName: "RATE_LIMIT_AUTH_DAILY",
    userDefault: 60,
    minIpCeiling: 60,
  });

  const normalizedEmail = params.email?.trim().toLowerCase();
  if (normalizedEmail) {
    context.checks.push({
      key: `auth:email:${hashIp(normalizedEmail)}`,
      limit: parsePositiveIntEnv("RATE_LIMIT_AUTH_EMAIL_DAILY", 30),
    });
  }

  return consumeRateLimitWithContext(context);
}

export async function consumePdfParseRateLimit(params: {
  userId?: string | null;
  ip: string;
  now?: Date;
}): Promise<AnalyzeRateLimitStatus & { allowed: boolean }> {
  return consumeRateLimitWithContext(
    getRateLimitContext(params, {
      prefix: "pdf-parse:",
      anonEnvName: "RATE_LIMIT_PDF_ANON_DAILY",
      anonDefault: 40,
      userEnvName: "RATE_LIMIT_PDF_USER_DAILY",
      userDefault: 80,
      minIpCeiling: 120,
    }),
  );
}

export async function consumeFeedbackRateLimit(params: {
  userId?: string | null;
  ip: string;
  now?: Date;
}): Promise<AnalyzeRateLimitStatus & { allowed: boolean }> {
  return consumeRateLimitWithContext(
    getRateLimitContext(params, {
      prefix: "feedback:",
      anonEnvName: "RATE_LIMIT_FEEDBACK_DAILY",
      anonDefault: 30,
      userEnvName: "RATE_LIMIT_FEEDBACK_DAILY",
      userDefault: 30,
      minIpCeiling: 60,
    }),
  );
}

export async function consumeJobReportRateLimit(params: {
  userId?: string | null;
  ip: string;
  now?: Date;
}): Promise<AnalyzeRateLimitStatus & { allowed: boolean }> {
  return consumeRateLimitWithContext(
    getRateLimitContext(params, {
      prefix: "job-report:",
      anonEnvName: "RATE_LIMIT_REPORT_DAILY",
      anonDefault: 20,
      userEnvName: "RATE_LIMIT_REPORT_DAILY",
      userDefault: 20,
      minIpCeiling: 40,
    }),
  );
}

export async function consumeResendVerificationRateLimit(params: {
  userId?: string | null;
  ip: string;
  now?: Date;
}): Promise<AnalyzeRateLimitStatus & { allowed: boolean }> {
  return consumeRateLimitWithContext(
    getRateLimitContext(params, {
      prefix: "resend-verify:",
      anonEnvName: "RATE_LIMIT_RESEND_VERIFY_DAILY",
      anonDefault: 5,
      userEnvName: "RATE_LIMIT_RESEND_VERIFY_DAILY",
      userDefault: 5,
      minIpCeiling: 20,
    }),
  );
}

export async function consumeDocumentUploadRateLimit(params: {
  userId?: string | null;
  ip: string;
  now?: Date;
}): Promise<AnalyzeRateLimitStatus & { allowed: boolean }> {
  return consumeRateLimitWithContext(
    getRateLimitContext(params, {
      prefix: "doc-upload:",
      anonEnvName: "RATE_LIMIT_DOC_UPLOAD_DAILY",
      anonDefault: 10,
      userEnvName: "RATE_LIMIT_DOC_UPLOAD_DAILY",
      userDefault: 10,
      minIpCeiling: 30,
    }),
  );
}

export async function consumeRecruiterJobWriteRateLimit(params: {
  userId?: string | null;
  ip: string;
  now?: Date;
}): Promise<AnalyzeRateLimitStatus & { allowed: boolean }> {
  return consumeRateLimitWithContext(
    getRateLimitContext(params, {
      prefix: "recruiter-job:",
      anonEnvName: "RATE_LIMIT_RECRUITER_JOB_DAILY",
      anonDefault: 30,
      userEnvName: "RATE_LIMIT_RECRUITER_JOB_DAILY",
      userDefault: 30,
      minIpCeiling: 60,
    }),
  );
}
