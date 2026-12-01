import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth-cookie";
import { parseJsonArray, prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

const patchProfileSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(80),
  phone: z
    .string()
    .trim()
    .max(20)
    .nullable()
    .optional(),
  skills: z.array(z.string().trim().min(1).max(60)).max(50),
});

function dedupeSkills(skills: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of skills) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }
  return result;
}

export async function GET(request: Request) {
  const auth = await requireAuthenticatedUser(request);
  if ("response" in auth) {
    return auth.response;
  }
  return NextResponse.json({ user: auth.user }, { status: 200 });
}

export async function PATCH(request: Request) {
  const auth = await requireAuthenticatedUser(request);
  if ("response" in auth) {
    return auth.response;
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return NextResponse.json(
      { error: "Request body must be a JSON object." },
      { status: 400 },
    );
  }

  const parsed = patchProfileSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid profile payload." },
      { status: 400 },
    );
  }

  const cleanSkills = dedupeSkills(parsed.data.skills);
  const updated = await prisma.user.update({
    where: { id: auth.user.id },
    data: {
      name: parsed.data.name,
      ...(parsed.data.phone !== undefined
        ? { phone: parsed.data.phone || null }
        : {}),
      skills: JSON.stringify(cleanSkills),
    },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      adminTier: true,
      accountStatus: true,
      phone: true,
      companyId: true,
      skills: true,
    },
  });

  return NextResponse.json(
    {
      user: {
        ...updated,
        skills: parseJsonArray(updated.skills),
      },
    },
    { status: 200 },
  );
}
