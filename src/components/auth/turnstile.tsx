"use client"

import { useEffect, useRef, useState } from "react"

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"

interface TurnstileApi {
  render(el: HTMLElement, options: Record<string, unknown>): string
  reset(id: string): void
  remove(id: string): void
}
const api = () => (window as unknown as { turnstile?: TurnstileApi }).turnstile

let loading: Promise<TurnstileApi> | null = null

/** Loads Cloudflare's script once; a failed load can be tried again. */
function loadTurnstile(): Promise<TurnstileApi> {
  const ready = api()
  if (ready) return Promise.resolve(ready)
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script")
    const fail = () => { loading = null; script.remove(); reject(new Error("turnstile")) }
    script.src = SCRIPT
    script.async = true
    script.onload = () => { const t = api(); if (t) resolve(t); else fail() }
    script.onerror = fail
    document.head.append(script)
  })
  return loading
}

/**
 * Cloudflare's human check for the whole page: its token goes along with the form whose id is `form` as
 * `turnstileToken`, and `onReady` tells the page when its buttons may be used. A token works once, so every new `attempt` (the last answer of the form)
 * asks for another.
 */
export function Turnstile({ siteKey, form, action, attempt, onReady }: { siteKey: string; form: string; action: "login" | "signup"; attempt: unknown; onReady: (ready: boolean) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const widget = useRef<string | null>(null)
  const [token, setToken] = useState("")
  const [failed, setFailed] = useState(false)
  const [tries, setTries] = useState(0)
  const notify = useRef(onReady)
  useEffect(() => { notify.current = onReady })
  useEffect(() => { notify.current(token !== "") }, [token])

  useEffect(() => {
    let gone = false
    loadTurnstile().then((t) => {
      if (gone || !box.current) return
      widget.current = t.render(box.current, {
        sitekey: siteKey,
        action,
        language: "th",
        size: "flexible",
        theme: document.documentElement.dataset.theme === "dark" ? "dark" : "light",
        // The token is sent by the hidden input below.
        "response-field": false,
        callback: (value: string) => { setFailed(false); setToken(value) },
        "expired-callback": () => setToken(""),
        "timeout-callback": () => setToken(""),
        "error-callback": () => { setToken(""); setFailed(true); return true },
      })
    }).catch(() => { if (!gone) setFailed(true) })
    return () => {
      gone = true
      if (widget.current) api()?.remove(widget.current)
      widget.current = null
      setToken("")
    }
  }, [siteKey, action, tries])

  const answered = useRef(attempt)
  useEffect(() => {
    if (answered.current === attempt) return
    answered.current = attempt
    setToken("")
    if (widget.current) api()?.reset(widget.current)
  }, [attempt])

  return (
    <div className="turnstile">
      <div ref={box} />
      <input type="hidden" form={form} name="turnstileToken" value={token} />
      {failed && !token && (
        <p role="alert">
          โหลดการตรวจสอบบอทไม่ได้ ถ้าใช้ตัวบล็อกโฆษณาให้ปิดก่อน{" "}
          <button type="button" onClick={() => { setFailed(false); setTries((n) => n + 1) }}>ลองอีกครั้ง</button>
        </p>
      )}
    </div>
  )
}
