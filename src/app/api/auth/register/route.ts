import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  buildSessionCookieOptions,
  createSessionToken,
  hashPasswordAsync,
} from "@/lib/auth";
import { mergeAnonHistoryToUser } from "@/lib/auth-cookie";
import { prisma } from "@/lib/db";
import { AUTH_COOKIE } from "@/lib/i18n";
import { sendNotificationEmail } from "@/lib/mailer";
import { consumeAuthRateLimit, extractClientIp } from "@/lib/rate-limit";

const PHONE_REGEX = /^[+\d][\d\s-]{8,18}$/;

const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters.")
    .max(80, "Name must not exceed 80 characters."),
  email: z.string().trim().email("Please provide a valid email address."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password must not exceed 128 characters."),
  role: z.enum(["candidate", "recruiter"]).default("candidate"),
  phone: z.string().trim().optional(),
});

function hasStrongPassword(password: string): boolean {
  return /[A-Z]/.test(password) && /[a-z]/.test(password) && /\d/.test(password);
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

  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return NextResponse.json(
      { error: "Request body must be a JSON object." },
      { status: 400 },
    );
  }

  const parsed = registerSchema.safeParse(rawBody);
  if (!parsed.success) {
    const message =
      parsed.error.issues[0]?.message ?? "Invalid registration payload.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const rate = await consumeAuthRateLimit({
    ip: extractClientIp(request),
  });
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: "Too many registration attempts. Please try again later.",
        retryAfterSeconds: rate.retryAfterSeconds,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  const role = parsed.data.role;
  let phone: string | null = null;

  if (role === "recruiter") {
    if (!hasStrongPassword(parsed.data.password)) {
      return NextResponse.json(
        {
          error:
            "Recruiter password must include at least 1 uppercase letter, 1 lowercase letter, and 1 digit.",
        },
        { status: 400 },
      );
    }

    const rawPhone = parsed.data.phone ?? "";
    if (!rawPhone || !PHONE_REGEX.test(rawPhone)) {
      return NextResponse.json(
        { error: "Recruiter accounts require a valid phone number." },
        { status: 400 },
      );
    }
    phone = rawPhone;
  }

  const email = parsed.data.email.toLowerCase();
  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existing) {
    return NextResponse.json(
      { error: "An account with this email already exists." },
      { status: 409 },
    );
  }

  let rawVerifyToken: string | null = null;
  let emailVerifyTokenHash: string | null = null;
  let emailVerifyExpiresAt: Date | null = null;

  if (role === "recruiter") {
    rawVerifyToken = randomBytes(32).toString("hex");
    emailVerifyTokenHash = createHash("sha256")
      .update(rawVerifyToken)
      .digest("hex");
    emailVerifyExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  }

  const user = await prisma.user.create({
    data: {
      email,
      name: parsed.data.name,
      passwordHash: await hashPasswordAsync(parsed.data.password),
      role,
      companyId: null,
      phone,
      accountStatus: role === "recruiter" ? "registered" : "active",
      emailVerifyTokenHash,
      emailVerifyExpiresAt,
      skills: "[]",
    },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      companyId: true,
      accountStatus: true,
      phone: true,
    },
  });

  await mergeAnonHistoryToUser(user.id, request);

  let verifyUrl: string | undefined;
  if (role === "recruiter" && rawVerifyToken) {
    verifyUrl = `${new URL(request.url).origin}/verify-email?token=${rawVerifyToken}`;
    await sendNotificationEmail({
      to: user.email,
      subject: "Verify your CareerGap AI Recruiter email",
      text: `Hi ${user.name}, please verify your recruiter email address to continue onboarding on CareerGap AI.`,
      actionUrl: verifyUrl,
    });
  }

  const token = createSessionToken({ userId: user.id, email: user.email });
  const response = NextResponse.json(
    {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role === "recruiter" ? "recruiter" : "candidate",
        companyId: null,
        accountStatus: user.accountStatus,
        ...(role === "recruiter" ? { phone: user.phone } : {}),
        skills: [] as string[],
      },
      ...(role === "recruiter"
        ? {
            requiresEmailVerification: true,
            ...(process.env.NODE_ENV !== "production" && verifyUrl
              ? { devVerificationUrl: verifyUrl }
              : {}),
          }
        : {}),
    },
    { status: 201 },
  );

  response.cookies.set(AUTH_COOKIE, token, buildSessionCookieOptions());
  return response;
}
