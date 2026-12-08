import "server-only"
import { isIP } from "node:net"
import { headers } from "next/headers"

/**
 * Every visitor reaches the Go API through this server, so the API's per-IP limits
 * (sign-in, sign-up, public share pages) need the visitor's address. The API trusts
 * this header only from addresses in its TRUSTED_PROXIES.
 * x-real-ip / the first x-forwarded-for entry come from the hosting proxy in front of Next.
 */
export async function clientIPHeader(): Promise<Record<string, string>> {
  const h = await headers()
  const candidate = (h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0] ?? "").trim()
  return isIP(candidate) ? { "X-Client-IP": candidate } : {}
}
