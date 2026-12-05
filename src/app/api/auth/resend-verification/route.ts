import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth-cookie";
import { prisma } from "@/lib/db";
import { sendNotificationEmail } from "@/lib/mailer";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireAuthenticatedUser(request);
  if ("response" in auth) {
    return auth.response;
  }

  if (
    auth.user.role !== "recruiter" ||
    auth.user.accountStatus !== "registered"
  ) {
    return NextResponse.json(
      { error: "Account does not require email verification." },
      { status: 400 },
    );
  }

  const rawVerifyToken = randomBytes(32).toString("hex");
  const emailVerifyTokenHash = createHash("sha256")
    .update(rawVerifyToken)
    .digest("hex");
  const emailVerifyExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  await prisma.user.update({
    where: { id: auth.user.id },
    data: {
      emailVerifyTokenHash,
      emailVerifyExpiresAt,
    },
  });

  const verifyUrl = `${new URL(request.url).origin}/verify-email?token=${rawVerifyToken}`;
  await sendNotificationEmail({
    to: auth.user.email,
    subject: "Verify your CareerGap AI Recruiter email",
    text: `Hi ${auth.user.name}, please verify your recruiter email address to continue onboarding on CareerGap AI.`,
    actionUrl: verifyUrl,
  });

  return NextResponse.json(
    {
      ok: true,
      ...(process.env.NODE_ENV !== "production"
        ? { devVerificationUrl: verifyUrl }
        : {}),
    },
    { status: 200 },
  );
}
