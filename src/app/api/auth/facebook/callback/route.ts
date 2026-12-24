import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { FACEBOOK_COOKIE, FACEBOOK_COOKIE_PATH, readFacebookAttempt } from "@/lib/auth/facebook";
import { redirectTo, sameState, signinError } from "@/lib/auth/google";
import { safeRedirectPath, startSession } from "@/lib/auth/session";
import { clientIPHeader } from "@/lib/client-ip";

const ERRORS: Record<string, string> = {
  FACEBOOK_UNAVAILABLE: "facebook_unavailable",
  FACEBOOK_NO_EMAIL: "facebook_no_email",
  FACEBOOK_NOT_LINKED: "facebook_not_linked",
  RATE_LIMITED: "rate_limited",
};

/** Facebook's answer: checked against the attempt this browser started, then traded for a session. */
export async function GET(request: NextRequest) {
  const jar = await cookies();
  const attempt = readFacebookAttempt(jar.get(FACEBOOK_COOKIE)?.value);
  // An attempt is used once, whatever comes of it.
  jar.delete({ name: FACEBOOK_COOKIE, path: FACEBOOK_COOKIE_PATH });
  const query = request.nextUrl.searchParams;
  if (!attempt || !sameState(attempt.state, query.get("state"))) return signinError("facebook_expired");
  const next = safeRedirectPath(attempt.next, "/studio/dashboard");
  const code = query.get("code");
  if (!code) return signinError(query.get("error") === "access_denied" ? "facebook_cancelled" : "facebook_failed", next);

  try {
    const response = await fetch(`${process.env.API_URL ?? "http://localhost:8080"}/api/v1/auth/facebook`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await clientIPHeader()) },
      body: JSON.stringify({ code }),
      cache: "no-store",
    });
    const { payload } = await response.json();
    if (!response.ok) return signinError(ERRORS[payload?.errorCode] ?? "facebook_failed", next);
    await startSession(payload.accessToken, payload.expiresAt);
  } catch {
    return signinError("facebook_failed", next);
  }
  // Facebook adds "#_=_" to its redirect, and browsers carry it along unless the next one has its own.
  return redirectTo(next.includes("#") ? next : `${next}#`);
}
