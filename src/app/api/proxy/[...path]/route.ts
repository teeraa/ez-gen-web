import { type NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"
import { SESSION_COOKIE } from "@/lib/auth/session"
import { errorEnvelope } from "@/lib/api-envelope"

const API_URL = process.env.API_URL ?? "http://localhost:8080"

type Params = { path: string[] }

async function proxy(req: NextRequest, params: Params): Promise<NextResponse> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value
  if (!token) return NextResponse.json(errorEnvelope(401,"UNAUTHORIZED","กรุณาเข้าสู่ระบบเพื่อดำเนินการต่อ"),{status:401})
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    const origin = req.headers.get("origin")
    if (origin) {
      // Next normalizes loopback URLs to localhost; Host preserves the browser's actual authority.
      const host = req.headers.get("host") ?? req.nextUrl.host
      let expectedOrigin: string | null = null
      if (host && /^[a-zA-Z0-9.[\]:_-]+$/.test(host)) {
        try { expectedOrigin = new URL(`${req.nextUrl.protocol}//${host}`).origin } catch { /* Reject invalid authorities. */ }
      }
      if (origin !== expectedOrigin) return NextResponse.json(errorEnvelope(403,"FORBIDDEN","ไม่สามารถยืนยันที่มาของคำขอ"),{status:403})
    }
  }
  const path = params.path.join("/")
  const targetUrl = new URL(`/api/v1/${path}`, API_URL)

  req.nextUrl.searchParams.forEach((v, k) => targetUrl.searchParams.set(k, v))

  const headers: Record<string, string> = {}
  headers["Authorization"] = `Bearer ${token}`
  const ifNoneMatch = req.headers.get("if-none-match")
  if (ifNoneMatch) headers["If-None-Match"] = ifNoneMatch
  const lastEventId = req.headers.get("last-event-id")
  if (lastEventId) headers["Last-Event-ID"] = lastEventId

  const contentType = req.headers.get("content-type") ?? ""
  const isMultipart = contentType.includes("multipart/form-data")

  const isEditorUpload = req.method === "POST" && /^video-editor\/projects\/[^/]+\/assets$/.test(path)
  const isChatStream = req.method === "POST" && /^video-editor\/projects\/[^/]+\/ai-chat\/messages$/.test(path)
  const isFilmEvents = req.method === "GET" && /^film\/episodes\/[^/]+\/events$/.test(path)
  const isUserEvents = req.method === "GET" && path === "events"
  // Chunked uploads: raw bytes (never decoded as text), one 5 MiB chunk per request.
  const isUploadChunk = req.method === "PUT" && (/^video-editor\/projects\/[^/]+\/uploads\/[^/]+\/chunks\/\d+$/.test(path) || /^film\/episodes\/[^/]+\/music\/chunks\/\d+$/.test(path))
  let body: BodyInit | undefined
  if (isUploadChunk) {
    const maxChunk = 6 * 1024 * 1024
    if (Number(req.headers.get("content-length")) > maxChunk) return NextResponse.json(errorEnvelope(413,"FILE_TOO_LARGE","ส่วนของไฟล์ใหญ่เกินกำหนด"),{status:413})
    const bytes = await req.arrayBuffer()
    if (bytes.byteLength > maxChunk) return NextResponse.json(errorEnvelope(413,"FILE_TOO_LARGE","ส่วนของไฟล์ใหญ่เกินกำหนด"),{status:413})
    body = bytes
    headers["Content-Type"] = "application/octet-stream"
  } else if (isEditorUpload) {
    const maxBody = 55 * 1024 * 1024
    if (!isMultipart) return NextResponse.json(errorEnvelope(422,"INVALID_FILE_TYPE","กรุณาส่งไฟล์วิดีโอ"),{status:422})
    if (Number(req.headers.get("content-length")) > maxBody) return NextResponse.json(errorEnvelope(413,"FILE_TOO_LARGE","ไฟล์มีขนาดใหญ่เกินกำหนด"),{status:413})
    const reader = req.body?.getReader()
    if (!reader) return NextResponse.json(errorEnvelope(422,"VALIDATION_ERROR","ไม่พบไฟล์วิดีโอ"),{status:422})
    const chunks: Uint8Array[] = []
    let bytes = 0
    try {
      while (true) {
        const chunk = await reader.read()
        if (chunk.done) break
        bytes += chunk.value.byteLength
        if (bytes > maxBody) { await reader.cancel(); return NextResponse.json(errorEnvelope(413,"FILE_TOO_LARGE","ไฟล์มีขนาดใหญ่เกินกำหนด"),{status:413}) }
        chunks.push(chunk.value)
      }
    } catch { return NextResponse.json(errorEnvelope(400,"INVALID_UPLOAD","รับไฟล์ไม่ครบ กรุณาลองใหม่"),{status:400}) }
    finally { reader.releaseLock() }
    const combined = new Uint8Array(bytes)
    let offset = 0
    for (const chunk of chunks) { combined.set(chunk, offset); offset += chunk.byteLength }
    body = combined.buffer
    headers["Content-Type"] = contentType
  } else if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    if (isMultipart) {
      body = await req.formData()
    } else {
      headers["Content-Type"] = "application/json"
      body = await req.text()
    }
  }

  try {
    const upstream = await fetch(targetUrl.toString(), {
      method: req.method,
      headers,
      body,
      cache: "no-store",
      ...(isEditorUpload ? { signal: AbortSignal.timeout(145000) } : {}),
      ...(isChatStream || isFilmEvents || isUserEvents ? { signal: req.signal } : {}),
    })
    // AI chat replies, film changes and "what changed" notices are server-sent events; pass them through unbuffered.
    if ((isChatStream || isFilmEvents || isUserEvents) && upstream.ok && (upstream.headers.get("content-type") ?? "").includes("text/event-stream") && upstream.body) {
      return new NextResponse(upstream.body, { status: upstream.status, headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" } })
    }
    const responseHeaders = new Headers()
    for (const name of ["ETag", "Retry-After"]) {
      const value = upstream.headers.get(name)
      if (value !== null) responseHeaders.set(name, value)
    }

    // 204/304 must not carry a body — NextResponse.json() would throw on them.
    if (upstream.status === 204 || upstream.status === 304) {
      return new NextResponse(null, { status: upstream.status, headers: responseHeaders })
    }

    const text = await upstream.text()
    let json: unknown
    try { json = JSON.parse(text) } catch { json = errorEnvelope(upstream.status, upstream.ok ? "INVALID_RESPONSE" : "UPSTREAM_ERROR", text) }

    if (req.method === "GET" && ["image-capabilities", "video-capabilities"].includes(path) && upstream.ok &&
      typeof json === "object" && json !== null && "payload" in json &&
      typeof json.payload === "object" && json.payload !== null) {
      json = {
        ...json,
        payload: {
          ...json.payload,
          connectionMode: process.env.STUDIO_CONNECTION_MODE === "fixture" ? "fixture" : "configured",
        },
      }
    }

    return NextResponse.json(json, { status: upstream.status, headers: responseHeaders })
  } catch {
    return NextResponse.json(
      errorEnvelope(503, "UPSTREAM_UNAVAILABLE", "ไม่สามารถเชื่อมต่อระบบได้ กรุณาลองใหม่"),
      { status: 503 }
    )
  }
}

export async function GET(req: NextRequest, { params }: { params: Promise<Params> }) {
  return proxy(req, await params)
}
export async function POST(req: NextRequest, { params }: { params: Promise<Params> }) {
  return proxy(req, await params)
}
export async function PUT(req: NextRequest, { params }: { params: Promise<Params> }) {
  return proxy(req, await params)
}
export async function PATCH(req: NextRequest, { params }: { params: Promise<Params> }) {
  return proxy(req, await params)
}
export async function DELETE(req: NextRequest, { params }: { params: Promise<Params> }) {
  return proxy(req, await params)
}
