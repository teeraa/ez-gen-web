import { Suspense } from "react"
import { getAuthOptions } from "@/lib/auth/google"
import { SignInForm } from "@/components/auth/signin-form"

export const metadata = { title: "เข้าสู่ระบบ — StoryFlow Studio" }

// Asks the API what is offered, so it streams behind Suspense under Cache Components.
async function Form() {
  const options = await getAuthOptions()
  return <SignInForm google={!!options?.google} facebook={!!options?.facebook} passwordSignup={options?.passwordSignup ?? true} turnstileSiteKey={options?.turnstileSiteKey ?? ""} />
}

export default function SignInPage() {
  return (
    <Suspense>
      <Form />
    </Suspense>
  )
}
