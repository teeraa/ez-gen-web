import "server-only";
import { randomBytes } from "node:crypto";

// Same Graph API version as ez-gen-api/apps/services/facebook.
const DIALOG_URL = "https://www.facebook.com/v24.0/dialog/oauth";

/** One sign-in attempt, kept in an httpOnly cookie between leaving for Facebook and coming back. */
export interface FacebookAttempt { state: string; next: string }

export const FACEBOOK_COOKIE = "ezgen_facebook";
export const FACEBOOK_COOKIE_PATH = "/api/auth/facebook";
export const FACEBOOK_ATTEMPT_SECONDS = 600;

export function newFacebookAttempt(next: string): FacebookAttempt {
  return { state: randomBytes(32).toString("base64url"), next };
}

export function facebookDialogUrl(facebook: { appId: string; redirectUrl: string }, attempt: FacebookAttempt): string {
  const url = new URL(DIALOG_URL);
  url.search = new URLSearchParams({
    client_id: facebook.appId,
    redirect_uri: facebook.redirectUrl,
    response_type: "code",
    scope: "public_profile,email",
    state: attempt.state,
    // Someone who refused to share their email is asked again; without this Facebook never does.
    auth_type: "rerequest",
  }).toString();
  return url.toString();
}

export function readFacebookAttempt(raw: string | undefined): FacebookAttempt | null {
  try {
    const v = JSON.parse(raw ?? "") as Partial<FacebookAttempt>;
    return [v.state, v.next].every((s) => typeof s === "string" && s !== "") ? (v as FacebookAttempt) : null;
  } catch {
    return null;
  }
}
