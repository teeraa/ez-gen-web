"use client";

import { useEffect, useState } from "react";
import type { SessionUser } from "@/lib/auth/session";
import type { PointsBalance } from "@/lib/points";
import { fetchPointsBalance } from "@/lib/points-client";
import { ChromeSkeleton } from "./chrome-skeleton";
import { AppSidebar } from "./app-sidebar";
import { AppTopbar } from "./app-topbar";
import { SessionExpired } from "./session-expired";

type ChromeState = { kind: "loading" } | { kind: "expired" } | { kind: "ready"; user: SessionUser; balance: PointsBalance };

// A backend that is restarting or briefly down is retried instead of signing the user out.
const RETRY_MS = 5000;

/**
 * Sidebar and navbar of the studio, loaded in the browser. The studio layout reads no request data
 * on the server any more: a session fetch there left a dynamic hole in the layout every page shares,
 * and Next.js could not validate instant navigation for any studio page. The session is checked
 * through the same proxy every API call uses; only a 401 (the backend no longer accepts the token)
 * sends the browser to /api/auth/expired, which clears the cookie and opens sign-in.
 */
export function StudioChrome() {
  const [state, setState] = useState<ChromeState>({ kind: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    let retry: number | undefined;
    const load = async () => {
      try {
        const response = await fetch("/api/proxy/auth/me", { cache: "no-store", signal: controller.signal });
        if (response.status === 401) {
          setState({ kind: "expired" });
          return;
        }
        if (!response.ok) throw new Error(`auth/me ${response.status}`);
        const { payload: data } = (await response.json()) as { payload?: Record<string, unknown> };
        if (!data) throw new Error("auth/me without payload");
        const user = { ...data, name: data.displayName ?? data.name ?? data.email } as SessionUser;
        const points = await fetchPointsBalance(controller.signal);
        const plan = user.plan || "Free";
        setState({ kind: "ready", user, balance: points === null ? { points: 0, plan, unavailable: true } : { points, plan, unavailable: false } });
      } catch {
        if (!controller.signal.aborted) retry = window.setTimeout(load, RETRY_MS);
      }
    };
    void load();
    return () => {
      controller.abort();
      window.clearTimeout(retry);
    };
  }, []);

  if (state.kind === "ready") {
    return (
      <>
        <AppSidebar admin={state.user.role === "admin"} />
        <AppTopbar user={state.user} balance={state.balance} />
      </>
    );
  }
  return (
    <>
      <ChromeSkeleton />
      {state.kind === "expired" && <SessionExpired />}
    </>
  );
}
