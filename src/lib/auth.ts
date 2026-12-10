import crypto from "node:crypto";
import { cookies } from "next/headers";

export const SESSION_COOKIE_NAME = "cv_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

function getSessionSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    process.env.APP_PASSCODE ||
    "concept-validator-dev-secret-change-in-production"
  );
}

export function getConfiguredPasscode(): string {
  return process.env.APP_PASSCODE || "";
}

export function isAuthEnforced(): boolean {
  return Boolean(process.env.APP_PASSCODE && process.env.APP_PASSCODE.trim().length > 0);
}

export function verifyPasscode(candidate: string): boolean {
  const configured = getConfiguredPasscode();
  if (!configured) {
    // Allow local dev access if APP_PASSCODE is explicitly left unset
    return process.env.NODE_ENV !== "production";
  }
  const a = Buffer.from(candidate);
  const b = Buffer.from(configured);
  if (a.length !== b.length) {
    // Run a dummy comparison to keep timing uniform
    crypto.timingSafeEqual(
      crypto.createHash("sha256").update(a).digest(),
      crypto.createHash("sha256").update(b).digest()
    );
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(payloadB64)
    .digest("base64url");
}

export function createSessionToken(): string {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    sub: "operator",
    iat: now,
    exp: now + SESSION_MAX_AGE_SECONDS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): boolean {
  if (!isAuthEnforced()) {
    return process.env.NODE_ENV !== "production";
  }
  if (!token || !token.includes(".")) return false;
  const [payloadB64, sig] = token.split(".");
  if (!payloadB64 || !sig) return false;

  const expected = signPayload(payloadB64);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return false;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as { exp?: number };
    const now = Math.floor(Date.now() / 1000);
    return typeof parsed.exp === "number" && parsed.exp > now;
  } catch {
    return false;
  }
}

export async function isAuthenticatedRequest(): Promise<boolean> {
  if (!isAuthEnforced() && process.env.NODE_ENV !== "production") {
    return true;
  }
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export function getSessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}
