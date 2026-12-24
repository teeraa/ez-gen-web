import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";

function Start({ href, className }: { href: string; className: string }) {
  return (
    <Link className={className} href={href}>
      เริ่มสร้างเลย <ArrowRight size={16} />
    </Link>
  );
}

async function StartForUser({ className }: { className: string }) {
  return <Start href={(await getCurrentUser()) ? "/studio" : "/signup"} className={className} />;
}

/** "Start creating": the studio for a signed-in visitor, sign-up for everyone else. */
export function StartLink({ className }: { className: string }) {
  return (
    <Suspense fallback={<Start href="/signup" className={className} />}>
      <StartForUser className={className} />
    </Suspense>
  );
}
