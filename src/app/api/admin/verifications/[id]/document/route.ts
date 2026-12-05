import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth-cookie";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuthenticatedUser(request);
  if ("response" in auth) {
    return auth.response;
  }

  const { id } = await context.params;
  const verification = await prisma.companyVerificationRequest.findUnique({
    where: { id: id.trim() },
    include: {
      company: {
        select: { ownerId: true },
      },
    },
  });

  if (!verification) {
    return NextResponse.json(
      { error: "Verification request not found." },
      { status: 404 },
    );
  }

  if (
    auth.user.role !== "admin" &&
    verification.company.ownerId !== auth.user.id
  ) {
    return NextResponse.json(
      { error: "Forbidden to access this document." },
      { status: 403 },
    );
  }

  const safeFilename = verification.documentName.replace(/[^a-zA-Z0-9._-]/g, "_");

  return new NextResponse(new Uint8Array(verification.documentData), {
    status: 200,
    headers: {
      "Content-Type": verification.documentMime,
      "Content-Disposition": `inline; filename="${safeFilename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
