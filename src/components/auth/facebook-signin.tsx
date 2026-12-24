"use client"

import { useSyncExternalStore } from "react"

// Meta's own "f" logo from its brand resource center, unchanged. As a background, a missing file leaves
// the button without an icon instead of with a broken picture.
const FACEBOOK_ICON = { backgroundImage: "url(/facebook-f.svg)" }

// Facebook refuses its login inside other apps' browsers; its own and Instagram's are fine.
const IN_APP = /\bLine\/|musical_ly|BytedanceWebview|TikTok/i
const subscribe = () => () => {}
const inAppBrowser = () => IN_APP.test(navigator.userAgent) ? (/\bLine\//i.test(navigator.userAgent) ? "line" : "app") : ""

/** `disabled` holds the button back until the human check on the page has passed. */
export function FacebookSignIn({ label, next, disabled }: { label: string; next: string; disabled: boolean }) {
  const app = useSyncExternalStore(subscribe, inAppBrowser, () => "")
  const query = new URLSearchParams({ next })
  return (
    <div className="google-signin">
      {app ? (
        <p role="note" className="google-note">
          เข้าสู่ระบบด้วย Facebook ในเบราว์เซอร์ของแอปนี้ไม่ได้ {app === "line"
            // LINE opens links with this parameter in the phone's own browser.
            ? <a href={`/signin?${query}&openExternalBrowser=1`}>เปิดในเบราว์เซอร์ของเครื่อง</a>
            : "กรุณาเปิดหน้านี้ใน Chrome หรือ Safari"}
        </p>
      ) : disabled ? (
        <a className="google-button facebook-button" style={FACEBOOK_ICON} role="link" aria-disabled="true">{label}</a>
      ) : (
        // A plain link: this leaves the app, and prefetching it would start a sign-in.
        <a className="google-button facebook-button" style={FACEBOOK_ICON} href={`/api/auth/facebook/start?${query}`}>{label}</a>
      )}
    </div>
  )
}
