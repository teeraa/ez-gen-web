import type { ReactNode } from "react";
import Link from "next/link";
import { LEGAL } from "./legal-info";
import s from "./legal-page.module.css";

type Kind = "terms" | "privacy";

/** Shared frame for the public Terms and Privacy pages: Thai first, English below. */
export function LegalPage({ kind, title, titleEn, th, en }: { kind: Kind; title: string; titleEn: string; th: ReactNode; en: ReactNode }) {
  return (
    <div className={s.page}>
      <header className={s.bar}>
        <div className={s.barIn}>
          <Link className={s.brand} href="/">
            {LEGAL.service}
          </Link>
          <nav className={s.switch} aria-label="เอกสารทางกฎหมาย">
            <Link href="/terms" aria-current={kind === "terms" ? "page" : undefined}>
              ข้อกำหนด
            </Link>
            <Link href="/privacy" aria-current={kind === "privacy" ? "page" : undefined}>
              ความเป็นส่วนตัว
            </Link>
          </nav>
        </div>
      </header>
      <main className={s.doc}>
        <h1>{title}</h1>
        <p className={s.meta}>ปรับปรุงล่าสุด {LEGAL.updatedTh}</p>
        <p className={s.lang}>
          <a href="#en">English version</a>
        </p>
        {th}
        <section className={s.en} id="en" lang="en">
          <h1>{titleEn}</h1>
          <p className={s.meta}>Last updated {LEGAL.updatedEn}</p>
          {en}
        </section>
      </main>
    </div>
  );
}
