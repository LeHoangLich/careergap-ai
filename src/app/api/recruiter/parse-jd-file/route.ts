import { NextResponse } from "next/server";
import { readCookieFromRequest, requireRecruiter } from "@/lib/auth-cookie";
import {
  CvExtractionError,
  extractCvFromFile,
  MAX_CV_FILE_BYTES,
} from "@/lib/cv-file-extractor";
import { LOCALE_COOKIE, parseLocaleCookie, type Locale } from "@/lib/i18n";
import { parseJdFileTextStrict } from "@/lib/jd-parser";
import { consumePdfParseRateLimit, extractClientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(request: Request) {
  const auth = await requireRecruiter(request);
  if ("response" in auth) {
    return auth.response;
  }

  const localeCookie =
    (await readCookieFromRequest(LOCALE_COOKIE, request)) ?? undefined;
  let locale: Locale = parseLocaleCookie(localeCookie);

  const rate = await consumePdfParseRateLimit({
    userId: auth.user.id,
    ip: extractClientIp(request),
  });
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error:
          locale === "vi"
            ? "Đã đạt giới hạn tải lên file JD hôm nay. Vui lòng thử lại sau."
            : "Daily JD file parsing limit reached. Please try again later.",
        retryAfterSeconds: rate.retryAfterSeconds,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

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
            ? "Vui lòng đính kèm tệp JD (.pdf hoặc .docx)."
            : "Please attach a JD file (.pdf or .docx).",
      },
      { status: 400 },
    );
  }

  if (file.size <= 0) {
    return NextResponse.json(
      {
        error:
          locale === "vi" ? "Tệp tải lên bị rỗng." : "Uploaded file is empty.",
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

  let extractedText = "";
  let extractionNotice: string | null = null;
  let format: string = "docx";

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const extracted = await extractCvFromFile({
      bytes,
      fileName: file.name || "jd",
      mimeType: file.type,
    });
    if (extracted.format !== "pdf" && extracted.format !== "docx") {
      return NextResponse.json(
        {
          error:
            locale === "vi"
              ? "Chỉ hỗ trợ định dạng tệp JD là .pdf hoặc .docx."
              : "Only .pdf and .docx JD files are supported.",
          code: "UNSUPPORTED_FORMAT",
        },
        { status: 415 },
      );
    }
    extractedText = extracted.text.trim();
    extractionNotice = extracted.notice ?? null;
    format = extracted.format;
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
            ? "Không thể đọc tệp JD này. Vui lòng thử lại hoặc dùng mẫu chuẩn .docx."
            : "Could not read this JD file. Please try again or use the standard .docx template.",
        code: "EXTRACTION_FAILED",
      },
      { status: 422 },
    );
  }

  if (extractedText.length < 20) {
    return NextResponse.json(
      {
        error:
          extractionNotice ??
          (locale === "vi"
            ? "Không đọc được đủ nội dung văn bản từ tệp JD."
            : "Could not extract enough readable text from this JD file."),
        code: "INSUFFICIENT_TEXT",
      },
      { status: 422 },
    );
  }

  const parsed = await parseJdFileTextStrict(extractedText, locale);

  return NextResponse.json(
    {
      parsed,
      fileName: file.name,
      format,
      extractionNotice,
    },
    { status: 200 },
  );
}
