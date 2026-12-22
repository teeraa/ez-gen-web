import type { ReactNode } from "react"
import type { SessionUser } from "@/lib/auth/session"
import { getPointsBalance } from "@/lib/points"
import { AppSidebar } from "./app-sidebar"
import { AppTopbar } from "./app-topbar"

/** Sidebar + navbar for a signed-in user. Render inside <ShellFrame><ShellColumn>. */
export async function AppChrome({ user, extra }: { user: SessionUser; extra?: ReactNode }) {
  const balance = await getPointsBalance(user)
  return (
    <>
      <AppSidebar admin={user.role === "admin"} />
      <AppTopbar user={user} balance={balance} extra={extra} />
    </>
  )
}

export { ChromeSkeleton } from "./chrome-skeleton"
