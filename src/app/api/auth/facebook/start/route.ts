import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { FACEBOOK_ATTEMPT_SECONDS, FACEBOOK_COOKIE, FACEBOOK_COOKIE_PATH, facebookDialogUrl, newFacebookAttempt } from "@/lib/auth/facebook";
import { getAuthOptions, redirectTo, signinError } from "@/lib/auth/google";
import { safeRedirectPath } from "@/lib/auth/session";

/** Sends the browser to Facebook, remembering this attempt in a cookie the callback checks. */
export async function GET(request: NextRequest) {
  const next = safeRedirectPath(request.nextUrl.searchParams.get("next"), "/studio/dashboard");
  const options = await getAuthOptions();
  if (!options?.facebook) return signinError("facebook_unavailable", next);
  const attempt = newFacebookAttempt(next);
  (await cookies()).set(FACEBOOK_COOKIE, JSON.stringify(attempt), {
    httpOnly: true,
    // Facebook's redirect back is a cross-site top-level navigation: "strict" would drop the cookie.
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: FACEBOOK_COOKIE_PATH,
    maxAge: FACEBOOK_ATTEMPT_SECONDS,
  });
  return redirectTo(facebookDialogUrl(options.facebook, attempt));
}
