import { cacheLife } from "next/cache"
import type { AspectRatio, PublicShareDTO } from "@/types/api"
import { clientIPHeader } from "@/lib/client-ip"

const API_URL = process.env.API_URL ?? "http://localhost:8080"

// 256-bit base64url tokens are exactly 43 chars; anything else can't exist, so skip the backend call.
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/

// The backend rate-limits /public per visitor IP, so the visitor address is forwarded
// (X-Client-IP); otherwise every visitor would share this server's single bucket.
export async function getPublicShare(token: string): Promise<PublicShareDTO | null> {
  if (!TOKEN_RE.test(token)) return null
  return lookupPublicShare(token, await clientIPHeader())
}

// Cached for 60s per token and visitor. Revocation is allowed to lag by up to a minute (backend contract).
async function lookupPublicShare(token: string, client: Record<string, string>): Promise<PublicShareDTO | null> {
  "use cache"
  cacheLife({ stale: 60, revalidate: 60, expire: 300 })

  const res = await fetch(`${API_URL}/api/v1/public/shares/${token}`, { headers: { Accept: "application/json", ...client } })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`share lookup failed: ${res.status}`)
  const json = (await res.json()) as { payload: PublicShareDTO }
  return json.payload
}

const VIDEO_SIZE: Record<AspectRatio, { width: number; height: number }> = {
  "16:9": { width: 1280, height: 720 },
  "9:16": { width: 720, height: 1280 },
  "1:1": { width: 1080, height: 1080 },
  "4:3": { width: 960, height: 720 },
  "3:4": { width: 720, height: 960 },
  "21:9": { width: 1680, height: 720 },
}

export function videoSize(ratio: AspectRatio) {
  return VIDEO_SIZE[ratio] ?? VIDEO_SIZE["16:9"]
}
