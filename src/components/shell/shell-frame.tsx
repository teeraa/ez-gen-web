"use client";

import { Suspense, createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import s from "./shell.module.css";

/** One step of the navbar breadcrumb; a step with `href` is a link. */
export interface Crumb { label: string; href?: string }

interface ShellState {
  open: boolean;
  toggleOpen: () => void;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
  /** A page that needs the width shows the icon rail, whatever the remembered choice. */
  setCompact: (compact: boolean) => void;
  /** The trail a page named with <PageCrumbs>, and the path it belongs to. */
  crumbs: { path: string; trail: Crumb[] } | null;
  setCrumbs: (crumbs: { path: string; trail: Crumb[] } | null) => void;
}

const ShellContext = createContext<ShellState>({ open: false, toggleOpen: () => {}, mobileOpen: false, setMobileOpen: () => {}, setCompact: () => {}, crumbs: null, setCrumbs: () => {} });
const STORAGE_KEY = "storyflow-sidebar-open";

export function useShell() {
  return useContext(ShellContext);
}

/**
 * Layout frame shared by every signed-in page. The sidebar starts as an icon rail; the
 * expanded choice is remembered per browser. Pages without a sidebar (signed out) get no offset.
 */
export function ShellFrame({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const shown = open && !compact;
  const [crumbs, setCrumbs] = useState<ShellState["crumbs"]>(null);

  useEffect(() => {
    try {
      setOpen(localStorage.getItem(STORAGE_KEY) === "1");
    } catch {}
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setMobileOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  const toggleOpen = useCallback(
    () => {
      try {
        localStorage.setItem(STORAGE_KEY, shown ? "0" : "1");
      } catch {}
      setOpen(!shown);
      setCompact(false);
    },
    [shown],
  );

  return (
    <ShellContext.Provider value={{ open: shown, toggleOpen, mobileOpen, setMobileOpen, setCompact, crumbs, setCrumbs }}>
      <Suspense fallback={null}><CloseMobileOnNavigation /></Suspense>
      <div className={s.frame} data-open={shown} data-mobile-open={mobileOpen}>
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

/** Folds the sidebar to its icon rail while this page is open on a laptop-width screen; the user can still open it. */
export function useCompactRail() {
  const { setCompact } = useShell();
  useEffect(() => {
    if (!window.matchMedia("(max-width: 1600px)").matches) return;
    setCompact(true);
    return () => setCompact(false);
  }, [setCompact]);
}
