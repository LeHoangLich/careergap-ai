import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth-cookie";
import { rewriteCvBullets } from "@/lib/cv-rewriter";
import { LOCALE_COOKIE, parseLocaleCookie } from "@/lib/i18n";
import {
  consumeCvRewriteRateLimit,
  extractClientIp,
} from "@/lib/rate-limit";

export const maxDuration = 30;

const rewriteRequestSchema = z.object({
  cvText: z
    .string()
    .trim()
    .min(30, "CV text must be at least 30 characters.")
    .max(20000),
  targetRole: z.string().trim().min(2, "Target role is required.").max(120),
  weakSkills: z.array(z.string().trim()).max(20).optional().default([]),
  missingSkills: z.array(z.string().trim()).max(20).optional().default([]),
  matchedSkills: z.array(z.string().trim()).max(20).optional().default([]),
  locale: z.enum(["en", "vi"]).optional(),
});

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 },
    );
  }

  const parsed = rewriteRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid rewrite payload." },
      { status: 400 },
    );
  }

  const locale =
    parsed.data.locale ??
    parseLocaleCookie(
      request.headers
        .get("cookie")
        ?.split(";")
        .find((c) => c.trim().startsWith(`${LOCALE_COOKIE}=`))
        ?.split("=")[1],
    );

  const user = await getAuthenticatedUser(request);
  const rate = await consumeCvRewriteRateLimit({
    userId: user?.id ?? null,
    ip: extractClientIp(request),
  });

  if (!rate.allowed) {
    return NextResponse.json(
      {
        error:
          locale === "vi"
            ? `Bạn đã đạt giới hạn ${rate.limit} lượt gợi ý sửa CV mỗi ngày.`
            : `Daily CV rewrite limit (${rate.limit}) reached. Please try again later.`,
        retryAfterSeconds: rate.retryAfterSeconds,
        rateLimit: {
          limit: rate.limit,
          remaining: 0,
          retryAfterSeconds: rate.retryAfterSeconds,
        },
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  const result = await rewriteCvBullets({
    cvText: parsed.data.cvText,
    targetRole: parsed.data.targetRole,
    weakSkills: parsed.data.weakSkills,
    missingSkills: parsed.data.missingSkills,
    matchedSkills: parsed.data.matchedSkills,
    locale,
  });

  return NextResponse.json(
    {
      suggestions: result.suggestions,
      provider: result.provider,
      locale: result.locale,
      rateLimit: {
        limit: rate.limit,
        remaining: rate.remaining,
        retryAfterSeconds: rate.retryAfterSeconds,
      },
    },
    { status: 200 },
  );
}
