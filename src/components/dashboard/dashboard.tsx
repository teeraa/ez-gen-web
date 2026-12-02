"use client";
// แดชบอร์ด — สรุปงานทุกเมนู งานที่ทำค้างไว้ การใช้คะแนนแยกตามเมนู และผลงานล่าสุด
import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, AudioLines, Film, ImagePlus, LayoutDashboard, LoaderCircle, Pause, Play, Plus, RefreshCw, RotateCcw, Sparkles, Store, X, type LucideIcon } from "lucide-react";
import { formatVoiceDuration } from "@/lib/voice-api";
import { overviewApi, type Overview, type OverviewFailedItem, type OverviewItem, type OverviewMenu, type OverviewMenuKey, type OverviewPoints, type OverviewPointsRange } from "@/lib/overview-api";
import w from "@/components/workbench/workbench.module.css";
import { WorkbenchHead } from "@/components/workbench/workbench-ui";
import d from "./dashboard.module.css";

interface MenuInfo {
  label: string; href: string; icon: LucideIcon; unit: string; create: string;
}

const MENUS: Record<OverviewMenuKey, MenuInfo> = {
  image: { label: "สร้างภาพ", href: "/studio/images", icon: ImagePlus, unit: "ภาพ", create: "สร้างภาพ" },
  video: { label: "สร้างวิดีโอ", href: "/studio", icon: Sparkles, unit: "วิดีโอ", create: "สร้างวิดีโอ" },
  film: { label: "ภาพยนตร์", href: "/studio/film", icon: Film, unit: "งาน", create: "เปิดภาพยนตร์" },
  voice: { label: "เสียง", href: "/studio/voice", icon: AudioLines, unit: "เสียง", create: "สร้างเสียง" },
  marketplace: { label: "Marketplace", href: "/studio/marketplace", icon: Store, unit: "สินค้า", create: "เปิด Marketplace" },
};
const ORDER: OverviewMenuKey[] = ["image", "video", "film", "voice", "marketplace"];
// Generation menus; Marketplace lists products, which are not generated, so it stays out of the totals.
const MADE: OverviewMenuKey[] = ["image", "video", "film", "voice"];
// Latest-work filter chips, and the stacking order of the point-usage chart (bottom → top).
const FILTERS: OverviewMenuKey[] = ["image", "video", "film"];
// Chart series = the four generation menus the point-usage endpoint reports (bottom → top).
type ChartMenu = "film" | "video" | "image" | "voice";
const SERIES: ChartMenu[] = ["film", "video", "image", "voice"];
const RANGES: { key: OverviewPointsRange; label: string; caption: string }[] = [
  { key: "day", label: "วัน", caption: "14 วันล่าสุด" },
  { key: "month", label: "เดือน", caption: "12 เดือนล่าสุด" },
  { key: "year", label: "ปี", caption: "5 ปีล่าสุด" },
];
const nf = new Intl.NumberFormat("th-TH");
const df = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const pct = (n: number, of: number) => (of > 0 ? Math.round((n / of) * 100) : 0);

