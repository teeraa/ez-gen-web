"use client";
// แดชบอร์ด — what needs doing, how far each film is, and how long the points last. The first paint is
// one small response of numbers (overview/summary); pictures load afterwards and hold nothing up.
import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowUpRight, AudioLines, Film, ImagePlus, LoaderCircle, Plus, RefreshCw, Sparkles, Store, X, type LucideIcon } from "lucide-react";
import { overviewApi, type OverviewFailedItem, type OverviewFilm, type OverviewItem, type OverviewMenu, type OverviewMenuKey, type OverviewPoints, type OverviewPointsRange, type OverviewShotState, type OverviewSummary } from "@/lib/overview-api";
import { fetchPointsBalance } from "@/lib/points-client";
import { Thumb } from "@/components/ui/thumb";
import w from "@/components/workbench/workbench.module.css";
import { live } from "@/lib/live";
import d from "./dashboard.module.css";

const MENUS: Record<OverviewMenuKey, { label: string; href: string; icon: LucideIcon; unit: string }> = {
  film: { label: "ภาพยนตร์", href: "/studio/film", icon: Film, unit: "งาน" },
  video: { label: "สร้างวิดีโอ", href: "/studio", icon: Sparkles, unit: "วิดีโอ" },
  image: { label: "สร้างภาพ", href: "/studio/images", icon: ImagePlus, unit: "ภาพ" },
  voice: { label: "เสียง", href: "/studio/voice", icon: AudioLines, unit: "เสียง" },
  marketplace: { label: "Marketplace", href: "/studio/marketplace", icon: Store, unit: "สินค้า" },
};
const ORDER: OverviewMenuKey[] = ["film", "video", "image", "voice", "marketplace"];
const SERIES = ["film", "video", "image", "voice"] as const;
const RANGES: { key: OverviewPointsRange; label: string; caption: string; now: string; buckets: number }[] = [
  { key: "day", label: "วัน", caption: "14 วันล่าสุด", now: "วันนี้", buckets: 14 },
  { key: "month", label: "เดือน", caption: "12 เดือนล่าสุด", now: "เดือนนี้", buckets: 12 },
  { key: "year", label: "ปี", caption: "5 ปีล่าสุด", now: "ปีนี้", buckets: 5 },
];
const REFRESH_MS = 10000;
const LIVE_GAP_MS = 3000;
const RECENT_MAX = 6;
const nf = new Intl.NumberFormat("th-TH");
const df = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const dayf = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short" });
const of = (f: OverviewFilm, s: OverviewShotState) => f.shots.filter((x) => x === s).length;

type FilmFilter = "open" | "fix" | "join" | "done";
type Step = { text: string; tone: "fix" | "work" | "go" | "done" };

/** The one thing to do next in an episode. */
function nextStep(f: OverviewFilm): Step {
  const failed = of(f, "failed"), working = of(f, "working"), todo = of(f, "todo");
  if (working > 0) return { text: `กำลังสร้าง ${working} ช็อต`, tone: "work" };
  if (f.planning) return { text: "กำลังวางเรื่อง", tone: "work" };
  if (failed > 0) return { text: `แก้ ${failed} ช็อต`, tone: "fix" };
  if (f.shots.length === 0) return { text: f.outline ? "อนุมัติโครงเรื่อง" : "เริ่มวางเรื่อง", tone: "go" };
  if (todo > 0) return { text: `สร้างอีก ${todo} ช็อต`, tone: "go" };
  return f.exported ? { text: "เสร็จแล้ว", tone: "done" } : { text: "รวมเป็นหนัง", tone: "go" };
}

