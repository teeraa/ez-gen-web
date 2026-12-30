"use client";
// The navbar's work list: what is being made right now and what has just ended, from every menu.
// It is not a history: the API drops finished work after some minutes, and "clear" hides it at once.
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, ListChecks } from "lucide-react";
import { OverviewApiError, overviewApi, type OverviewJob, type OverviewJobs } from "@/lib/overview-api";
import { JOBS_CHANGED_EVENT } from "@/lib/jobs-events";
import { notifyPointsChanged } from "@/lib/points-client";
import { live } from "@/lib/live";
import { usePopover } from "./use-popover";
import s from "./shell.module.css";
import j from "./jobs-menu.module.css";

const BUSY_MS = 5000;
const IDLE_MS = 30000;
// While the server reports changes: only to keep the times and the list's own expiry right.
const LIVE_MS = 60000;
// Editing a film also counts as a change; look at most this often.
const GAP_MS = 3000;
const LOST_MS = 5000;
// Finished jobs this browser has already seen or cleared.
const SEEN_KEY = "ezgen:jobs-seen";
const CLEARED_KEY = "ezgen:jobs-cleared";

const running = (job: OverviewJob) => job.finishedAt === null;
const readIds = (key: string): string[] => {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
  } catch { return []; }
};
const writeIds = (key: string, ids: string[]) => {
  try { localStorage.setItem(key, JSON.stringify(ids)); } catch { /* storage unavailable: kept for this page only */ }
};

function span(ms: number): string {
  const minutes = Math.floor(ms / 60000);
  if (minutes < 1) return "ไม่ถึง 1 นาที";
  return minutes < 60 ? `${minutes} นาที` : `${Math.floor(minutes / 60)} ชม. ${minutes % 60} นาที`;
}

