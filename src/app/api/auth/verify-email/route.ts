import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

async function verifyByToken(rawToken: string) {
  const token = rawToken.trim();
  if (!token) {
    return NextResponse.json(
      { error: "Verification link is invalid or expired." },
      { status: 400 },
    );
  }

  const tokenHash = createHash("sha256").update(token).digest("hex");
  const user = await prisma.user.findFirst({
    where: {
      emailVerifyTokenHash: tokenHash,
      emailVerifyExpiresAt: { gt: new Date() },
    },
    select: {
      id: true,
      email: true,
      accountStatus: true,
    },
  });

  if (!user) {
    return NextResponse.json(
      { error: "Verification link is invalid or expired." },
      { status: 400 },
    );
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      accountStatus:
        user.accountStatus === "registered"
          ? "email_verified"
          : user.accountStatus,
      emailVerifyTokenHash: null,
      emailVerifyExpiresAt: null,
    },
    select: {
      email: true,
      accountStatus: true,
    },
  });

  return NextResponse.json(
    {
      ok: true,
      email: updated.email,
      accountStatus: updated.accountStatus,
    },
    { status: 200 },
  );
}

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  return verifyByToken(token);
}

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

  const token =
    rawBody &&
    typeof rawBody === "object" &&
    !Array.isArray(rawBody) &&
    typeof (rawBody as { token?: unknown }).token === "string"
      ? (rawBody as { token: string }).token
      : "";

  return verifyByToken(token);
}
