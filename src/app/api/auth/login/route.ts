import { NextResponse } from "next/server";
import { z } from "zod";
import {
  buildSessionCookieOptions,
  createSessionToken,
  verifyPasswordAsync,
} from "@/lib/auth";
import { mergeAnonHistoryToUser } from "@/lib/auth-cookie";
import { parseJsonArray, prisma } from "@/lib/db";
import { AUTH_COOKIE } from "@/lib/i18n";
import { consumeAuthRateLimit, extractClientIp } from "@/lib/rate-limit";

const loginSchema = z.object({
  email: z.string().trim().email("Please provide a valid email address."),
  password: z
    .string()
    .min(1, "Password is required.")
    .max(128, "Password must not exceed 128 characters."),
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

  const parsed = loginSchema.safeParse(rawBody);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "Invalid login payload.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const email = parsed.data.email.toLowerCase();
  const rate = await consumeAuthRateLimit({
    ip: extractClientIp(request),
    email,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: "Too many authentication attempts. Please try again later.",
        retryAfterSeconds: rate.retryAfterSeconds,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      adminTier: true,
      companyId: true,
      accountStatus: true,
      deletedAt: true,
      phone: true,
      skills: true,
      passwordHash: true,
    },
  });

  if (!user || !(await verifyPasswordAsync(parsed.data.password, user.passwordHash))) {
    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401 },
    );
  }

  if (user.deletedAt) {
    return NextResponse.json(
      { error: "This account has been deactivated." },
      { status: 403 },
    );
  }

  if (user.accountStatus === "suspended") {
    return NextResponse.json(
      { error: "Your account has been suspended." },
      { status: 403 },
    );
  }

  await mergeAnonHistoryToUser(user.id, request);

  const normalizedRole =
    user.role === "admin" || user.role === "recruiter" ? user.role : "candidate";
  const normalizedAdminTier =
    normalizedRole === "admin"
      ? user.adminTier === "super_admin"
        ? "super_admin"
        : "moderator"
      : null;

  const token = createSessionToken({ userId: user.id, email: user.email });
  const response = NextResponse.json(
    {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: normalizedRole,
        adminTier: normalizedAdminTier,
        companyId: user.companyId ?? null,
        accountStatus: user.accountStatus,
        phone: user.phone ?? null,
        skills: parseJsonArray(user.skills),
      },
    },
    { status: 200 },
  );

  response.cookies.set(AUTH_COOKIE, token, buildSessionCookieOptions());
  return response;
}
