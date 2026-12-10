import { Suspense, type ReactNode } from "react"
import { ChromeSkeleton } from "@/components/shell/chrome-skeleton"
import { ShellColumn, ShellFrame } from "@/components/shell/shell-frame"
import { StudioChrome } from "@/components/shell/studio-chrome"
import styles from "./studio-shell.module.css"

export const metadata = {
  title: "สตูดิโอ — Story Flow",
}

// This layout is shared by every studio page, so it reads no request data on the server: the
// sidebar, navbar, user and points load in the browser (StudioChrome). Access is unchanged:
// proxy.ts sends visitors without a session cookie to sign-in, the backend checks the token on
// every API call, StudioChrome sends a session the backend rejects to /api/auth/expired, and
// server pages that read the session guard themselves.
export default function StudioLayout({ children }: { children: ReactNode }) {
  return (
    <ShellFrame>
      <ShellColumn>
        {/* The chrome reads usePathname — keep it behind Suspense under Cache Components */}
        <Suspense fallback={<ChromeSkeleton />}>
          <StudioChrome />
        </Suspense>
        <main className={`content ${styles.content}`}>{children}</main>
      </ShellColumn>
    </ShellFrame>
  )
}
