import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { parseJsonArray, prisma } from "@/lib/db";
import { AUTH_COOKIE } from "@/lib/i18n";

export const dynamic = "force-dynamic";

const DEFAULT_DEMO_EMAIL = "demo@careergapai.vn";
const DEFAULT_DEMO_NAME = "Nguyen Minh Khoa";
const DEFAULT_DEMO_SKILLS = [
  "TypeScript",
  "React",
  "JavaScript",
  "Git",
  "REST API",
];
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

const demoLoginSchema = z.object({
  email: z.string().trim().email("Please provide a valid email address.").optional(),
  name: z.string().trim().optional(),
});

async function readAuthCookie(request?: Request): Promise<string | undefined> {
  try {
    const store = await cookies();
    const value = store.get(AUTH_COOKIE)?.value;
    if (value) {
      return decodeURIComponent(value);
    }
  } catch {
    // Called outside Next.js request AsyncLocalStorage (e.g., direct test invocation)
  }

  const cookieHeader = request?.headers?.get("cookie");
  if (!cookieHeader) {
    return undefined;
  }

  for (const part of cookieHeader.split(";")) {
    const [rawKey, ...rest] = part.trim().split("=");
    if (rawKey === AUTH_COOKIE && rest.length > 0) {
      return decodeURIComponent(rest.join("=").trim());
    }
  }

  return undefined;
}

export async function GET(request?: Request) {
  const email = (await readAuthCookie(request))?.trim();
  if (!email) {
    return NextResponse.json({ user: null }, { status: 200 });
  }

  const user = await prisma.user.findUnique({
    where: { email },
  });

  return NextResponse.json(
    {
      user: user
        ? {
            id: user.id,
            email: user.email,
            name: user.name,
            skills: parseJsonArray(user.skills),
          }
        : null,
    },
    { status: 200 },
  );
}

export async function POST(request?: Request) {
  let rawBody: Record<string, unknown> = {};

  if (request) {
    const rawText = await request.text();
    if (rawText.trim().length > 0) {
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawText);
      } catch {
        return NextResponse.json(
          { error: "Invalid JSON request body." },
          { status: 400 },
        );
      }

      if (
        !parsedJson ||
        typeof parsedJson !== "object" ||
        Array.isArray(parsedJson)
      ) {
        return NextResponse.json(
          { error: "Request body must be a JSON object." },
          { status: 400 },
        );
      }

      rawBody = parsedJson as Record<string, unknown>;
    }
  }

  const normalizedInput = {
    email:
      typeof rawBody.email === "string" && rawBody.email.trim().length === 0
        ? undefined
        : rawBody.email,
    name:
      typeof rawBody.name === "string" && rawBody.name.trim().length === 0
        ? undefined
        : rawBody.name,
  };

  const parsed = demoLoginSchema.safeParse(normalizedInput);
  if (!parsed.success) {
    const message =
      parsed.error.issues[0]?.message ?? "Invalid login payload.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const email = (parsed.data.email ?? DEFAULT_DEMO_EMAIL).toLowerCase();
  const customName = parsed.data.name;
  const isDefaultDemoUser = email === DEFAULT_DEMO_EMAIL;

  const user = await prisma.user.upsert({
    where: { email },
    update: customName ? { name: customName } : {},
    create: isDefaultDemoUser
      ? {
          email: DEFAULT_DEMO_EMAIL,
          name: customName ?? DEFAULT_DEMO_NAME,
          role: "candidate",
          skills: JSON.stringify(DEFAULT_DEMO_SKILLS),
        }
      : {
          email,
          name: customName ?? (email.split("@")[0] || "Candidate"),
          role: "candidate",
          skills: "[]",
        },
  });

  const response = NextResponse.json(
    {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        skills: parseJsonArray(user.skills),
      },
    },
    { status: 200 },
  );

  response.cookies.set(AUTH_COOKIE, user.email, {
    path: "/",
    sameSite: "lax",
    maxAge: COOKIE_MAX_AGE_SECONDS,
  });

  return response;
}

export async function DELETE() {
  const response = NextResponse.json(
    { ok: true, user: null },
    { status: 200 },
  );

  response.cookies.delete(AUTH_COOKIE);

  return response;
}
