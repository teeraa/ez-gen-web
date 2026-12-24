"use client"

import { useSyncExternalStore } from "react"
import { useSearchParams } from "next/navigation"
import { ErrorNotice } from "@/components/ui"

const ERRORS: Record<string, string> = {
  google_unavailable: "ยังไม่ได้เปิดใช้การเข้าสู่ระบบด้วย Google",
  google_expired: "การเข้าสู่ระบบหมดเวลาหรือเริ่มจากหน้าอื่น กรุณากดเข้าสู่ระบบด้วย Google อีกครั้ง",
  google_cancelled: "ยกเลิกการเข้าสู่ระบบด้วย Google แล้ว",
  google_unverified: "บัญชี Google นี้ยังไม่ได้ยืนยันอีเมล กรุณายืนยันกับ Google ก่อน",
  google_not_linked: "อีเมลนี้มีบัญชีอยู่แล้วและผูกกับ Google บัญชีนี้ไม่ได้ กรุณาเข้าสู่ระบบด้วยวิธีเดิม",
  google_failed: "เข้าสู่ระบบด้วย Google ไม่สำเร็จ กรุณาลองอีกครั้ง",
  facebook_unavailable: "ยังไม่ได้เปิดใช้การเข้าสู่ระบบด้วย Facebook",
  facebook_expired: "การเข้าสู่ระบบหมดเวลาหรือเริ่มจากหน้าอื่น กรุณากดเข้าสู่ระบบด้วย Facebook อีกครั้ง",
  facebook_cancelled: "ยกเลิกการเข้าสู่ระบบด้วย Facebook แล้ว",
  facebook_no_email: "ไม่ได้รับอีเมลจาก Facebook กรุณาลองอีกครั้งและอนุญาตให้แชร์อีเมล ถ้าบัญชี Facebook ไม่มีอีเมล กรุณาใช้วิธีอื่น",
  facebook_not_linked: "อีเมลนี้มีบัญชีอยู่แล้ว กรุณาเข้าสู่ระบบด้วยวิธีเดิม",
  facebook_failed: "เข้าสู่ระบบด้วย Facebook ไม่สำเร็จ กรุณาลองอีกครั้ง",
  rate_limited: "เข้าสู่ระบบบ่อยเกินไป กรุณารอสักครู่แล้วลองอีกครั้ง",
}

// Google's own "G" from its Sign-in branding kit, unchanged. As a background, a missing file leaves the
// button without an icon instead of with a broken picture.
const GOOGLE_ICON = { backgroundImage: "url(/google-g.svg)" }

// Browsers inside these apps are refused by Google ("disallowed_useragent").
const IN_APP = /\bLine\/|FBAN|FBAV|FB_IAB|Instagram|musical_ly|BytedanceWebview|TikTok/i
const subscribe = () => () => {}
const inAppBrowser = () => IN_APP.test(navigator.userAgent) ? (/\bLine\//i.test(navigator.userAgent) ? "line" : "app") : ""

/** Why the last Google or Facebook sign-in did not work, from the address the callback sent the browser to. */
export function ProviderError() {
  const code = useSearchParams().get("error")
  const message = code ? ERRORS[code] : undefined
  return message ? <div className="mb-3.5"><ErrorNotice message={message} /></div> : null
}

/** `disabled` holds the button back until the human check on the page has passed. */
export function GoogleSignIn({ label, next, note, disabled }: { label: string; next: string; note?: string; disabled: boolean }) {
  const app = useSyncExternalStore(subscribe, inAppBrowser, () => "")
  const query = new URLSearchParams({ next })
  return (
    <div className="google-signin">
      {app ? (
        <p role="note" className="google-note">
          Google ไม่อนุญาตให้เข้าสู่ระบบในเบราว์เซอร์ของแอปนี้ {app === "line"
            // LINE opens links with this parameter in the phone's own browser.
            ? <a href={`/signin?${query}&openExternalBrowser=1`}>เปิดในเบราว์เซอร์ของเครื่อง</a>
            : "กรุณาเปิดหน้านี้ใน Chrome หรือ Safari"}
        </p>
      ) : disabled ? (
        <a className="google-button" style={GOOGLE_ICON} role="link" aria-disabled="true">{label}</a>
      ) : (
        // A plain link: this leaves the app, and prefetching it would start a sign-in.
        <a className="google-button" style={GOOGLE_ICON} href={`/api/auth/google/start?${query}`}>{label}</a>
      )}
      {note && <small>{note}</small>}
    </div>
  )
}

export function OrDivider() {
  return <div className="auth-or" role="separator"><span>หรือ</span></div>
}
