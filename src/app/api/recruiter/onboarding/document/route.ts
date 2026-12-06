import { NextResponse } from "next/server";
import { requireRecruiter } from "@/lib/auth-cookie";
import { prisma } from "@/lib/db";
import {
  consumeDocumentUploadRateLimit,
  extractClientIp,
} from "@/lib/rate-limit";

const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024; // 5 MB

function detectDocumentMime(bytes: Uint8Array): string | null {
  // PDF: %PDF-
  if (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return "application/pdf";
  }

  // PNG: 89 50 4E 47
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "image/png";
  }

  // JPEG: FF D8 FF
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }

  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

export async function POST(request: Request) {
  const auth = await requireRecruiter(request);
  if ("response" in auth) {
    return auth.response;
  }

  const company = await prisma.company.findUnique({
    where: { id: auth.user.companyId },
    select: { id: true, ownerId: true, verificationStatus: true },
  });

  if (!company) {
    return NextResponse.json({ error: "Company not found." }, { status: 404 });
  }

  if (company.ownerId && company.ownerId !== auth.user.id) {
    return NextResponse.json(
      { error: "Only the company owner can submit verification documents." },
      { status: 403 },
    );
  }

  if (company.verificationStatus === "verified") {
    return NextResponse.json(
      { error: "Company is already verified." },
      { status: 400 },
    );
  }

  if (company.verificationStatus === "pending_review") {
    return NextResponse.json(
      { error: "A verification document is already pending review." },
      { status: 409 },
    );
  }

  const rate = await consumeDocumentUploadRateLimit({
    userId: auth.user.id,
    ip: extractClientIp(request),
  });
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: "Daily verification document upload limit reached. Please try again later.",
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
      { error: "Please attach a business license document." },
      { status: 400 },
    );
  }

  if (file.size <= 0) {
    return NextResponse.json(
      { error: "Uploaded file is empty." },
      { status: 400 },
    );
  }

  if (file.size > MAX_DOCUMENT_BYTES) {
    return NextResponse.json(
      { error: "File exceeds the 5 MB limit." },
      { status: 413 },
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const documentMime = detectDocumentMime(bytes);
  if (!documentMime) {
    return NextResponse.json(
      { error: "Unsupported file format. Upload PDF, PNG, JPG, or WebP." },
      { status: 400 },
    );
  }

  const verificationRequest = await prisma.$transaction(async (tx) => {
    const created = await tx.companyVerificationRequest.create({
      data: {
        companyId: company.id,
        submittedById: auth.user.id,
        documentName: file.name || "business-license",
        documentMime,
        documentData: Buffer.from(bytes),
        status: "pending_review",
      },
      select: {
        id: true,
        status: true,
        documentName: true,
        createdAt: true,
      },
    });

    await tx.company.update({
      where: { id: company.id },
      data: {
        verificationStatus: "pending_review",
        rejectionReason: null,
      },
    });

    return created;
  });

  return NextResponse.json(
    {
      verificationRequest,
      estimatedReviewTime: "1-2 business days",
    },
    { status: 201 },
  );
}
