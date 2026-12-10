"use client";

import { useEffect } from "react";

/**
 * Sends a signed-in page whose session the backend no longer accepts to /api/auth/expired, which
 * clears the cookie and opens sign-in. The studio layout renders this instead of calling
 * redirect(): a redirect thrown from the shared layout stops the page segment from rendering, which
 * Next.js reports as "Could not validate `instant`". It renders nothing and only navigates.
 */
export function SessionExpired() {
  useEffect(() => {
    window.location.replace("/api/auth/expired");
  }, []);
  return null;
}