export function Dashboard() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [playing, setPlaying] = useState<string | null>(null);
  const [filter, setFilter] = useState<OverviewMenuKey | "all">("all");
  const [showFailed, setShowFailed] = useState(false);

  const [range, setRange] = useState<OverviewPointsRange>("day");
  const [points, setPoints] = useState<OverviewPoints | null>(null);
  const [pointsError, setPointsError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    overviewApi.dashboard(controller.signal).then(setData, (e: unknown) => {
      if (e instanceof DOMException && e.name === "AbortError") return;
      setError(e instanceof Error ? e.message : "โหลดแดชบอร์ดไม่สำเร็จ");
    });
    return () => controller.abort();
  }, [reload]);

  useEffect(() => {
    const controller = new AbortController();
    setPoints(null);
    setPointsError("");
    overviewApi.points(range, controller.signal).then(setPoints, (e: unknown) => {
      if (e instanceof DOMException && e.name === "AbortError") return;
      setPointsError(e instanceof Error ? e.message : "โหลดการใช้คะแนนไม่สำเร็จ");
    });
    return () => controller.abort();
  }, [range, reload]);

  const menus = ORDER.map((key) => data?.menus.find((m) => m.key === key)).filter((m): m is OverviewMenu => !!m);
  const byKey = (k: OverviewMenuKey) => menus.find((m) => m.key === k);
  const made = menus.filter((m) => MADE.includes(m.key));
  const sum = (pick: (m: OverviewMenu) => number) => made.reduce((n, m) => n + pick(m), 0);
  const total = sum((m) => m.total);
  const done = sum((m) => m.succeeded);
  const failed = sum((m) => m.failed);
  const finished = done + failed;
  // The newest pictures and clips of every menu, for the continue card and the showcase strip.
  const recent = menus.flatMap((m) => m.samples.filter((it) => it.url && it.mediaType !== "audio").map((it) => ({ ...it, menu: m.key })))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8);
  const cont = recent.find((r) => r.menu === "film") ?? recent[0];
  const shown = filter === "all" ? recent : recent.filter((r) => r.menu === filter);

  return (
    <div className={`${w.page} ${d.root}`}>
      <WorkbenchHead preview={false} icon={<LayoutDashboard aria-hidden />} title="แดชบอร์ด"
        description="ภาพรวมงานทุกเมนู งานที่ค้างไว้ การใช้คะแนน และผลงานล่าสุด"
        actions={<button type="button" className={w.secondary} onClick={() => setReload((n) => n + 1)} disabled={!data && !error}><RefreshCw aria-hidden />รีเฟรช</button>} />

      {error && (
        <p className={d.alert} role="alert">{error} <button type="button" className={w.secondary} onClick={() => setReload((n) => n + 1)}>ลองใหม่</button></p>
      )}

      <section className={d.top} aria-label="สรุปและงานที่ค้างไว้">
        {!data ? <span className={`${d.hero} ${d.skel}`} /> : cont ? (
          <Link href={cont.href} className={d.hero} data-menu={cont.menu} title={cont.subtitle ? `${cont.title} · ${cont.subtitle}` : cont.title}>
            <Media item={cont} />
            <span className={d.heroTag}>{MENUS[cont.menu].label}</span>
            <div className={d.heroBody}>
              <small>ทำต่อจากเดิม</small>
              <b>{cont.title}</b>
              {cont.subtitle && <span>{cont.subtitle}</span>}
              <span className={d.heroGo}>ทำต่อ <ArrowUpRight aria-hidden /></span>
            </div>
          </Link>
        ) : (
          <div className={d.hero} data-empty>
            <div className={d.heroWelcome}>
              <Sparkles aria-hidden />
              <b>เริ่มสร้างผลงานชิ้นแรกของคุณ</b>
              <p>เลือกเมนูด้านล่างเพื่อเริ่มสร้างภาพ วิดีโอ หรือภาพยนตร์</p>
              <Link href="/studio/film" className={w.primary}><Plus aria-hidden />สร้างใหม่</Link>
            </div>
          </div>
        )}

        <aside className={d.side}>
          <div className={d.summary} aria-busy={!data}>
            <Donut value={finished ? done / finished : 0} ready={!!data} />
            <div className={d.summaryText}>
              <small>งานทั้งหมด</small>
              <b>{data ? nf.format(total) : "–"}</b>
              <ul>
                <li data-tone="done"><span>สำเร็จ</span><b>{data ? nf.format(done) : "–"}</b></li>
                <li data-tone="failed"><span>ไม่สำเร็จ</span><b>{data ? nf.format(failed) : "–"}</b></li>
              </ul>
            </div>
          </div>
          {data && failed > 0 ? (
            <button type="button" className={d.retry} onClick={() => setShowFailed(true)}>
              <div>
                <b>{nf.format(failed)} งานไม่สำเร็จ</b>
                <small>เปิดดูรายการและลองสร้างซ้ำได้</small>
              </div>
              <span className={d.retryGo}><RotateCcw aria-hidden />ดูรายการ</span>
            </button>
          ) : data ? (
            <div className={d.allGood}>
              <b>ไม่มีงานค้าง</b>
              <small>ทุกงานที่จบแล้วสำเร็จเรียบร้อย</small>
            </div>
          ) : (
            <span className={`${d.retry} ${d.skel}`} />
          )}
        </aside>
      </section>

      <section className={d.section} aria-label="เริ่มสร้าง">
        <h2 className={d.sectionTitle}>เริ่มสร้าง</h2>
        <div className={d.quick}>
          {ORDER.map((key) => <QuickTile key={key} menu={byKey(key)} info={MENUS[key]} menuKey={key} loading={!data} />)}
        </div>
      </section>

      <PointsChart data={points} error={pointsError} range={range} onRange={setRange}
        onRetry={() => setReload((n) => n + 1)} />

      {(!data || recent.length > 0) && (
        <section className={d.section} aria-label="ผลงานล่าสุด">
          <div className={d.sectionHead}>
            <h2 className={d.sectionTitle}>ผลงานล่าสุด</h2>
            {data && (
              <div className={d.chips} role="tablist" aria-label="กรองตามเมนู">
                <button type="button" role="tab" aria-selected={filter === "all"} data-on={filter === "all" || undefined} onClick={() => setFilter("all")}>ทั้งหมด</button>
                {FILTERS.map((k) => <button key={k} type="button" role="tab" aria-selected={filter === k} data-on={filter === k || undefined} onClick={() => setFilter(k)}>{k === "image" ? "ภาพ" : k === "video" ? "วิดีโอ" : "ภาพยนตร์"}</button>)}
              </div>
            )}
          </div>
          <div className={d.strip}>
            {!data ? Array.from({ length: 4 }, (_, i) => <span key={i} className={`${d.shot} ${d.skel}`} />)
              : shown.length === 0 ? <p className={d.stripEmpty}>ยังไม่มีผลงานในหมวดนี้</p>
                : shown.map((it) => (
                  <Link key={`${it.kind}:${it.id}`} href={it.href} className={d.shot} data-menu={it.menu} title={it.subtitle ? `${it.title} · ${it.subtitle}` : it.title}>
                    <Media item={it} />
                    <span className={d.shotTag}>{MENUS[it.menu].label}</span>
                    <span className={d.shotText}><b>{it.title}</b>{it.subtitle && <small>{it.subtitle}</small>}</span>
                  </Link>
                ))}
          </div>
        </section>
      )}

      <section className={d.panels} aria-label="เสียงและ Marketplace">
        <VoicePanel menu={byKey("voice")} loading={!data} playing={playing} onPlay={setPlaying} />
        <MarketplacePanel menu={byKey("marketplace")} loading={!data} />
      </section>

      {showFailed && <FailedModal count={failed} onClose={() => setShowFailed(false)} />}
    </div>
  );
}

