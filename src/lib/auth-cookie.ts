import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { isValidAnonSessionId, verifySessionToken } from "@/lib/auth";
import { parseJsonArray, prisma } from "@/lib/db";
import { ANON_SESSION_COOKIE, AUTH_COOKIE } from "@/lib/i18n";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: "candidate" | "recruiter" | "admin";
  adminTier: "super_admin" | "moderator" | null;
  accountStatus: "registered" | "email_verified" | "active" | "suspended";
  phone: string | null;
  companyId: string | null;
  skills: string[];
}

function safeDecodeCookieValue(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export async function readCookieFromRequest(
  name: string,
  request?: Request,
): Promise<string | null> {
  try {
    const store = await cookies();
    const raw = store.get(name)?.value;
    if (typeof raw === "string" && raw.length > 0) {
      return safeDecodeCookieValue(raw);
    }
  } catch {
    // Called outside Next.js request AsyncLocalStorage (e.g., direct test invocation)
  }

  const cookieHeader = request?.headers?.get("cookie");
  if (!cookieHeader) {
    return null;
  }

  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;

    const rawKey = trimmed.slice(0, eqIndex).trim();
    if (rawKey === name) {
      const rawValue = trimmed.slice(eqIndex + 1).trim();
      if (!rawValue) return null;
      return safeDecodeCookieValue(rawValue);
    }
  }

  return null;
}

export async function readAuthCookieFromRequest(
  request?: Request,
): Promise<string | null> {
  return readCookieFromRequest(AUTH_COOKIE, request);
}

export async function getAuthenticatedUser(
  request?: Request,
): Promise<AuthenticatedUser | null> {
  const rawToken = await readAuthCookieFromRequest(request);
  const payload = verifySessionToken(rawToken);
  if (!payload) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      adminTier: true,
      accountStatus: true,
      deletedAt: true,
      phone: true,
      companyId: true,
      skills: true,
    },
  });

  if (!user || user.deletedAt) {
    return null;
  }

  const normalizedRole =
    user.role === "recruiter" || user.role === "admin" ? user.role : "candidate";
  const normalizedAdminTier =
    normalizedRole === "admin"
      ? user.adminTier === "super_admin"
        ? "super_admin"
        : "moderator"
      : null;
  const normalizedStatus =
    user.accountStatus === "registered" ||
    user.accountStatus === "email_verified" ||
    user.accountStatus === "suspended"
      ? user.accountStatus
      : "active";

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: normalizedRole,
    adminTier: normalizedAdminTier,
    accountStatus: normalizedStatus,
    phone: user.phone ?? null,
    companyId: user.companyId ?? null,
    skills: parseJsonArray(user.skills),
  };
}

export async function requireAuthenticatedUser(
  request?: Request,
): Promise<{ user: AuthenticatedUser } | { response: NextResponse }> {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return {
      response: NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      ),
    };
  }
  if (user.accountStatus === "suspended") {
    return {
      response: NextResponse.json(
        { error: "Account is suspended." },
        { status: 403 },
      ),
    };
  }
  return { user };
}

export async function requireRecruiter(
  request?: Request,
  targetCompanyId?: string | null,
): Promise<
  { user: AuthenticatedUser & { companyId: string } } | { response: NextResponse }
> {
  const auth = await requireAuthenticatedUser(request);
  if ("response" in auth) {
    return auth;
  }

  if (auth.user.accountStatus === "suspended") {
    return {
      response: NextResponse.json(
        { error: "Account is suspended." },
        { status: 403 },
      ),
    };
  }

  if (auth.user.accountStatus === "registered") {
    return {
      response: NextResponse.json(
        { error: "Please verify your email first." },
        { status: 403 },
      ),
    };
  }

  if (auth.user.role !== "recruiter" || !auth.user.companyId) {
    return {
      response: NextResponse.json(
        { error: "Recruiter access required." },
        { status: 403 },
      ),
    };
  }

  if (targetCompanyId && auth.user.companyId !== targetCompanyId) {
    return {
      response: NextResponse.json(
        { error: "Forbidden for this company." },
        { status: 403 },
      ),
    };
  }

  return {
    user: {
      ...auth.user,
      companyId: auth.user.companyId,
    },
  };
}

export async function requireAdmin(
  request?: Request,
): Promise<{ user: AuthenticatedUser } | { response: NextResponse }> {
  const auth = await requireAuthenticatedUser(request);
  if ("response" in auth) {
    return auth;
  }

  if (auth.user.role !== "admin") {
    return {
      response: NextResponse.json(
        { error: "Admin access required." },
        { status: 403 },
      ),
    };
  }

  return { user: auth.user };
}

export async function requireSuperAdmin(
  request?: Request,
): Promise<{ user: AuthenticatedUser } | { response: NextResponse }> {
  const auth = await requireAdmin(request);
  if ("response" in auth) {
    return auth;
  }
  if (auth.user.adminTier !== "super_admin") {
    return {
      response: NextResponse.json(
        { error: "Super Admin access required." },
        { status: 403 },
      ),
    };
  }
  return { user: auth.user };
}

export function isDemoAuthEnabled(): boolean {
  const flag = process.env.ENABLE_DEMO_AUTH?.trim().toLowerCase();
  if (process.env.NODE_ENV === "production") {
    return flag === "true";
  }
  return flag !== "false";
}

export async function readAnonSessionId(
  request?: Request,
): Promise<string | null> {
  const value = await readCookieFromRequest(ANON_SESSION_COOKIE, request);
  return isValidAnonSessionId(value) ? value : null;
}

export async function mergeAnonHistoryToUser(
  userId: string,
  request?: Request,
): Promise<number> {
  const anonSessionId = await readAnonSessionId(request);
  if (!anonSessionId) {
    return 0;
  }

  const result = await prisma.careerGapAnalysis.updateMany({
    where: {
      userId: null,
      sessionId: anonSessionId,
    },
    data: { userId },
  });

  return result.count;
}
