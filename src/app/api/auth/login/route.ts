import { NextResponse } from "next/server";
import { z } from "zod";
import {
  buildSessionCookieOptions,
  createSessionToken,
  verifyPassword,
} from "@/lib/auth";
import { mergeAnonHistoryToUser } from "@/lib/auth-cookie";
import { parseJsonArray, prisma } from "@/lib/db";
import { AUTH_COOKIE } from "@/lib/i18n";

const loginSchema = z.object({
  email: z.string().trim().email("Please provide a valid email address."),
  password: z.string().min(1, "Password is required."),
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
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      companyId: true,
      skills: true,
      passwordHash: true,
    },
  });

  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401 },
    );
  }

  await mergeAnonHistoryToUser(user.id, request);

  const token = createSessionToken({ userId: user.id, email: user.email });
  const response = NextResponse.json(
    {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role === "recruiter" ? "recruiter" : "candidate",
        companyId: user.companyId ?? null,
        skills: parseJsonArray(user.skills),
      },
    },
    { status: 200 },
  );

  response.cookies.set(AUTH_COOKIE, token, buildSessionCookieOptions());
  return response;
}
