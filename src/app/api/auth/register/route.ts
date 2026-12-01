import { NextResponse } from "next/server";
import { z } from "zod";
import {
  buildSessionCookieOptions,
  createSessionToken,
  hashPassword,
} from "@/lib/auth";
import { mergeAnonHistoryToUser } from "@/lib/auth-cookie";
import { prisma } from "@/lib/db";
import { AUTH_COOKIE } from "@/lib/i18n";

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
  companyId: z.string().trim().optional(),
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

  const parsed = registerSchema.safeParse(rawBody);
  if (!parsed.success) {
    const message =
      parsed.error.issues[0]?.message ?? "Invalid registration payload.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const role = parsed.data.role;
  let companyId: string | null = null;

  if (role === "recruiter") {
    const requestedCompanyId = parsed.data.companyId;
    if (!requestedCompanyId) {
      return NextResponse.json(
        { error: "Recruiter accounts require a valid companyId." },
        { status: 400 },
      );
    }

    const company = await prisma.company.findUnique({
      where: { id: requestedCompanyId },
      select: { id: true },
    });
    if (!company) {
      return NextResponse.json(
        { error: "Selected company was not found." },
        { status: 400 },
      );
    }
    companyId = company.id;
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

  const user = await prisma.user.create({
    data: {
      email,
      name: parsed.data.name,
      passwordHash: hashPassword(parsed.data.password),
      role,
      companyId,
      skills: "[]",
    },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      companyId: true,
    },
  });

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
        skills: [] as string[],
      },
    },
    { status: 201 },
  );

  response.cookies.set(AUTH_COOKIE, token, buildSessionCookieOptions());
  return response;
}
