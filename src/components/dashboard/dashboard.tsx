"use client";
// แดชบอร์ด — what every creation menu has made, how much finished or failed, and a few recent
// results of each that jump straight to the menu they came from.
import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, AudioLines, CheckCircle2, Clock3, Film, ImagePlus, Layers, LayoutDashboard, Pause, Play, RefreshCw, Sparkles, Store, XCircle, type LucideIcon } from "lucide-react";
import { formatVoiceDuration } from "@/lib/voice-api";
import { overviewApi, type Overview, type OverviewItem, type OverviewMenu, type OverviewMenuKey } from "@/lib/overview-api";
import w from "@/components/workbench/workbench.module.css";
import { WorkbenchHead } from "@/components/workbench/workbench-ui";
import d from "./dashboard.module.css";

interface MenuInfo {
  label: string; href: string; icon: LucideIcon; unit: string; create: string;
  /** Labels of succeeded / active / failed for this menu. */
  states: [string, string, string];
}

const MENUS: Record<OverviewMenuKey, MenuInfo> = {
  image: { label: "สร้างภาพ", href: "/studio/images", icon: ImagePlus, unit: "ภาพ", create: "สร้างภาพ", states: ["สำเร็จ", "กำลังสร้าง", "ไม่สำเร็จ"] },
  video: { label: "สร้างวิดีโอ", href: "/studio", icon: Sparkles, unit: "วิดีโอ", create: "สร้างวิดีโอ", states: ["สำเร็จ", "กำลังสร้าง", "ไม่สำเร็จ"] },
  film: { label: "ภาพยนตร์", href: "/studio/film", icon: Film, unit: "งาน", create: "เปิดภาพยนตร์", states: ["สำเร็จ", "กำลังสร้าง", "ไม่สำเร็จ"] },
  voice: { label: "เสียง", href: "/studio/voice", icon: AudioLines, unit: "เสียง", create: "สร้างเสียง", states: ["สำเร็จ", "กำลังสร้าง", "ไม่สำเร็จ"] },
  marketplace: { label: "Marketplace", href: "/studio/marketplace", icon: Store, unit: "สินค้า", create: "เปิด Marketplace", states: ["วางขาย", "ฉบับร่าง", "เลิกขาย"] },
};
const ORDER: OverviewMenuKey[] = ["image", "video", "film", "voice", "marketplace"];
// Generation menus; Marketplace lists products, which are not generated, so it stays out of the totals.
const MADE: OverviewMenuKey[] = ["image", "video", "film", "voice"];
const nf = new Intl.NumberFormat("th-TH");

export function Dashboard() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [playing, setPlaying] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    overviewApi.dashboard(controller.signal).then(setData, (e: unknown) => {
      if (e instanceof DOMException && e.name === "AbortError") return;
      setError(e instanceof Error ? e.message : "โหลดแดชบอร์ดไม่สำเร็จ");
    });
    return () => controller.abort();
  }, [reload]);

  const menus = ORDER.map((key) => data?.menus.find((m) => m.key === key)).filter((m): m is OverviewMenu => !!m);
  const made = menus.filter((m) => MADE.includes(m.key));
  const sum = (pick: (m: OverviewMenu) => number) => made.reduce((n, m) => n + pick(m), 0);
  const total = sum((m) => m.total);
  const done = sum((m) => m.succeeded);
  const failed = sum((m) => m.failed);
  const active = sum((m) => m.active);
  const finished = done + failed;
  // The newest pictures and clips of every menu, for the showcase strip at the top.
  const recent = menus.flatMap((m) => m.samples.filter((it) => it.url && it.mediaType !== "audio").map((it) => ({ ...it, menu: m.key })))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8);

  return (
    <div className={w.page}>
      <WorkbenchHead preview={false} icon={<LayoutDashboard aria-hidden />} title="แดชบอร์ด"
        description="ภาพรวมงานที่สร้างในทุกเมนู สำเร็จและไม่สำเร็จเท่าไหร่ พร้อมผลงานล่าสุด"
        actions={<button type="button" className={w.secondary} onClick={() => setReload((n) => n + 1)} disabled={!data && !error}><RefreshCw aria-hidden />รีเฟรช</button>} />

      {error && (
        <p className={d.alert} role="alert">{error} <button type="button" className={w.secondary} onClick={() => setReload((n) => n + 1)}>ลองใหม่</button></p>
      )}

      <section className={d.stats} aria-label="สรุปงานที่สร้าง" aria-busy={!data}>
        <Stat icon={Layers} label="งานที่สร้างทั้งหมด" value={data ? total : null} />
        <Stat icon={CheckCircle2} tone="done" label="สำเร็จ" value={data ? done : null} share={finished ? done / finished : undefined} note={finished ? `${Math.round((done / finished) * 100)}% ของงานที่จบแล้ว` : undefined} />
        <Stat icon={Clock3} tone="active" label="กำลังสร้าง" value={data ? active : null} />
        <Stat icon={XCircle} tone="failed" label="ไม่สำเร็จ" value={data ? failed : null} share={finished ? failed / finished : undefined} />
      </section>

      {(!data || recent.length > 0) && (
        <section className={d.section} aria-label="ผลงานล่าสุด">
          <h2 className={d.sectionTitle}>ผลงานล่าสุด</h2>
          <div className={d.strip}>
            {data ? recent.map((it) => (
              <Link key={`${it.kind}:${it.id}`} href={it.href} className={d.shot} data-menu={it.menu} title={it.subtitle ? `${it.title} · ${it.subtitle}` : it.title}>
                <Media item={it} />
                <span className={d.shotTag}>{MENUS[it.menu].label}</span>
                <span className={d.shotText}><b>{it.title}</b>{it.subtitle && <small>{it.subtitle}</small>}</span>
              </Link>
            )) : Array.from({ length: 4 }, (_, i) => <span key={i} className={`${d.shot} ${d.skel}`} />)}
          </div>
        </section>
      )}

      <section className={d.section} aria-label="แต่ละเมนู">
        <h2 className={d.sectionTitle}>แต่ละเมนู</h2>
        <div className={d.grid}>
          {(data ? menus : ORDER.map((key) => ({ key, total: 0, succeeded: 0, failed: 0, active: 0, extra: 0, samples: [] }))).map((m) => (
            <MenuCard key={m.key} menu={m} loading={!data} playing={playing} onPlay={setPlaying} />
          ))}
        </div>
      </section>
    </div>
  );
}