function FailedModal({ count, onClose }: { count: number; onClose: () => void }) {
  const [items, setItems] = useState<OverviewFailedItem[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    overviewApi.failed(controller.signal).then((d) => setItems(d.items), (e: unknown) => {
      if (e instanceof DOMException && e.name === "AbortError") return;
      setError(e instanceof Error ? e.message : "โหลดรายการไม่สำเร็จ");
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  return (
    <div className={d.backdrop} onClick={onClose}>
      <div className={d.modal} role="dialog" aria-modal="true" aria-label="งานที่ไม่สำเร็จ" onClick={(e) => e.stopPropagation()}>
        <header className={d.modalHead}>
          <div>
            <h2>งานที่ไม่สำเร็จ</h2>
            <p>{nf.format(count)} งาน · กดเพื่อเปิดและลองสร้างซ้ำ</p>
          </div>
          <button type="button" className={d.modalClose} onClick={onClose} aria-label="ปิด"><X aria-hidden /></button>
        </header>
        <div className={d.modalBody}>
          {error ? <p className={d.chartMsg}>{error}</p>
            : !items ? <div className={d.modalLoading}><LoaderCircle aria-hidden /> กำลังโหลด…</div>
              : items.length === 0 ? <p className={d.stripEmpty}>ไม่พบรายการงานที่ไม่สำเร็จ</p>
                : (
                  <ul className={d.failedList}>
                    {items.map((it) => (
                      <li key={`${it.menu}:${it.id}`} data-menu={it.menu}>
                        <Link href={it.href} className={d.failedItem} onClick={onClose}>
                          <span className={d.failedTag}>{MENUS[it.menu].label}</span>
                          <span className={d.failedText}>
                            <b>{it.title}</b>
                            {it.reason && <small>{it.reason}</small>}
                            <time>{df.format(new Date(it.createdAt))}</time>
                          </span>
                          <ArrowUpRight className={d.failedGo} aria-hidden />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
        </div>
        <footer className={d.modalFoot}>
          <Link href="/studio/jobs" className={w.secondary} onClick={onClose}>ดูประวัติทั้งหมด <ArrowUpRight aria-hidden /></Link>
        </footer>
      </div>
    </div>
  );
}

function Donut({ value, ready }: { value: number; ready: boolean }) {
  const p = Math.round(value * 100);
  return (
    <div className={d.donut} style={{ "--p": ready ? p : 0 } as React.CSSProperties} role="img" aria-label={ready ? `สำเร็จ ${p}%` : "กำลังโหลด"}>
      <span>{ready ? `${p}%` : "–"}</span>
    </div>
  );
}

function QuickTile({ menu, info, menuKey, loading }: { menu: OverviewMenu | undefined; info: MenuInfo; menuKey: OverviewMenuKey; loading: boolean }) {
  const Icon = info.icon;
  const count = menu?.total ?? 0;
  const sub = loading ? "" : menuKey === "marketplace"
    ? `${nf.format(count)} ${info.unit}${menu?.extra ? ` · ${nf.format(menu.extra)} ร้าน` : ""}`
    : `${nf.format(count)} ${info.unit}`;
  return (
    <Link href={info.href} className={d.tileLink} data-menu={menuKey}>
      <span className={d.tileIcon}><Icon aria-hidden /></span>
      <b>{info.label}</b>
      {loading ? <span className={d.skel} style={{ width: 54, height: 12 }} /> : <small>{sub}</small>}
    </Link>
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

// niceAxis rounds the tallest bar up to an even four-tick scale, so the gridlines land on round numbers.
function niceAxis(max: number): { top: number; ticks: number[] } {
  if (max <= 0) return { top: 4, ticks: [0, 1, 2, 3, 4] };
  const rough = max / 4;
  const pow = Math.pow(10, Math.floor(Math.log10(rough)));
  const n = rough / pow;
  const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : n <= 7.5 ? 7.5 : 10) * pow;
  const top = step * 4;
  return { top, ticks: [0, step, step * 2, step * 3, top] };
}

function PointsChart({ data, error, range, onRange, onRetry }: { data: OverviewPoints | null; error: string; range: OverviewPointsRange; onRange: (r: OverviewPointsRange) => void; onRetry: () => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const caption = RANGES.find((r) => r.key === range)?.caption ?? "";
  const totals = (data?.buckets ?? []).map((b) => b.image + b.video + b.film + b.voice);
  const axis = niceAxis(totals.length ? Math.max(...totals) : 0);
  const topMenu = data?.byMenu[0];
  const hasData = !!data && data.total > 0;
  const plotLabel = hasData && data ? `คะแนนที่ใช้ ${caption} รวม ${nf.format(data.total)} คะแนน` : "ยังไม่มีการใช้คะแนน";

  return (
    <section className={`${d.card} ${d.chartCard}`} aria-label="การใช้คะแนน">
      <div className={d.chartHead}>
        <div>
          <h2 className={d.sectionTitle}>การใช้คะแนน</h2>
          <p className={d.chartSub}>แยกตามเมนู · {caption}</p>
        </div>
        <div className={d.toggle} role="tablist" aria-label="ช่วงเวลา">
          {RANGES.map((r) => (
            <button key={r.key} type="button" role="tab" aria-selected={range === r.key} data-on={range === r.key || undefined} onClick={() => onRange(r.key)}>{r.label}</button>
          ))}
        </div>
      </div>

      <ul className={d.legend}>
        {SERIES.map((k) => <li key={k} data-menu={k}>{MENUS[k].label}</li>)}
      </ul>

      {error ? (
        <p className={d.chartMsg}>{error} <button type="button" className={w.secondary} onClick={onRetry}>ลองใหม่</button></p>
      ) : (
        <div className={d.chartBody}>
          <div className={d.chartPlot}>
            <div className={d.yAxis}>
              {[...axis.ticks].reverse().map((t) => <span key={t}>{nf.format(Math.round(t))}</span>)}
            </div>
            <div className={d.plot} role="img" aria-label={plotLabel} onMouseLeave={() => setHover(null)}>
              {!data ? <span className={`${d.skel} ${d.plotSkel}`} />
                : data.buckets.map((b, i) => {
                  const t = totals[i];
                  return (
                    <div key={b.start} className={d.col} data-on={hover === i || undefined}
                      tabIndex={t > 0 ? 0 : -1} aria-label={t > 0 ? `${b.label} ใช้ ${nf.format(t)} คะแนน` : undefined}
                      onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}>
                      {t > 0 && (
                        <div className={d.stack} style={{ height: `${(t / axis.top) * 100}%` }}>
                          {SERIES.map((k) => b[k] > 0 && <span key={k} data-menu={k} style={{ height: `${(b[k] / t) * 100}%` }} />)}
                        </div>
                      )}
                    </div>
                  );
                })}
              {data && hover !== null && totals[hover] > 0 && (
                <div className={d.tip} style={{ left: `${Math.min(88, Math.max(12, ((hover + 0.5) / data.buckets.length) * 100))}%` }}>
                  <b>{data.buckets[hover].label}</b>
                  <ul>
                    {SERIES.map((k) => data.buckets[hover][k] > 0 && (
                      <li key={k} data-menu={k}><span>{MENUS[k].label}</span><b>{nf.format(data.buckets[hover][k])} pt</b></li>
                    ))}
                  </ul>
                  <div className={d.tipTotal}><span>รวม</span><b>{nf.format(totals[hover])} pt</b></div>
                </div>
              )}
              {data && !hasData && <p className={d.plotEmpty}>ยังไม่มีการใช้คะแนนในช่วงนี้</p>}
            </div>
            <div className={d.xAxis}>
              {(data?.buckets ?? []).map((b) => <span key={b.start}>{b.label}</span>)}
            </div>
          </div>

          <div className={d.breakdown}>
            <small>ใช้ไปทั้งหมด</small>
            <b>{data ? `${nf.format(data.total)} pt` : "–"}</b>
            {data && topMenu && topMenu.points > 0 && <p>เมนูที่ใช้บ่อยสุด: <strong>{MENUS[topMenu.key].label}</strong></p>}
            <ul>
              {(data?.byMenu ?? SERIES.map((key) => ({ key, points: 0 }))).map((m, i) => (
                <li key={m.key} data-menu={m.key}>
                  <div className={d.breakRow}>
                    <span>{MENUS[m.key].label}{i === 0 && m.points > 0 && <i className={d.topTag}>ใช้บ่อยสุด</i>}</span>
                    <b>{data ? `${nf.format(m.points)} pt · ${pct(m.points, data.total)}%` : "–"}</b>
                  </div>
                  <i className={d.breakBar}><i style={{ width: `${data && topMenu && topMenu.points > 0 ? (m.points / topMenu.points) * 100 : 0}%` }} /></i>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}

function VoicePanel({ menu, loading, playing, onPlay }: { menu: OverviewMenu | undefined; loading: boolean; playing: string | null; onPlay: (id: string | null) => void }) {
  const samples = menu?.samples.slice(0, 3) ?? [];
  return (
    <article className={d.card} data-menu="voice">
      <header className={d.panelHead}>
        <div>
          <h3>เสียงล่าสุด</h3>
          <p>{loading ? "–" : `${nf.format(menu?.total ?? 0)} เสียง`}</p>
        </div>
        <Link href={MENUS.voice.href} className={d.go}>เปิดเมนู <ArrowUpRight aria-hidden /></Link>
      </header>
      {loading ? (
        <div className={d.voices}><span className={`${d.voiceRow} ${d.skel}`} /><span className={`${d.voiceRow} ${d.skel}`} /></div>
      ) : samples.length === 0 ? (
        <div className={d.empty}><AudioLines aria-hidden /><p>ยังไม่มีเสียง</p><Link href={MENUS.voice.href} className={w.secondary}>{MENUS.voice.create} <ArrowUpRight aria-hidden /></Link></div>
      ) : (
        <ul className={d.voices}>
          {samples.map((it) => {
            const on = playing === it.id;
            return (
              <li key={it.id} className={d.voiceRow}>
                <button type="button" className={d.play} aria-label={on ? `หยุด ${it.title}` : `เล่น ${it.title}`} disabled={!it.url} onClick={() => onPlay(on ? null : it.id)}>
                  {on ? <Pause aria-hidden /> : <Play aria-hidden />}
                </button>
                {on && it.url && <audio src={it.url} autoPlay onEnded={() => onPlay(null)} />}
                <Link href={it.href} className={d.voiceText}><b>{it.title}</b><small>{it.subtitle}{it.seconds ? ` · ${formatVoiceDuration(it.seconds)}` : ""}</small></Link>
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}

function MarketplacePanel({ menu, loading }: { menu: OverviewMenu | undefined; loading: boolean }) {
  const samples = menu?.samples.filter((it) => it.url).slice(0, 4) ?? [];
  return (
    <article className={d.card} data-menu="marketplace">
      <header className={d.panelHead}>
        <div>
          <h3>Marketplace</h3>
          <p>{loading ? "–" : `${nf.format(menu?.total ?? 0)} สินค้า · ${nf.format(menu?.extra ?? 0)} ร้าน · วางขาย ${nf.format(menu?.succeeded ?? 0)}`}</p>
        </div>
        <Link href={MENUS.marketplace.href} className={d.go}>เปิดเมนู <ArrowUpRight aria-hidden /></Link>
      </header>
      {loading ? (
        <div className={d.productRow}><span className={`${d.tile} ${d.skel}`} /><span className={`${d.tile} ${d.skel}`} /><span className={`${d.tile} ${d.skel}`} /></div>
      ) : samples.length === 0 ? (
        <div className={d.empty}><Store aria-hidden /><p>ยังไม่มีภาพสินค้า</p><Link href={MENUS.marketplace.href} className={w.secondary}>{MENUS.marketplace.create} <ArrowUpRight aria-hidden /></Link></div>
      ) : (
        <div className={d.productRow}>
          {samples.map((it) => (
            <Link key={`${it.kind}:${it.id}`} href={it.href} className={d.tile} title={it.subtitle ? `${it.title} · ${it.subtitle}` : it.title}>
              <Media item={it} />
              <span className={d.shotText}><b>{it.title}</b></span>
            </Link>
          ))}
        </div>
      )}
    </article>
  );
}
