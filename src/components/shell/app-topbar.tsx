"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, LogOut, Menu, Plus, Settings } from "lucide-react";
import { signOutAction } from "@/app/(auth)/actions";
import type { SessionUser } from "@/lib/auth/session";
import type { PointsBalance } from "@/lib/points";
import { POINTS_CHANGED_EVENT, fetchPointsBalance } from "@/lib/points-client";
import { clearStudioSessionStorage } from "@/lib/studio-session-storage";
import { initials } from "./app-sidebar";
import { DASHBOARD_HREF, currentPage, currentSection } from "./nav-items";
import { useShell, type Crumb } from "./shell-frame";
import { ThemeToggle } from "./theme-toggle";
import s from "./shell.module.css";

const formatPoints = (value: number) => value.toLocaleString("th-TH", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// Points change while the user stays on one page (generation charges, refunds), so the
// server-rendered value is refreshed on focus, on explicit change events and every 30s.
function useLiveBalance(initial: PointsBalance): PointsBalance {
  const [balance, setBalance] = useState(initial);
  useEffect(() => {
    let controller: AbortController | null = null;
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      controller?.abort();
      controller = new AbortController();
      void fetchPointsBalance(controller.signal).then((points) => {
        if (points !== null) setBalance((b) => ({ ...b, points, unavailable: false }));
      });
    };
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    window.addEventListener(POINTS_CHANGED_EVENT, refresh);
    return () => {
      controller?.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener(POINTS_CHANGED_EVENT, refresh);
    };
  }, []);
  return balance;
}

/** Open state of a popover that closes on an outside click or Escape. */
function usePopover() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return { open, setOpen, box };
}

function PointsMenu({ balance: initial }: { balance: PointsBalance }) {
  const balance = useLiveBalance(initial);
  const { open, setOpen, box } = usePopover();
  const shown = balance.unavailable ? "—" : formatPoints(balance.points);

  return (
    <div className={s.points} ref={box}>
      <button type="button" className={s.pointsBtn} onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="dialog" aria-label={balance.unavailable ? "ยังโหลดพอยต์คงเหลือไม่ได้" : `พอยต์คงเหลือ ${shown} pt`}>
        <span className={s.coin} aria-hidden>
          P
        </span>
        <span className={s.pointsValue}>{shown}</span>
        <span>pt</span>
        <span className={s.pointsPlus} aria-hidden>
          <Plus strokeWidth={2.4} />
        </span>
      </button>
      {open && (
        <div className={s.popover} role="dialog" aria-label="พอยต์ของคุณ">
          <h4>
            พอยต์คงเหลือ
            {balance.unavailable && <span className={s.mockTag}>โหลดไม่สำเร็จ</span>}
          </h4>
          <div className={s.popoverBalance}>
            {shown} <small>pt</small>
          </div>
          <p>แพ็กเกจ {balance.plan} · ระบบแสดงราคาก่อนกดสร้างทุกครั้ง</p>
          <button type="button" className={s.topupBtn} disabled>
            เติมพอยต์ (เร็ว ๆ นี้)
          </button>
        </div>
      )}
    </div>
  );
}

function ProfileMenu({ user }: { user: SessionUser }) {
  const { open, setOpen, box } = usePopover();
  return (
    <div className={s.points} ref={box}>
      <button type="button" className={`${s.avatar} ${s.topAvatar} ${s.avatarBtn}`} onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="menu" aria-label={`บัญชี ${user.name}`} title={user.email}>
        {initials(user.name)}
      </button>
      {open && (
        <div className={`${s.popover} ${s.profileMenu}`} role="menu" aria-label="บัญชีของคุณ">
          <div className={s.profileHead}>
            <span className={s.avatar} aria-hidden>{initials(user.name)}</span>
            <span className={s.accountCopy}>
              <strong>{user.name}</strong>
              <span>{user.email}</span>
            </span>
          </div>
          <p className={s.profilePlan}>แพ็กเกจ {user.plan}</p>
          <Link href="/studio/settings" className={s.menuRow} role="menuitem" onClick={() => setOpen(false)}>
            <Settings aria-hidden /> ตั้งค่าบัญชี
          </Link>
          <form action={signOutAction} onSubmit={clearStudioSessionStorage}>
            <button type="submit" className={`${s.menuRow} ${s.menuDanger}`} role="menuitem">
              <LogOut aria-hidden /> ออกจากระบบ
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

/** Shows that a click was taken while the next page is still loading. */
function CrumbText({ children }: { children: ReactNode }) {
  const { pending } = useLinkStatus();
  return <span data-pending={pending || undefined}>{children}</span>;
}

function Breadcrumb({ path }: { path: string }) {
  const { crumbs } = useShell();
  const section = currentSection(path);
  const page = currentPage(path);
  const named = crumbs?.path === path ? crumbs.trail : null;
  const trail: Crumb[] = [
    { label: "Story Flow", href: DASHBOARD_HREF },
    ...(named ?? (page ? [section, { label: page }] : [{ label: section.label }])),
  ];
  return (
    <nav className={s.crumb} aria-label="ตำแหน่งปัจจุบัน">
      {trail.map((step, i) => (
        <Fragment key={`${i}-${step.label}`}>
          {i > 0 && <ChevronRight className={i === 1 ? s.crumbHome : undefined} aria-hidden />}
          {step.href
            ? <Link href={step.href} className={i === 0 ? s.crumbHome : undefined} title={step.label}><CrumbText>{step.label}</CrumbText></Link>
            : <strong aria-current="page" title={step.label}>{step.label}</strong>}
        </Fragment>
      ))}
    </nav>
  );
}

export function AppTopbar({ user, balance, extra }: { user: SessionUser; balance: PointsBalance; extra?: ReactNode }) {
  const path = usePathname();
  const { mobileOpen, setMobileOpen } = useShell();

  return (
    <header className={s.topbar}>
      <button type="button" className={`${s.iconBtn} ${s.menuBtn}`} onClick={() => setMobileOpen(!mobileOpen)} aria-label="เปิดเมนู" aria-expanded={mobileOpen} aria-controls="app-sidebar">
        <Menu aria-hidden />
      </button>
      <Breadcrumb path={path} />
      <div className={s.actions}>
        {extra}
        <ThemeToggle />
        <PointsMenu balance={balance} />
        <ProfileMenu user={user} />
      </div>
    </header>
  );
}