function JobRow({ job, now, onOpen }: { job: OverviewJob; now: number; onOpen: () => void }) {
  const since = Math.max(0, now - Date.parse(job.finishedAt ?? job.startedAt));
  const state = running(job) && job.slow ? "slow" : job.status;
  // Work under way is told by its tube; only what has ended carries a mark.
  const Icon = state === "succeeded" ? CheckCircle2 : state === "failed" ? AlertCircle : null;
  const busy = state === "running" || state === "slow";
  // Short, at the end of the first line: how far, and how long.
  const meta = state === "queued" ? "รอคิว" : `${busy && job.progress > 0 ? `${job.progress}% · ` : ""}${span(since)}${busy ? "" : "ก่อน"}`;
  const note = state === "failed" ? job.reason || "ไม่สำเร็จ" : state === "slow" ? "นานกว่าปกติ ระบบยังลองอยู่" : "";
  return (
    <li>
      <Link href={job.href} className={j.row} data-state={state} onClick={onOpen}>
        {Icon && <Icon aria-hidden />}
        <span className={j.copy}>
          <span className={j.line}><strong title={job.detail}>{job.detail}</strong><em>{meta}</em></span>
          <span className={j.title} title={job.title}>{job.title}</span>
          {note && <small title={note}>{note}</small>}
          {running(job) && (
            <span className={j.bar} role="progressbar" aria-label={job.detail} aria-valuemin={0} aria-valuemax={100} aria-valuenow={job.progress > 0 ? job.progress : undefined} data-unknown={(busy && job.progress === 0) || undefined}>
              <i style={job.progress > 0 ? { width: `${job.progress}%` } : undefined} />
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}

export function JobsMenu() {
  const { open, setOpen, box } = usePopover();
  const [data, setData] = useState<OverviewJobs | null>(null);
  const [failed, setFailed] = useState(false);
  // An API that does not have the list yet: the button stays away.
  const [missing, setMissing] = useState(false);
  const [seen, setSeen] = useState<string[]>([]);
  const [cleared, setCleared] = useState<string[]>([]);
  const active = useRef(new Set<string>());

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const next = await overviewApi.jobs(signal);
      if (signal?.aborted) return "ended";
      // Ids of jobs that left the list are forgotten, so storage never grows.
      const here = new Set(next.items.map((job) => job.id));
      setSeen(readIds(SEEN_KEY).filter((id) => here.has(id)));
      setCleared(readIds(CLEARED_KEY).filter((id) => here.has(id)));
      // Something ended since the last look: a failed job has given its points back.
      const now = new Set(next.items.filter(running).map((job) => job.id));
      if ([...active.current].some((id) => !now.has(id))) notifyPointsChanged();
      active.current = now;
      setData(next);
      setFailed(false);
      return next.active > 0 ? "busy" : next.items.length > 0 ? "ended" : "empty";
    } catch (cause) {
      if (signal?.aborted) return "ended";
      if (cause instanceof OverviewApiError && (cause.status === 404 || cause.status === 405)) { setMissing(true); return null; }
      setFailed(true);
      return "ended";
    }
  }, []);

  useEffect(() => {
    let timer: number | undefined;
    let controller: AbortController | null = null;
    let stopped = false;
    let looked = 0;
    const look = async () => {
      window.clearTimeout(timer);
      if (stopped || document.visibilityState !== "visible") return;
      looked = Date.now();
      controller?.abort();
      const mine = controller = new AbortController();
      const state = await load(mine.signal);
      if (stopped || mine !== controller || state === null) return;
      // Nothing in the list to keep right: the server says when there is.
      if (state === "empty" && live.isLive()) return;
      timer = window.setTimeout(look, live.isLive() ? LIVE_MS : state === "busy" ? BUSY_MS : IDLE_MS);
    };
    const soon = () => { void look(); };
    const changed = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(look, Math.max(0, looked + GAP_MS - Date.now()));
    };
    const unlisten = live.listen(["film", "video", "editor"], changed);
    // Events stopped: back to asking. The stream is renewed every two minutes, which takes a moment
    // and is not a stop.
    let lost: number | undefined;
    const unwatch = live.watch(() => {
      window.clearTimeout(lost);
      if (!live.isLive()) lost = window.setTimeout(changed, LOST_MS);
    });
    void look();
    window.addEventListener("focus", soon);
    window.addEventListener(JOBS_CHANGED_EVENT, soon);
    document.addEventListener("visibilitychange", soon);
    return () => {
      stopped = true;
      controller?.abort();
      unlisten();
      unwatch();
      window.clearTimeout(lost);
      window.clearTimeout(timer);
      window.removeEventListener("focus", soon);
      window.removeEventListener(JOBS_CHANGED_EVENT, soon);
      document.removeEventListener("visibilitychange", soon);
    };
  }, [load]);

  const items = (data?.items ?? []).filter((job) => running(job) || !cleared.includes(job.id));
  const work = items.filter(running);
  const ended = items.filter((job) => !running(job));
  const fresh = ended.filter((job) => !seen.includes(job.id));
  const mark = fresh.some((job) => job.status === "failed") ? "failed" : fresh.length > 0 ? "done" : null;

  // Opening the list is seeing it: the mark on the button goes away.
  const endedIds = ended.map((job) => job.id).join();
  useEffect(() => {
    if (!open || !endedIds) return;
    writeIds(SEEN_KEY, [...new Set([...readIds(SEEN_KEY), ...endedIds.split(",")])]);
  }, [open, endedIds]);
  const toggle = () => {
    if (open) setSeen(readIds(SEEN_KEY)); else void load();
    setOpen(!open);
  };
  const clear = () => {
    const ids = [...new Set([...cleared, ...ended.map((job) => job.id)])];
    writeIds(CLEARED_KEY, ids);
    setCleared(ids);
  };

  if (missing) return null;
  const now = data ? Date.parse(data.now) : 0;
  const label = work.length > 0 ? `งานที่กำลังทำ ${work.length} งาน` : mark === "failed" ? "มีงานที่ไม่สำเร็จ" : mark === "done" ? "มีงานเสร็จแล้ว" : "งานของคุณ";
  return (
    <div className={s.points} ref={box}>
      <button type="button" className={`${s.iconBtn} ${j.button}`} onClick={toggle} aria-expanded={open} aria-haspopup="dialog" aria-label={label} title={label}>
        <ListChecks aria-hidden />
        {work.length > 0 ? <span className={j.count} data-failed={mark === "failed" || undefined} aria-hidden>{work.length}</span> : !open && mark && <span className={j.dot} data-mark={mark} aria-hidden />}
      </button>
      {open && (
        <div className={`${s.popover} ${j.panel}`} role="dialog" aria-label="งานของคุณ">
          <header className={j.head}>
            <strong>งานของคุณ</strong>
            {ended.length > 0 && <button type="button" onClick={clear}>ล้างที่จบแล้ว</button>}
          </header>
          {items.length === 0 ? (
            <p className={j.empty}>{failed ? "โหลดรายการงานไม่สำเร็จ กำลังลองใหม่" : data ? "ตอนนี้ไม่มีงานที่กำลังทำ" : "กำลังโหลด…"}</p>
          ) : (
            <div className={j.scroll}>
              {work.length > 0 && <section aria-label="กำลังทำ"><h4>กำลังทำ {work.length}</h4><ul>{work.map((job) => <JobRow key={job.id} job={job} now={now} onOpen={() => setOpen(false)} />)}</ul></section>}
              {(["failed", "succeeded"] as const).map((status) => {
                const list = ended.filter((job) => job.status === status);
                return list.length > 0 && <section key={status} aria-label={status === "failed" ? "ไม่สำเร็จ" : "สำเร็จ"}><h4>{status === "failed" ? "ไม่สำเร็จ" : "สำเร็จ"} {list.length}</h4><ul>{list.map((job) => <JobRow key={job.id} job={job} now={now} onOpen={() => setOpen(false)} />)}</ul></section>;
              })}
            </div>
          )}
          <p className={j.foot}>หายจากรายการเอง: สำเร็จ 10 นาที · ไม่สำเร็จ 30 นาที</p>
        </div>
      )}
    </div>
  );
}