function Stat({ icon: Icon, label, value, tone, note, share }: { icon: LucideIcon; label: string; value: number | null; tone?: "done" | "active" | "failed"; note?: string; share?: number }) {
  return (
    <div className={d.stat} data-tone={tone}>
      <div className={d.statTop}>
        <span>{label}</span>
        <Icon aria-hidden />
      </div>
      {value === null ? <span className={d.skel} style={{ width: 64, height: 32 }} /> : <b>{nf.format(value)}</b>}
      {share !== undefined && <i className={d.statBar}><i style={{ width: `${Math.round(share * 100)}%` }} /></i>}
      {note && <small>{note}</small>}
    </div>
  );
}

/** A sample's picture: the image, or a video's first frame that plays muted under the pointer. */
function Media({ item }: { item: OverviewItem }) {
  if (item.url && item.mediaType === "image") return <Image unoptimized width={800} height={800} src={item.url} alt="" />;
  if (item.url && item.mediaType === "video") {
    return (
      <>
        <video src={`${item.url}#t=0.1`} muted loop playsInline preload="metadata" aria-hidden
          onMouseEnter={(e) => { void e.currentTarget.play().catch(() => undefined); }}
          onMouseLeave={(e) => { e.currentTarget.pause(); }} />
        <span className={d.badge} aria-hidden><Play /></span>
      </>
    );
  }
  return <span className={d.noMedia}>{item.title.slice(0, 60)}</span>;
}

function MenuCard({ menu, loading, playing, onPlay }: { menu: OverviewMenu; loading: boolean; playing: string | null; onPlay: (id: string | null) => void }) {
  const info = MENUS[menu.key];
  const Icon = info.icon;
  const parts = [
    { tone: "done", label: info.states[0], n: menu.succeeded },
    { tone: "active", label: info.states[1], n: menu.active },
    { tone: "failed", label: info.states[2], n: menu.failed },
  ] as const;
  const [first, ...rest] = menu.samples;
  return (
    <article className={d.card} data-menu={menu.key}>
      <header className={d.cardHead}>
        <span className={d.cardIcon}><Icon aria-hidden /></span>
        <div>
          <h3>{info.label}</h3>
          <p><b>{loading ? "–" : nf.format(menu.total)}</b> {info.unit}{menu.key === "marketplace" && !loading ? ` · ${nf.format(menu.extra)} ร้าน` : ""}</p>
        </div>
        <Link href={info.href} className={d.go} aria-label={`ไปที่${info.label}`}>เปิดเมนู <ArrowUpRight aria-hidden /></Link>
      </header>

      <div className={d.bar} role="img" aria-label={parts.map((p) => `${p.label} ${p.n}`).join(" · ")}>
        {menu.total > 0 && parts.map((p) => p.n > 0 && <i key={p.tone} data-tone={p.tone} style={{ flexGrow: p.n }} />)}
      </div>
      <ul className={d.legend}>
        {parts.map((p) => <li key={p.tone} data-tone={p.tone}><span>{p.label}</span><b>{loading ? "–" : nf.format(p.n)}</b></li>)}
      </ul>

      {loading ? (
        <div className={d.mosaic} aria-hidden><span className={`${d.tile} ${d.skel}`} /><span className={`${d.tile} ${d.skel}`} /><span className={`${d.tile} ${d.skel}`} /></div>
      ) : !first ? (
        <div className={d.empty}>
          <Icon aria-hidden />
          <p>ยังไม่มีผลงานในเมนูนี้</p>
          <Link href={info.href} className={w.secondary}>{info.create} <ArrowUpRight aria-hidden /></Link>
        </div>
      ) : menu.key === "voice" ? (
        <ul className={d.voices}>
          {menu.samples.map((it) => {
            const on = playing === it.id;
            return (
              <li key={it.id}>
                <button type="button" className={d.play} aria-label={on ? `หยุด ${it.title}` : `เล่น ${it.title}`} disabled={!it.url} onClick={() => onPlay(on ? null : it.id)}>
                  {on ? <Pause aria-hidden /> : <Play aria-hidden />}
                </button>
                {on && it.url && <audio src={it.url} autoPlay onEnded={() => onPlay(null)} />}
                <Link href={it.href} className={d.voiceText}><b>{it.title}</b><small>{it.subtitle}{it.seconds ? ` · ${formatVoiceDuration(it.seconds)}` : ""}</small></Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className={d.mosaic} data-count={Math.min(menu.samples.length, 4)}>
          {[first, ...rest].slice(0, 4).map((it, k) => (
            <Link key={`${it.kind}:${it.id}`} href={it.href} className={d.tile} data-big={k === 0 || undefined} title={it.subtitle ? `${it.title} · ${it.subtitle}` : it.title}>
              <Media item={it} />
              {k === 0 && <span className={d.shotText}><b>{it.title}</b>{it.subtitle && <small>{it.subtitle}</small>}</span>}
            </Link>
          ))}
        </div>
      )}
    </article>
  );
}
