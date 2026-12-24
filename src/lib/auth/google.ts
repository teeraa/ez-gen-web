import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const API_URL = process.env.API_URL ?? "http://localhost:8080";
const AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";

/** What the sign-in pages offer. `google` is null until GOOGLE_* is set on the API. */
export interface AuthOptions {
  passwordSignup: boolean;
  google: { clientId: string; redirectUrl: string } | null;
  /** Null until FACEBOOK_* is set on the API; missing from an older API. */
  facebook?: { appId: string; redirectUrl: string } | null;
  /** Cloudflare Turnstile's public key; empty = no human check. */
  turnstileSiteKey?: string;
}

/** Null when the API cannot be reached or does not know the endpoint yet. */
export async function getAuthOptions(): Promise<AuthOptions | null> {
  try {
    const response = await fetch(`${API_URL}/api/v1/auth/options`, { cache: "no-store" });
    if (!response.ok) return null;
    return (await response.json()).payload as AuthOptions;
  } catch {
    return null;
  }
}

/** One sign-in attempt, kept in an httpOnly cookie between leaving for Google and coming back. */
export interface GoogleAttempt { state: string; nonce: string; verifier: string; next: string }

export const GOOGLE_COOKIE = "ezgen_google";
export const GOOGLE_COOKIE_PATH = "/api/auth/google";
export const GOOGLE_ATTEMPT_SECONDS = 600;

const secret = () => randomBytes(32).toString("base64url");

export function newAttempt(next: string): GoogleAttempt {
  return { state: secret(), nonce: secret(), verifier: secret(), next };
}

export function authorizeUrl(google: { clientId: string; redirectUrl: string }, attempt: GoogleAttempt): string {
  const url = new URL(AUTHORIZE_URL);
  url.search = new URLSearchParams({
    client_id: google.clientId,
    redirect_uri: google.redirectUrl,
    response_type: "code",
    scope: "openid email profile",
    state: attempt.state,
    nonce: attempt.nonce,
    code_challenge: createHash("sha256").update(attempt.verifier).digest("base64url"),
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return url.toString();
}

export function readAttempt(raw: string | undefined): GoogleAttempt | null {
  try {
    const v = JSON.parse(raw ?? "") as Partial<GoogleAttempt>;
    return [v.state, v.nonce, v.verifier, v.next].every((s) => typeof s === "string" && s !== "") ? (v as GoogleAttempt) : null;
  } catch {
    return null;
  }
}

/** The answer belongs to the attempt this browser started. */
export function sameState(expected: string, got: string | null): boolean {
  const a = Buffer.from(expected), b = Buffer.from(got ?? "");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Redirects by path, so the browser stays on the host it is on whatever the server thinks its own is. */
export function redirectTo(location: string): Response {
  return new Response(null, { status: 303, headers: { Location: location, "Cache-Control": "no-store" } });
}

export function signinError(code: string, next?: string): Response {
  const q = new URLSearchParams({ error: code });
  if (next) q.set("next", next);
  return redirectTo(`/signin?${q}`);
}
