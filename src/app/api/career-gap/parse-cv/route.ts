import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getAuthenticatedUser,
  readCookieFromRequest,
} from "@/lib/auth-cookie";
import { parseCvProfile } from "@/lib/cv-parser";
import { LOCALE_COOKIE, parseLocaleCookie, type Locale } from "@/lib/i18n";
import { consumeCvParseRateLimit, extractClientIp } from "@/lib/rate-limit";

export const maxDuration = 30;

const parseCvRequestSchema = z.object({
  cvText: z
    .string()
    .trim()
    .min(30, "CV text must be at least 30 characters.")
    .max(20000, "CV text must be at most 20000 characters."),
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

  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return NextResponse.json(
      { error: "Request body must be a JSON object." },
      { status: 400 },
    );
  }

  const parsedInput = parseCvRequestSchema.safeParse(rawBody);
  if (!parsedInput.success) {
    return NextResponse.json(
      {
        error:
          parsedInput.error.issues[0]?.message ?? "Invalid CV payload.",
      },
      { status: 400 },
    );
  }

  const localeCookie =
    (await readCookieFromRequest(LOCALE_COOKIE, request)) ?? undefined;
  const locale: Locale =
    parsedInput.data.locale ?? parseLocaleCookie(localeCookie);

  const user = await getAuthenticatedUser(request);
  const clientIp = extractClientIp(request);
  const rate = await consumeCvParseRateLimit({
    userId: user?.id ?? null,
    ip: clientIp,
  });

  if (!rate.allowed) {
    return NextResponse.json(
      {
        error:
          locale === "vi"
            ? `Bạn đã đạt giới hạn ${rate.limit} lượt phân tích CV mỗi ngày. Vui lòng thử lại sau.`
            : `Daily CV parse limit (${rate.limit}) reached. Please try again later.`,
        retryAfterSeconds: rate.retryAfterSeconds,
        limit: rate.limit,
        remaining: 0,
        rateLimit: {
          limit: rate.limit,
          remaining: 0,
          retryAfterSeconds: rate.retryAfterSeconds,
        },
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rate.retryAfterSeconds),
        },
      },
    );
  }

  const parsed = await parseCvProfile(parsedInput.data.cvText, locale);

  return NextResponse.json(
    {
      parsed,
      rateLimit: {
        limit: rate.limit,
        remaining: rate.remaining,
        retryAfterSeconds: rate.retryAfterSeconds,
      },
    },
    { status: 200 },
  );
}
