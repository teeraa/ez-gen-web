"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useShell, type Crumb } from "./shell-frame";

/**
 * Names the current page in the navbar's breadcrumb, so a page never draws a second one. The first
 * step is the menu; steps with `href` are links, the last is the page itself.
 */
export function PageCrumbs({ trail }: { trail: Crumb[] }) {
  const path = usePathname();
  const { setCrumbs } = useShell();
  const key = JSON.stringify(trail);
  useEffect(() => {
    setCrumbs({ path, trail: JSON.parse(key) as Crumb[] });
    return () => setCrumbs(null);
  }, [path, key, setCrumbs]);
  return null;
}
