import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { GOOGLE_COOKIE, GOOGLE_COOKIE_PATH, readAttempt, redirectTo, sameState, signinError } from "@/lib/auth/google";
import { safeRedirectPath, startSession } from "@/lib/auth/session";
import { clientIPHeader } from "@/lib/client-ip";

const ERRORS: Record<string, string> = {
  GOOGLE_UNAVAILABLE: "google_unavailable",
  GOOGLE_EMAIL_UNVERIFIED: "google_unverified",
  GOOGLE_NOT_LINKED: "google_not_linked",
  RATE_LIMITED: "rate_limited",
};

/** Google's answer: checked against the attempt this browser started, then traded for a session. */
export async function GET(request: NextRequest) {
  const jar = await cookies();
  const attempt = readAttempt(jar.get(GOOGLE_COOKIE)?.value);
  // An attempt is used once, whatever comes of it.
  jar.delete({ name: GOOGLE_COOKIE, path: GOOGLE_COOKIE_PATH });
  const query = request.nextUrl.searchParams;
  if (!attempt || !sameState(attempt.state, query.get("state"))) return signinError("google_expired");
  const next = safeRedirectPath(attempt.next, "/studio/dashboard");
  const code = query.get("code");
  if (!code) return signinError(query.get("error") === "access_denied" ? "google_cancelled" : "google_failed", next);

  try {
    const response = await fetch(`${process.env.API_URL ?? "http://localhost:8080"}/api/v1/auth/google`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await clientIPHeader()) },
      body: JSON.stringify({ code, codeVerifier: attempt.verifier, nonce: attempt.nonce }),
      cache: "no-store",
    });
    const { payload } = await response.json();
    if (!response.ok) return signinError(ERRORS[payload?.errorCode] ?? "google_failed", next);
    await startSession(payload.accessToken, payload.expiresAt);
  } catch {
    return signinError("google_failed", next);
  }
  return redirectTo(next);
}
