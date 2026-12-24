import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { authorizeUrl, getAuthOptions, GOOGLE_ATTEMPT_SECONDS, GOOGLE_COOKIE, GOOGLE_COOKIE_PATH, newAttempt, redirectTo, signinError } from "@/lib/auth/google";
import { safeRedirectPath } from "@/lib/auth/session";

/** Sends the browser to Google, remembering this attempt in a cookie the callback checks. */
export async function GET(request: NextRequest) {
  const next = safeRedirectPath(request.nextUrl.searchParams.get("next"), "/studio/dashboard");
  const options = await getAuthOptions();
  if (!options?.google) return signinError("google_unavailable", next);
  const attempt = newAttempt(next);
  (await cookies()).set(GOOGLE_COOKIE, JSON.stringify(attempt), {
    httpOnly: true,
    // Google's redirect back is a cross-site top-level navigation: "strict" would drop the cookie.
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: GOOGLE_COOKIE_PATH,
    maxAge: GOOGLE_ATTEMPT_SECONDS,
  });
  return redirectTo(authorizeUrl(options.google, attempt));
}
