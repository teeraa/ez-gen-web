"use client";

import { Suspense, createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import s from "./shell.module.css";

/** One step of the navbar breadcrumb; a step with `href` is a link. */
export interface Crumb { label: string; href?: string }

interface ShellState {
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
  /** The trail a page named with <PageCrumbs>, and the path it belongs to. */
  crumbs: { path: string; trail: Crumb[] } | null;
  setCrumbs: (crumbs: { path: string; trail: Crumb[] } | null) => void;
}

const ShellContext = createContext<ShellState>({ mobileOpen: false, setMobileOpen: () => {}, crumbs: null, setCrumbs: () => {} });

export function useShell() {
  return useContext(ShellContext);
}

/**
 * Layout frame shared by every signed-in page. The sidebar is a rail with each name under its
 * icon, and a drawer on phones. Pages without a sidebar (signed out) get no offset.
 */
export function ShellFrame({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [crumbs, setCrumbs] = useState<ShellState["crumbs"]>(null);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setMobileOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  return (
    <ShellContext.Provider value={{ mobileOpen, setMobileOpen, crumbs, setCrumbs }}>
      <Suspense fallback={null}><CloseMobileOnNavigation /></Suspense>
      <div className={s.frame} data-mobile-open={mobileOpen}>
        {children}
      </div>
    </ShellContext.Provider>
  );
}

/** The scrolling page column to the right of the rail. */
export function ShellColumn({ children }: { children: ReactNode }) {
  return <div className={s.column}>{children}</div>;
}

function CloseMobileOnNavigation() {
  const path = usePathname();
  const { setMobileOpen } = useShell();
  useEffect(() => setMobileOpen(false), [path, setMobileOpen]);
  return null;
}
