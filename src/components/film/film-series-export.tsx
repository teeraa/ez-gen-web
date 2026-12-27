"use client";
// The whole series as one video: every episode that has finished clips, joined in episode order.
import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Captions, Check, Download, Film, LoaderCircle, RefreshCw, X } from "lucide-react";
import { CreateModal } from "@/components/director/modal";
import { FilmError, filmApi, filmErrorMessage, type FilmSeriesExport } from "@/lib/film-api";
import { definiteRejection, finishSubmission, prepareSubmission } from "@/lib/director-submission";
import f from "./film.module.css";
import x from "./film-work.module.css";
import h from "./film-hub.module.css";

const POLL_MS = 3000;
const active = (s: string | undefined) => s === "queued" || s === "processing";

export function FilmSeriesExportDialog({ seriesId, name, aspectRatio, onClose }: { seriesId: string; name: string; aspectRatio: string; onClose: () => void }) {
  const [data, setData] = useState<FilmSeriesExport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [subtitles, setSubtitles] = useState(false);
  const [sending, setSending] = useState(false);
  const xp = data?.export ?? null;
  const working = active(xp?.status);

  const load = useCallback((signal?: AbortSignal) => filmApi.seriesExport(seriesId, signal)
    .then((next) => { setData(next); setError(null); })
    .catch((cause) => { if (!signal?.aborted) setError(filmErrorMessage(cause)); }), [seriesId]);
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);
  useEffect(() => {
    if (!working) return;
    const controller = new AbortController();
    const timer = window.setInterval(() => { void load(controller.signal); }, POLL_MS);
    return () => { window.clearInterval(timer); controller.abort(); };
  }, [working, load]);

  const start = async () => {
    const scope = `film-series-export:${seriesId}:${subtitles ? "burn" : "plain"}`;
    const submission = prepareSubmission(scope, { subtitles });
    setSending(true);
    setError(null);
    try {
      setData(await filmApi.requestSeriesExport(seriesId, subtitles, submission.key));
      finishSubmission(scope);
    } catch (cause) {
      if (cause instanceof FilmError && definiteRejection(cause)) finishSubmission(scope);
      setError(filmErrorMessage(cause));
    } finally { setSending(false); }
  };

  const episodes = data?.episodes ?? [];
  const included = episodes.filter((e) => e.ready > 0);
  const partial = included.filter((e) => e.ready < e.shots);
  const drafts = included.reduce((n, e) => n + e.drafts, 0);
  const busy = working || sending;
  const numbers = (list: typeof episodes) => list.map((e) => e.episodeNumber ?? "?").join(", ");
  return (
    <CreateModal portal onClose={onClose}>
      <div className={`${f.tokens} ${x.modal} ${h.exportDialog}`} role="dialog" aria-modal="true" aria-labelledby="film-series-export">
        <header className={x.modalHead}>
          <h2 id="film-series-export">รวมทุกตอนเป็นวิดีโอเดียว</h2>
          <button type="button" className={x.icon} aria-label="ปิด" onClick={onClose}><X size={16} /></button>
        </header>
        <p className={h.exportIntro}>ต่อทุกตอนตามลำดับเป็นไฟล์ MP4 ไฟล์เดียว พร้อมเพลง เสียง และรอยต่อที่ตั้งไว้ในแต่ละตอน ไม่เสียพอยต์</p>
        {!data && !error && <p role="status" className={h.exportIntro}><LoaderCircle size={14} className={f.spin} /> กำลังโหลด…</p>}
        {data && (
          <>
            <ol className={h.exportList} aria-label="ตอนที่จะรวม">
              {episodes.map((e) => (
                <li key={e.projectId} data-off={e.ready === 0 || undefined}>
                  {e.ready > 0 ? <Check size={15} aria-hidden /> : <X size={15} aria-hidden />}
                  <span>ตอนที่ {e.episodeNumber ?? "?"}{e.episodeTitle ? ` · ${e.episodeTitle}` : ""}</span>
                  <small>{e.ready === 0 ? "ยังไม่มีคลิป ไม่รวม" : `${e.ready}/${e.shots} ช็อต`}</small>
                </li>
              ))}
            </ol>
            {partial.length > 0 && <p className={x.warn}><AlertCircle size={13} /> ตอนที่ {numbers(partial)} ยังมีช็อตที่ไม่มีวิดีโอ ระบบจะรวมเฉพาะคลิปที่เสร็จแล้ว</p>}
            {drafts > 0 && <p className={x.warn}><AlertCircle size={13} /> มี {drafts} ช็อตที่ยังเป็น draft 480p ภาพช่วงนั้นจะไม่คมเท่าตัวเต็ม</p>}
            <div className={x.filmMeta}>
              <label className={x.filmCheck}><input type="checkbox" checked={subtitles} disabled={busy} onChange={(e) => setSubtitles(e.target.checked)} /> ฝังซับไตเติลในภาพ</label>
              <button type="button" className={f.primary} disabled={busy || included.length === 0 || !data.available} title={!data.available ? "ระบบรวมวิดีโอยังไม่พร้อมใช้งาน" : undefined} onClick={() => { void start(); }}>
                {busy ? <LoaderCircle size={16} className={f.spin} /> : <Film size={16} />} {xp?.status === "succeeded" ? "รวมใหม่" : `รวม ${included.length} ตอน`}
              </button>
            </div>
            {xp && working && (
              <div className={x.filmProgress} role="status">
                <LoaderCircle size={16} className={f.spin} /> {xp.status === "queued" ? "รอคิว…" : `กำลังรวม ${data.exportEpisodes} ตอน… ${xp.progress}%`} ปิดหน้าต่างนี้ได้ ระบบทำต่อให้
                <div className={h.exportBar}><i style={{ width: `${xp.progress}%` }} /></div>
              </div>
            )}
            {xp?.status === "failed" && <p className={x.warn} role="alert"><AlertCircle size={13} /> {xp.failureMessage ?? "รวมวิดีโอไม่สำเร็จ"}</p>}
            {xp?.status === "succeeded" && xp.url && (
              <div className={x.filmResult}>
                {xp.stale && <p className={x.warn}><RefreshCw size={13} /> มีตอนที่เปลี่ยนไปหลังรวมครั้งล่าสุด กด “รวมใหม่” เพื่ออัปเดต</p>}
                <div className={x.filmMeta}>
                  <span>{data.exportEpisodes} ตอน · {xp.clipCount} คลิป{xp.subtitles ? " · มีซับไตเติล" : ""}</span>
                  <a className={f.primary} href={xp.url} download={`${name} ทุกตอน.mp4`} target="_blank" rel="noreferrer"><Download size={16} /> ดาวน์โหลด MP4</a>
                </div>
                {xp.srtUrl && (
                  <div className={x.filmMeta}>
                    <span>ไฟล์ซับไตเติลของทุกตอนรวมกัน</span>
                    <a href={xp.srtUrl} download={`${name} ทุกตอน.srt`} target="_blank" rel="noreferrer"><Captions size={16} /> SRT</a>
                    {xp.vttUrl && <a href={xp.vttUrl} download={`${name} ทุกตอน.vtt`} target="_blank" rel="noreferrer"><Captions size={16} /> VTT</a>}
                  </div>
                )}
                <video key={xp.url} src={xp.url} controls playsInline preload="metadata" className={x.filmPlayer} data-ratio={aspectRatio} />
              </div>
            )}
          </>
        )}
        {error && <p className={x.warn} role="alert"><AlertCircle size={13} /> {error} {!data && <button type="button" className={x.link} onClick={() => { void load(); }}>ลองใหม่</button>}</p>}
      </div>
    </CreateModal>
  );
}
