import { NextResponse } from "next/server";
import {
  buildSessionCookieOptions,
  createSessionToken,
} from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-cookie";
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

export async function GET(request: Request) {
  const user = await getAuthenticatedUser(request);
  return NextResponse.json({ user }, { status: 200 });
}

export async function POST() {
  const user = await prisma.user.upsert({
    where: { email: DEFAULT_DEMO_EMAIL },
    update: {},
    create: {
      email: DEFAULT_DEMO_EMAIL,
      name: DEFAULT_DEMO_NAME,
      role: "candidate",
      skills: JSON.stringify(DEFAULT_DEMO_SKILLS),
    },
    select: {
      id: true,
      email: true,
      name: true,
      skills: true,
    },
  });

  const token = createSessionToken({ userId: user.id, email: user.email });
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

  response.cookies.set(AUTH_COOKIE, token, buildSessionCookieOptions());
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