export function Dashboard() {
  const [data, setData] = useState<OverviewSummary | null>(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [filter, setFilter] = useState<FilmFilter>("open");
  const [showFailed, setShowFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    overviewApi.summary(controller.signal)
      .then(async (next) => ({ ...next, balance: next.balance ?? await fetchPointsBalance(controller.signal) }))
      .then((next) => { if (!controller.signal.aborted) { setData(next); setError(""); } }, (e: unknown) => {
        if (controller.signal.aborted) return;
        setError(e instanceof Error ? e.message : "โหลดแดชบอร์ดไม่สำเร็จ");
      });
    return () => controller.abort();
  }, [reload]);

  const refresh = () => setReload((n) => n + 1);
  const menus = data?.menus ?? [];
  const films = data?.films ?? [];
  const made = menus.filter((m) => m.key !== "marketplace");
  const working = made.reduce((n, m) => n + m.active, 0);
  const failed = made.reduce((n, m) => n + m.failed, 0);

  // Keep the numbers moving while something is being made.
  useEffect(() => {
    if (working === 0) return;
    const timer = window.setInterval(() => { if (document.visibilityState === "visible" && !live.isLive()) setReload((n) => n + 1); }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [working]);
  // Several things change at once while a film is made: one reload for all of them.
  useEffect(() => {
    let timer: number | undefined;
    const unlisten = live.listen(null, () => { timer ??= window.setTimeout(() => { timer = undefined; setReload((n) => n + 1); }, LIVE_GAP_MS); });
    return () => { unlisten(); window.clearTimeout(timer); };
  }, []);

  const groups: Record<FilmFilter, OverviewFilm[]> = {
    open: films.filter((f) => nextStep(f).tone !== "done"),
    fix: films.filter((f) => of(f, "failed") > 0),
    // Every shot is ready, only the film itself is missing.
    join: films.filter((f) => !f.exported && f.shots.length > 0 && of(f, "ready") === f.shots.length),
    done: films.filter((f) => nextStep(f).tone === "done"),
  };
  // Work in progress first, then as they were last touched.
  const listed = [...groups[filter]].sort((a, b) => Number(nextStep(b).tone === "work") - Number(nextStep(a).tone === "work"));

  return (
    <div className={`${w.page} ${d.root}`}>
      <h1 className={d.srOnly}>แดชบอร์ด</h1>
      {error && <p className={d.error} role="alert">{error} <button type="button" className={w.secondary} onClick={refresh}>ลองใหม่</button></p>}

      <PointsPanel daily={data?.points ?? null} balance={data?.balance ?? null} reload={reload} onRefresh={refresh} />

      <section className={d.films} aria-label="ภาพยนตร์" aria-busy={!data && !error}>
        <div className={d.bar}>
          <h2>ภาพยนตร์</h2>
          <Link href={MENUS.film.href} className={d.new}><Plus aria-hidden />เรื่องใหม่</Link>
        </div>
        <div className={d.tabs} role="group" aria-label="กรองตอน">
          {([["open", "ทำต่อ"], ["fix", "แก้"], ["join", "รวม"], ["done", "เสร็จ"]] as const).map(([key, label]) => (
            <button key={key} type="button" data-alert={(key === "fix" && groups.fix.length > 0) || undefined} aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}<b>{data?.films ? nf.format(groups[key].length) : ""}</b></button>
          ))}
        </div>
        <div className={d.rows}>
          {!data && !error && Array.from({ length: 7 }, (_, i) => <span key={i} className={d.row}><span className={d.wait} /></span>)}
          {listed.map((f) => <FilmRow key={f.id} film={f} />)}
          {data && listed.length === 0 && (
            <div className={d.none}>
              {data.films === null ? <p>ความคืบหน้ารายตอนจะแสดงเมื่ออัปเดต API เป็นรุ่นล่าสุด</p>
                : filter === "fix" ? <p>ไม่มีช็อตที่ต้องแก้</p>
                  : filter === "join" ? <p>ยังไม่มีตอนที่ช็อตครบและรอรวม</p>
                  : filter === "done" ? <p>ยังไม่มีตอนที่รวมเป็นหนังแล้ว</p>
                    : <><p>ไม่มีตอนที่ทำค้างไว้</p><Link href={MENUS.film.href} className={w.primary}>เริ่มเรื่องใหม่</Link></>}
            </div>
          )}
        </div>
      </section>

      <section className={d.menus} aria-label="ทุกเมนู">
        {ORDER.map((k) => <MenuCell key={k} menuKey={k} menu={menus.find((m) => m.key === k)} />)}
      </section>

      <Recent ready={!!data} made={made.reduce((n, m) => n + m.succeeded, 0)} failed={failed} onFailed={() => setShowFailed(true)} />

      {showFailed && <FailedModal count={failed} onClose={() => setShowFailed(false)} />}
    </div>
  );
}

const SHOT_LABEL: Record<OverviewShotState, string> = { ready: "เสร็จ", working: "กำลังสร้าง", failed: "ไม่สำเร็จ", todo: "ยังไม่สร้าง" };

/** An episode as a strip of its shots, so what is missing and where shows at a glance. */
function FilmRow({ film: f }: { film: OverviewFilm }) {
  const step = nextStep(f);
  const summary = (["ready", "working", "failed", "todo"] as const).filter((s) => of(f, s) > 0).map((s) => `${SHOT_LABEL[s]} ${of(f, s)}`).join(" ");
  return (
    <Link href={f.href} className={d.row}>
      <span className={d.name}><b>{f.name}</b><small>{f.episodeTitle || (f.episodeNumber ? `ตอนที่ ${f.episodeNumber}` : "")} แก้ไข {dayf.format(new Date(f.updatedAt))}</small></span>
      <span className={d.shots} role="img" aria-label={f.shots.length ? `${f.shots.length} ช็อต ${summary}` : "ยังไม่มีช็อต"} title={summary}>
        {f.shots.length === 0 ? <i data-s="none" /> : f.shots.map((s, i) => <i key={i} data-s={s} />)}
      </span>
      <span className={d.count}>{f.shots.length > 0 && <><b>{of(f, "ready")}</b>/{f.shots.length}</>}</span>
      <span className={d.step} data-tone={step.tone}>{step.text}</span>
    </Link>
  );
}

/** The balance, how long it lasts at the pace of the last 14 days, and where the points went. */
function PointsPanel({ daily, balance, reload, onRefresh }: { daily: OverviewPoints | null; balance: number | null; reload: number; onRefresh: () => void }) {
  const [range, setRange] = useState<OverviewPointsRange>("day");
  const [longer, setLonger] = useState<OverviewPoints | null>(null);
  const [error, setError] = useState("");
  const [hover, setHover] = useState<number | null>(null);

  // The days come with the first paint; months and years are asked for when chosen.
  useEffect(() => {
    if (range === "day") return;
    const controller = new AbortController();
    overviewApi.points(range, controller.signal).then((next) => { setLonger(next); setError(""); }, (e: unknown) => {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "โหลดการใช้คะแนนไม่สำเร็จ");
    });
    return () => controller.abort();
  }, [range, reload]);

  const info = RANGES.find((r) => r.key === range) ?? RANGES[0];
  const points = range === "day" ? daily : longer?.range === range ? longer : null;
  const sum = (b: OverviewPoints["buckets"][number]) => SERIES.reduce((n, k) => n + b[k], 0);
  const totals = (points?.buckets ?? []).map(sum);
  const top = Math.max(1, ...totals);
  const pace = daily && daily.buckets.length ? daily.total / daily.buckets.length : 0;
  const days = balance !== null && pace > 0 ? Math.floor(balance / pace) : null;
  const on = hover !== null && points?.buckets[hover] ? hover : null;
  // The breakdown follows the pointer: one period, or the whole range.
  const shown = points ? (on === null ? points.total : totals[on]) : 0;
  const spent = SERIES.map((k) => ({ key: k, points: points ? (on === null ? points.byMenu.find((m) => m.key === k)?.points ?? 0 : points.buckets[on][k]) : 0 }));
  const pick = (r: OverviewPointsRange) => { setHover(null); setError(""); setRange(r); };

  return (
    <section className={d.points} aria-label="คะแนน" aria-busy={!points && !error}>
      <div className={d.purse}>
        <h2>คะแนนคงเหลือ</h2>
        <p className={d.balance}>{balance === null ? "–" : nf.format(balance)}</p>
        <p className={d.pace}>
          {!daily ? "\u00a0" : pace === 0 ? "ยังไม่มีการใช้ใน 14 วันนี้"
            : <>{days !== null && <b>{days < 1 ? "อาจหมดภายในวันนี้" : `ใช้ได้อีกราว ${nf.format(days)} วัน`}</b>}ใช้เฉลี่ยวันละ {nf.format(Math.round(pace))}</>}
        </p>
        <ul>
          {spent.map((m) => (
            <li key={m.key} style={{ "--v": `${shown > 0 ? (m.points / shown) * 100 : 0}%` } as CSSProperties}>
              <span>{MENUS[m.key].label}</span><b>{points ? nf.format(m.points) : "–"}</b>
            </li>
          ))}
        </ul>
      </div>
      <div className={d.usage}>
        <div className={d.usageHead}>
          <p><b>{points ? nf.format(shown) : "–"}</b> {on !== null && points ? `ใช้ใน ${points.buckets[on].label}` : `ใช้ไปใน ${info.caption}`}</p>
          <div className={d.ranges} role="group" aria-label="ช่วงเวลา">
            {RANGES.map((r) => <button key={r.key} type="button" aria-pressed={range === r.key} onClick={() => pick(r.key)}>{r.label}</button>)}
          </div>
          <button type="button" className={d.icon} onClick={onRefresh} aria-label="รีเฟรช" title="รีเฟรช"><RefreshCw aria-hidden /></button>
        </div>
        {error ? <p className={d.usageError} role="alert">{error} <button type="button" onClick={() => pick("day")}>กลับไปดูรายวัน</button></p> : (
          <div className={d.chart} onMouseLeave={() => setHover(null)}>
            {Array.from({ length: points?.buckets.length ?? info.buckets }, (_, i) => {
              const t = totals[i] ?? 0;
              const label = points?.buckets[i].label ?? "";
              return (
                <div key={i} className={d.col} data-on={on === i || undefined} tabIndex={t > 0 ? 0 : -1} role={points ? "img" : undefined} aria-label={points ? `${label} ใช้ ${nf.format(t)} คะแนน` : undefined}
                  onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}>
                  <span>{t > 0 && <b>{nf.format(t)}</b>}<i style={{ height: `${(t / top) * 100}%` }} /></span>
                  <small>{points && i === points.buckets.length - 1 ? info.now : label}</small>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

function MenuCell({ menuKey, menu }: { menuKey: OverviewMenuKey; menu: OverviewMenu | undefined }) {
  const m = MENUS[menuKey];
  const Icon = m.icon;
  const detail = !menu ? " " : menuKey === "marketplace" ? `${nf.format(menu.extra)} ร้าน วางขาย ${nf.format(menu.succeeded)}`
    : menu.active > 0 ? `กำลังสร้าง ${nf.format(menu.active)}` : menu.lastAt ? `ล่าสุด ${dayf.format(new Date(menu.lastAt))}` : menu.total > 0 ? " " : "ยังไม่เคยใช้";
  return (
    <Link href={m.href} className={d.cell}>
      <span><Icon aria-hidden />{m.label}</span>
      <b>{menu ? nf.format(menu.total) : "–"}<small> {m.unit}</small></b>
      <small>{detail}</small>
      <Plus className={d.add} aria-hidden />
    </Link>
  );
}

/** A still that turns into the video under the pointer; without a still, the video's first frame. */
function Clip({ item }: { item: OverviewItem }) {
  const [play, setPlay] = useState(false);
  const still = item.posterUrl;
  return (
    <Link href={item.href} className={d.clip} title={item.subtitle ? `${item.title} ${item.subtitle}` : item.title}
      onMouseEnter={() => setPlay(true)} onMouseLeave={() => setPlay(false)}>
      {still && <Thumb src={still} alt="" width={384} />}
      {(play || !still) && item.url && <video key={play ? "play" : "still"} src={play ? item.url : `${item.url}#t=0.1`} autoPlay={play} muted loop playsInline preload="metadata" tabIndex={-1} aria-hidden />}
      <span>{item.title}</span>
    </Link>
  );
}

/** Loaded on its own after the numbers; its space is reserved, so nothing moves when it arrives. */
function Recent({ ready, made, failed, onFailed }: { ready: boolean; /** Finished work: a new one may be a video. */ made: number; failed: number; onFailed: () => void }) {
  const [items, setItems] = useState<OverviewItem[] | null>(null);
  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    overviewApi.videos(RECENT_MAX, controller.signal).then(setItems, () => { if (!controller.signal.aborted) setItems([]); });
    return () => controller.abort();
  }, [ready, made]);

  return (
    <section className={d.recent} aria-label="วิดีโอล่าสุด" aria-busy={!items}>
      <div className={d.bar}>
        <h2>วิดีโอล่าสุด</h2>
        {failed > 0 && <button type="button" className={d.quiet} onClick={onFailed}>งานที่ไม่สำเร็จ {nf.format(failed)}</button>}
        <Link href="/studio/library" className={d.quiet}>ดูคลังผลงาน</Link>
      </div>
      <div className={d.strip}>
        {!items ? Array.from({ length: RECENT_MAX }, (_, i) => <span key={i} className={d.wait} />)
          : items.length === 0 ? <p>วิดีโอที่สร้างเสร็จจะมาอยู่ตรงนี้</p>
            : items.map((it) => <Clip key={`${it.kind}:${it.id}`} item={it} />)}
      </div>
    </section>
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
          {error ? <p className={d.modalMsg}>{error}</p>
            : !items ? <div className={d.modalLoading}><LoaderCircle aria-hidden /> กำลังโหลด…</div>
              : items.length === 0 ? <p className={d.modalMsg}>ไม่พบรายการงานที่ไม่สำเร็จ</p>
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
