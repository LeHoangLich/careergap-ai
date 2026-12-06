import {
  createHmac,
  randomBytes,
  scrypt,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";

export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
const DEV_FALLBACK_SECRET = "careergap-dev-session-secret";
const UUID_V4_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface SessionPayload {
  userId: string;
  email: string;
  iat: number;
  exp: number;
}

function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured) {
    return configured;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "SESSION_SECRET environment variable is required in production.",
    );
  }
  return DEV_FALLBACK_SECRET;
}

function scryptAsync(
  password: string,
  salt: string,
  keylen: number,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keylen, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(derivedKey);
    });
  });
}

export async function hashPasswordAsync(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derived = (await scryptAsync(password, salt, 64)).toString("hex");
  return `${salt}:${derived}`;
}

export async function verifyPasswordAsync(
  password: string,
  storedHash: string | null | undefined,
): Promise<boolean> {
  if (!storedHash || typeof storedHash !== "string") {
    return false;
  }
  const parts = storedHash.split(":");
  if (parts.length !== 2) {
    return false;
  }
  const [saltHex, hashHex] = parts;
  if (!saltHex || !hashHex || hashHex.length % 2 !== 0) {
    return false;
  }

  try {
    const expectedBuffer = Buffer.from(hashHex, "hex");
    const derivedBuffer = await scryptAsync(
      password,
      saltHex,
      expectedBuffer.length,
    );
    if (expectedBuffer.length !== derivedBuffer.length) {
      return false;
    }
    return timingSafeEqual(expectedBuffer, derivedBuffer);
  } catch {
    return false;
  }
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(
  password: string,
  storedHash: string | null | undefined,
): boolean {
  if (!storedHash || typeof storedHash !== "string") {
    return false;
  }
  const parts = storedHash.split(":");
  if (parts.length !== 2) {
    return false;
  }
  const [saltHex, hashHex] = parts;
  if (!saltHex || !hashHex || hashHex.length % 2 !== 0) {
    return false;
  }

  try {
    const expectedBuffer = Buffer.from(hashHex, "hex");
    const derivedBuffer = scryptSync(password, saltHex, expectedBuffer.length);
    if (expectedBuffer.length !== derivedBuffer.length) {
      return false;
    }
    return timingSafeEqual(expectedBuffer, derivedBuffer);
  } catch {
    return false;
  }
}

function signPayload(encodedPayload: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("base64url");
}

export function createSessionToken(
  payload: { userId: string; email: string },
  nowSeconds: number = Math.floor(Date.now() / 1000),
): string {
  const fullPayload: SessionPayload = {
    userId: payload.userId,
    email: payload.email.trim().toLowerCase(),
    iat: nowSeconds,
    exp: nowSeconds + SESSION_MAX_AGE_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), "utf8").toString(
    "base64url",
  );
  const signature = signPayload(encoded, getSessionSecret());
  return `${encoded}.${signature}`;
}

export function verifySessionToken(
  token: string | null | undefined,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): { userId: string; email: string } | null {
  if (!token || typeof token !== "string") {
    return null;
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    return null;
  }

  const [encoded, signature] = parts;
  if (!encoded || !signature) {
    return null;
  }

  let expectedSig: string;
  try {
    expectedSig = signPayload(encoded, getSessionSecret());
  } catch {
    return null;
  }

  const sigBuf = Buffer.from(signature, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (
    sigBuf.length !== expectedBuf.length ||
    !timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as Partial<SessionPayload>;

    if (
      typeof parsed.userId !== "string" ||
      !parsed.userId ||
      typeof parsed.email !== "string" ||
      !parsed.email ||
      typeof parsed.exp !== "number" ||
      parsed.exp <= nowSeconds
    ) {
      return null;
    }

    return {
      userId: parsed.userId,
      email: parsed.email,
    };
  } catch {
    return null;
  }
}

export function buildSessionCookieOptions() {
  return {
    httpOnly: true as const,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}

export function isValidAnonSessionId(
  value: string | null | undefined,
): value is string {
  return typeof value === "string" && UUID_V4_PATTERN.test(value);
}
