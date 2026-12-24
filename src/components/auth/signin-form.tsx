"use client"

import { useActionState, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { LogIn } from "lucide-react"
import { signInAction, type AuthFormState } from "@/app/(auth)/actions"
import { Button, ErrorNotice, Input } from "@/components/ui"
import { FacebookSignIn } from "./facebook-signin"
import { GoogleSignIn, OrDivider, ProviderError } from "./google-signin"
import { Turnstile } from "./turnstile"

export function SignInForm({ google, facebook, passwordSignup, turnstileSiteKey }: { google: boolean; facebook: boolean; passwordSignup: boolean; turnstileSiteKey: string }) {
  const [human, setHuman] = useState(false)
  // Nothing on the page can be used before the human check has passed.
  const locked = !!turnstileSiteKey && !human
  const next = useSearchParams().get("next") ?? "/studio/dashboard"
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(signInAction, {})
  const [email, setEmail] = useState(state.email ?? "")
  const [password, setPassword] = useState("")

  return (
    <div className="modal">
      <div className="modal-head">
        <div>
          <span className="eyebrow">ยินดีต้อนรับกลับ</span>
          <h2 className="mt-1.5">เข้าสู่ระบบ</h2>
          <p>เข้าสู่สตูดิโอเพื่อสร้างตัวละครและจัดเก็บผลงานของคุณ</p>
        </div>
      </div>

      <ProviderError />
      {google && <GoogleSignIn label="เข้าสู่ระบบด้วย Google" next={next} disabled={locked} />}
      {facebook && <FacebookSignIn label="เข้าสู่ระบบด้วย Facebook" next={next} disabled={locked} />}
      {(google || facebook) && <OrDivider />}

      <form action={formAction} className="flex flex-col gap-3.5">
        <input type="hidden" name="next" value={next} />
        <Input label="อีเมล" name="email" type="email" autoComplete="email" required
          value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" />
        <Input label="รหัสผ่าน" name="password" type="password" autoComplete="current-password" required
          value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" />
        {state.error && <ErrorNotice message={state.error} />}
        {turnstileSiteKey && <Turnstile siteKey={turnstileSiteKey} action="login" attempt={state} onReady={setHuman} />}
        <Button type="submit" variant="primary" size="lg" loading={pending} disabled={pending || locked} icon={<LogIn />} className="mt-1 w-full">
          เข้าสู่ระบบ
        </Button>
      </form>

      <p className="auth-switch">
        ยังไม่มีบัญชี? <Link href={`/signup${next !== "/studio/dashboard" ? `?next=${encodeURIComponent(next)}` : ""}`}>{passwordSignup || facebook ? "สมัครสมาชิก" : "สมัครด้วย Google"}</Link>
      </p>
      {google && (
        <p className="auth-note">เมื่อเข้าสู่ระบบด้วย Google: ถ้าเคยใช้รหัสผ่านกับอีเมลเดียวกัน บัญชีเดิมจะเปลี่ยนมาเข้าด้วย Google และรหัสผ่านเดิมจะใช้ไม่ได้อีก</p>
      )}
    </div>
  )
}
