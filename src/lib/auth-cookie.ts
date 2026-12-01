import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { isValidAnonSessionId, verifySessionToken } from "@/lib/auth";
import { parseJsonArray, prisma } from "@/lib/db";
import { ANON_SESSION_COOKIE, AUTH_COOKIE } from "@/lib/i18n";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: "candidate" | "recruiter";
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
      companyId: true,
      skills: true,
    },
  });

  if (!user) {
    return null;
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role === "recruiter" ? "recruiter" : "candidate",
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

export function isDemoAuthEnabled(): boolean {
  return process.env.ENABLE_DEMO_AUTH?.trim().toLowerCase() !== "false";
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
