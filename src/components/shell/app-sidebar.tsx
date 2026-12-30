"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sparkles } from "lucide-react";
import { ADMIN_GROUP, DASHBOARD_HREF, NAV_GROUPS, SETTINGS_ITEM, isActive, type NavItem } from "./nav-items";
import { useShell } from "./shell-frame";
import s from "./shell.module.css";

export function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase())
      .join("") || "?"
  );
}

function NavLink({ item, path }: { item: NavItem; path: string }) {
  const active = isActive(path, item);
  const Icon = item.icon;
  if (item.disabled) {
    return (
      <span className={`${s.item} ${s.itemDisabled}`} aria-disabled="true" aria-label={`${item.label} (เร็วๆ นี้)`}>
        <Icon strokeWidth={1.7} aria-hidden />
        <span className={s.label}>{item.label}<span className={s.soon}>เร็วๆ นี้</span></span>
      </span>
    );
  }
  return (
    <Link href={item.href} className={`${s.item} ${active ? s.itemOn : ""}`} aria-current={active ? "page" : undefined} aria-label={item.label}>
      <Icon strokeWidth={1.7} aria-hidden />
      <span className={s.label}>{item.label}</span>
    </Link>
  );
}

export function AppSidebar({ admin = false }: { admin?: boolean }) {
  const path = usePathname();
  const { setMobileOpen } = useShell();

  return (
    <>
      <aside id="app-sidebar" className={s.sidebar} aria-label="เมนูหลัก">
        <Link href={DASHBOARD_HREF} className={s.brand} aria-label="Story Flow แดชบอร์ด">
          <span className={s.brandMark}>
            <Sparkles size={17} strokeWidth={1.8} aria-hidden />
          </span>
          <span className={s.brandText}>
            Story <span>Flow</span>
          </span>
        </Link>

        <nav>
          {(admin ? [...NAV_GROUPS, ADMIN_GROUP] : NAV_GROUPS).map((group) => (
            <div key={group.label} className={s.group}>
              <div className={s.groupLabel}>{group.label}</div>
              {group.items.map((item) => (
                <NavLink key={item.href} item={item} path={path} />
              ))}
            </div>
          ))}
        </nav>

        <div className={s.spacer} />

        <div className={s.bottom}>
          <NavLink item={SETTINGS_ITEM} path={path} />
        </div>
      </aside>
      <div className={s.backdrop} onClick={() => setMobileOpen(false)} aria-hidden />
    </>
  );
}
