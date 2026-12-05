import { NextResponse } from "next/server";
import {
  buildSessionCookieOptions,
  createSessionToken,
} from "@/lib/auth";
import {
  getAuthenticatedUser,
  isDemoAuthEnabled,
} from "@/lib/auth-cookie";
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

const DEMO_RECRUITER_EMAIL = "recruiter@careergapai.vn";
const DEMO_RECRUITER_NAME = "Tran Quoc Bao";
const SANDBOX_COMPANY_SLUG = "careergap-sandbox";

export async function GET(request: Request) {
  const user = await getAuthenticatedUser(request);
  return NextResponse.json({ user }, { status: 200 });
}

export async function POST(request: Request) {
  if (!isDemoAuthEnabled()) {
    return NextResponse.json(
      { error: "Demo authentication is disabled." },
      { status: 403 },
    );
  }

  let requestedRole: "candidate" | "recruiter" = "candidate";
  if (request) {
    try {
      const rawBody: unknown = await request.json();
      if (
        rawBody &&
        typeof rawBody === "object" &&
        !Array.isArray(rawBody) &&
        (rawBody as { role?: unknown }).role === "recruiter"
      ) {
        requestedRole = "recruiter";
      }
    } catch {
      // Empty or invalid JSON body defaults to candidate
    }
  }

  let user: {
    id: string;
    email: string;
    name: string;
    role: string;
    accountStatus: string;
    deletedAt: Date | null;
    companyId: string | null;
    skills: string;
  };

  if (requestedRole === "recruiter") {
    let sandboxCompany = await prisma.company.findUnique({
      where: { slug: SANDBOX_COMPANY_SLUG },
      select: { id: true },
    });

    if (!sandboxCompany) {
      sandboxCompany = await prisma.company.create({
        data: {
          slug: SANDBOX_COMPANY_SLUG,
          name: "CareerGap Sandbox",
          logoText: "CG",
          city: "Ho Chi Minh",
          industry: "Software",
          companySize: "50-100",
          description: "Sandbox company for demo recruiter accounts",
        },
        select: { id: true },
      });
    }

    user = await prisma.user.upsert({
      where: { email: DEMO_RECRUITER_EMAIL },
      update: {
        role: "recruiter",
        companyId: sandboxCompany.id,
      },
      create: {
        email: DEMO_RECRUITER_EMAIL,
        name: DEMO_RECRUITER_NAME,
        role: "recruiter",
        companyId: sandboxCompany.id,
        skills: "[]",
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        accountStatus: true,
        deletedAt: true,
        companyId: true,
        skills: true,
      },
    });
  } else {
    user = await prisma.user.upsert({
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
        role: true,
        accountStatus: true,
        deletedAt: true,
        companyId: true,
        skills: true,
      },
    });
  }

  if (user.deletedAt || user.accountStatus === "suspended") {
    return NextResponse.json(
      { error: "Account is suspended." },
      { status: 403 },
    );
  }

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

export async function DELETE() {
  const response = NextResponse.json(
    { ok: true, user: null },
    { status: 200 },
  );

  response.cookies.delete(AUTH_COOKIE);

  return response;
}
