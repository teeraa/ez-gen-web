import { Suspense } from "react"
import { getAuthOptions } from "@/lib/auth/google"
import { SignUpForm } from "@/components/auth/signup-form"

export const metadata = { title: "สมัครสมาชิก — StoryFlow Studio" }

// Asks the API what is offered, so it streams behind Suspense under Cache Components.
async function Form() {
  const options = await getAuthOptions()
  return <SignUpForm google={!!options?.google} facebook={!!options?.facebook} passwordSignup={options?.passwordSignup ?? true} turnstileSiteKey={options?.turnstileSiteKey ?? ""} />
}

export default function SignUpPage() {
  return (
    <Suspense>
      <Form />
    </Suspense>
  )
}
