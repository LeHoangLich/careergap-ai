import { NextResponse } from "next/server";
import { extractText } from "unpdf";
import { getAuthenticatedUser } from "@/lib/auth-cookie";
import { consumePdfParseRateLimit, extractClientIp } from "@/lib/rate-limit";

export const maxDuration = 30;

const MAX_PDF_BYTES = 5 * 1024 * 1024; // 5 MB

function isPdfMagicBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 5 &&
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2d // -
  );
}

function normalizeExtractedPages(pages: string[]): string {
  return pages
    .map((page) =>
      page
        .replace(/\r\n/g, "\n")
        .split("\n")
        .map((line) => line.replace(/[ \t]+$/g, ""))
        .join("\n")
        .trim(),
    )
    .filter(Boolean)
    .join("\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function POST(request: Request) {
  const user = await getAuthenticatedUser(request);
  const rate = await consumePdfParseRateLimit({
    userId: user?.id ?? null,
    ip: extractClientIp(request),
  });
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: "Daily PDF parsing limit reached. Please try again later.",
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
  if (!file || typeof file === "string" || typeof file.arrayBuffer !== "function") {
    return NextResponse.json(
      { error: "Please attach a PDF file." },
      { status: 400 },
    );
  }

  if (file.size <= 0) {
    return NextResponse.json(
      { error: "Uploaded PDF file is empty." },
      { status: 400 },
    );
  }

  if (file.size > MAX_PDF_BYTES) {
    return NextResponse.json(
      { error: "PDF file exceeds the 5 MB limit." },
      { status: 413 },
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isPdfMagicBytes(bytes)) {
    return NextResponse.json(
      { error: "Uploaded file is not a valid PDF." },
      { status: 400 },
    );
  }

  try {
    const { text, totalPages } = await extractText(bytes, { mergePages: false });
    const cleanedText = Array.isArray(text)
      ? normalizeExtractedPages(text)
      : normalizeExtractedPages([String(text ?? "")]);
    const isLikelyScanned = cleanedText.length < 30;

    return NextResponse.json(
      { text: cleanedText, pages: totalPages, isLikelyScanned },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      {
        error:
          "Could not parse this PDF file. Please paste your CV text directly.",
      },
      { status: 422 },
    );
  }
}
