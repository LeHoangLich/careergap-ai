import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth-cookie";
import {
  CvExtractionError,
  extractCvFromFile,
  MAX_CV_FILE_BYTES,
} from "@/lib/cv-file-extractor";
import { consumePdfParseRateLimit, extractClientIp } from "@/lib/rate-limit";

export const maxDuration = 30;

export async function POST(request: Request) {
  const user = await getAuthenticatedUser(request);
  const rate = await consumePdfParseRateLimit({
    userId: user?.id ?? null,
    ip: extractClientIp(request),
  });
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error:
          "Daily CV file parsing limit reached. Please try again later. / Đã đạt giới hạn đọc CV hôm nay. Vui lòng thử lại sau.",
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

  const file = formData.get("file");
  if (
    !file ||
    typeof file === "string" ||
    typeof file.arrayBuffer !== "function"
  ) {
    return NextResponse.json(
      { error: "Please attach a CV file." },
      { status: 400 },
    );
  }

  if (file.size <= 0) {
    return NextResponse.json(
      {
        error: "Uploaded file is empty. / Tệp tải lên bị rỗng.",
        code: "FILE_EMPTY",
      },
      { status: 400 },
    );
  }

  if (file.size > MAX_CV_FILE_BYTES) {
    return NextResponse.json(
      {
        error: "File exceeds the 5 MB limit. / Tệp vượt quá giới hạn 5 MB.",
        code: "FILE_TOO_LARGE",
      },
      { status: 413 },
    );
  }

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await extractCvFromFile({
      bytes,
      fileName: file.name || "cv",
      mimeType: file.type,
    });
    return NextResponse.json(result, { status: 200 });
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
          "Could not parse this CV file. Please paste your CV text directly. / Không thể đọc tệp CV này. Vui lòng dán nội dung CV trực tiếp.",
        code: "EXTRACTION_FAILED",
      },
      { status: 422 },
    );
  }
}
