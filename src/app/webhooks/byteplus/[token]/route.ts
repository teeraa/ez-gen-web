import type { NextRequest } from "next/server"

const API_URL = process.env.API_URL ?? "http://localhost:8080"
const MAX_BODY = 1024 * 1024

/**
 * BytePlus calls this when a video task changes status, when ARK_CALLBACK_BASE_URL of the API is the
 * address of this site. The API checks the token; here the call is only passed on, never logged.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(token)) return new Response(null, { status: 404 })
  if (Number(req.headers.get("content-length")) > MAX_BODY) return new Response(null, { status: 413 })
  const body = await req.arrayBuffer()
  if (body.byteLength > MAX_BODY) return new Response(null, { status: 413 })
  try {
    const upstream = await fetch(new URL(`/webhooks/byteplus/${token}`, API_URL), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    })
    return new Response(null, { status: upstream.status })
  } catch {
    // An error status makes BytePlus call again.
    return new Response(null, { status: 503 })
  }
}
