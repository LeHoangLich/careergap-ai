import { cookies } from "next/headers";
import { AUTH_COOKIE } from "@/lib/i18n";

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
