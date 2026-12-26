import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getAuthenticatedUser,
  readCookieFromRequest,
} from "@/lib/auth-cookie";
import {
  CvExtractionError,
  extractCvFromFile,
  MAX_CV_FILE_BYTES,
} from "@/lib/cv-file-extractor";
import { parseCvProfile } from "@/lib/cv-parser";
import { prisma } from "@/lib/db";
import { LOCALE_COOKIE, parseLocaleCookie, type Locale } from "@/lib/i18n";
import { serializeJobRecord } from "@/lib/job-filters";
import { recommendJobsForCv } from "@/lib/job-recommender";
import { consumeCvParseRateLimit, extractClientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const jsonBodySchema = z.object({
  cvText: z
    .string()
    .trim()
    .min(30, "CV text must be at least 30 characters.")
    .max(20000, "CV text must be at most 20000 characters."),
  locale: z.enum(["en", "vi"]).optional(),
});

export async function POST(request: Request) {
  const localeCookie =
    (await readCookieFromRequest(LOCALE_COOKIE, request)) ?? undefined;
  let locale: Locale = parseLocaleCookie(localeCookie);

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
            : `Daily CV recommendation limit (${rate.limit}) reached. Please try again later.`,
        retryAfterSeconds: rate.retryAfterSeconds,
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

  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  let cvText = "";
  let extractionNotice: string | null = null;

  if (contentType.includes("multipart/form-data")) {
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json(
        { error: "Invalid multipart form-data request." },
        { status: 400 },
      );
    }

    const localeField = formData.get("locale");
    if (localeField === "vi" || localeField === "en") {
      locale = localeField;
    }

    const file = formData.get("file");
    if (
      !file ||
      typeof file === "string" ||
      typeof file.arrayBuffer !== "function"
    ) {
      return NextResponse.json(
        {
          error:
            locale === "vi"
              ? "Vui lòng đính kèm tệp CV (.pdf hoặc .docx)."
              : "Please attach a CV file (.pdf or .docx).",
        },
        { status: 400 },
      );
    }

    if (file.size <= 0) {
      return NextResponse.json(
        {
          error:
            locale === "vi"
              ? "Tệp tải lên bị rỗng."
              : "Uploaded file is empty.",
          code: "FILE_EMPTY",
        },
        { status: 400 },
      );
    }

    if (file.size > MAX_CV_FILE_BYTES) {
      return NextResponse.json(
        {
          error:
            locale === "vi"
              ? "Tệp vượt quá giới hạn 5 MB."
              : "File exceeds the 5 MB limit.",
          code: "FILE_TOO_LARGE",
        },
        { status: 413 },
      );
    }

    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const extracted = await extractCvFromFile({
        bytes,
        fileName: file.name || "cv",
        mimeType: file.type,
      });
      cvText = extracted.text.trim();
      extractionNotice = extracted.notice ?? null;
    } catch (err) {
      if (err instanceof CvExtractionError) {
        return NextResponse.json(
          { error: err.message, code: err.code },
          { status: err.status },
        );
      }
      return NextResponse.json(
        {
          error:
            locale === "vi"
              ? "Không thể đọc tệp CV này. Vui lòng dán nội dung CV trực tiếp."
              : "Could not parse this CV file. Please paste your CV text directly.",
          code: "EXTRACTION_FAILED",
        },
        { status: 422 },
      );
    }

    if (cvText.length < 30) {
      return NextResponse.json(
        {
          error:
            extractionNotice ??
            (locale === "vi"
              ? "Không trích xuất được đủ nội dung chữ từ tệp CV (tối thiểu 30 ký tự)."
              : "Could not extract enough readable text from this CV file (minimum 30 characters)."),
          code: "INSUFFICIENT_TEXT",
        },
        { status: 422 },
      );
    }
  } else {
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 },
      );
    }

    const parsedBody = jsonBodySchema.safeParse(rawBody);
    if (!parsedBody.success) {
      return NextResponse.json(
        {
          error:
            parsedBody.error.issues[0]?.message ?? "Invalid CV payload.",
        },
        { status: 400 },
      );
    }

    cvText = parsedBody.data.cvText;
    if (parsedBody.data.locale) {
      locale = parsedBody.data.locale;
    }
  }

  const [parsedCv, rawJobs] = await Promise.all([
    parseCvProfile(cvText, locale),
    prisma.job.findMany({
      where: { isActive: true, moderationStatus: "approved" },
      include: { company: true },
      orderBy: [{ isHot: "desc" }, { createdAt: "desc" }],
    }),
  ]);

  const serializedJobs = rawJobs.map(serializeJobRecord);
  const recommendations = recommendJobsForCv({
    parsedCv,
    cvText,
    jobs: serializedJobs,
  });

  return NextResponse.json(
    {
      parsedCv,
      cvText,
      recommendations,
      totalJobsEvaluated: serializedJobs.length,
      extractionNotice,
      rateLimit: {
        limit: rate.limit,
        remaining: rate.remaining,
        retryAfterSeconds: rate.retryAfterSeconds,
      },
    },
    { status: 200 },
  );
}
