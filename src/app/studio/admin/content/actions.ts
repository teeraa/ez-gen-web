"use server";

import { revalidateTag } from "next/cache";
import { getCurrentUser } from "@/lib/auth/session";
import { SHOWCASE_TAG } from "@/lib/showcase";

/**
 * Marks the landing page's cached showcase stale after an admin change, so the next visit
 * rebuilds it from the API (whose own cache the change has already dropped).
 */
export async function refreshLandingShowcase(): Promise<void> {
  const user = await getCurrentUser();
  if (user?.role !== "admin") return;
  revalidateTag(SHOWCASE_TAG, "max");
}
