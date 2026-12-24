"use client";
// Full screen for the studio player. The whole player box goes full screen, not one <video>, so
// the film keeps running from shot to shot with its transitions, dialogue and music. The picture
// fills the screen at its own shape (object-fit: contain).
import { useEffect, useRef, useState } from "react";
import { Maximize, Minimize, Pause, Play } from "lucide-react";
import { clock } from "@/lib/film-api";
import { useClock, type FilmClock } from "./film-clock";
import x from "./film-work.module.css";

const IDLE_MS = 2500;
const STEP_SECONDS = 5;

export function PlayerFullscreen({ playing, playhead, total, onToggle, onSeek, onUnavailable }: {
  playing: boolean; playhead: FilmClock; total: number;
  onToggle: () => void; onSeek: (t: number) => void; onUnavailable: () => void;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const [full, setFull] = useState(false);
  const [idle, setIdle] = useState(false);
  // Only the full-screen bar shows the time.
  const time = useClock(playhead, full ? 0.1 : 3600);
  const box = () => button.current?.closest<HTMLElement>("[data-player]") ?? null;

  useEffect(() => {
    const change = () => {
      const el = box();
      const on = !!el && document.fullscreenElement === el;
      setFull(on);
      setIdle(false);
      // Space must play or pause, not press the button that opened full screen.
      if (on) el.focus({ preventScroll: true });
    };
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);

  const latest = useRef({ onSeek });
  useEffect(() => { latest.current = { onSeek }; });
  useEffect(() => {
    const el = box();
    if (!full || !el) return;
    let timer = 0;
    // The controls and the pointer hide while the film plays and nothing moves.
    const wake = () => {
      setIdle(false);
      window.clearTimeout(timer);
      if (playing) timer = window.setTimeout(() => setIdle(true), IDLE_MS);
    };
    const key = (e: KeyboardEvent) => {
      wake();
      const step = e.key === "ArrowLeft" ? -STEP_SECONDS : e.key === "ArrowRight" ? STEP_SECONDS : 0;
      if (!step || (e.target as HTMLElement).tagName === "INPUT") return;
      e.preventDefault();
      latest.current.onSeek(playhead.get() + step);
    };
    wake();
    el.addEventListener("pointermove", wake);
    el.addEventListener("pointerdown", wake);
    el.addEventListener("keydown", key);
    return () => {
      window.clearTimeout(timer);
      el.removeEventListener("pointermove", wake);
      el.removeEventListener("pointerdown", wake);
      el.removeEventListener("keydown", key);
    };
  }, [full, playing, playhead]);

  const toggleFull = async () => {
    if (document.fullscreenElement) { await document.exitFullscreen().catch(() => {}); return; }
    const el = box();
    if (!el) return;
    try {
      if (el.requestFullscreen) { await el.requestFullscreen(); return; }
      // iPhone only lets a <video> go full screen: the current clip opens in the system player.
      const video = el.querySelector<HTMLVideoElement & { webkitEnterFullscreen?: () => void }>("video:not([aria-hidden='true'])");
      if (video?.webkitEnterFullscreen) { video.webkitEnterFullscreen(); return; }
    } catch { /* refused by the browser or an embedding page */ }
    onUnavailable();
  };

  const label = full ? "ออกจากเต็มจอ" : "ดูเต็มจอ";
  return (
    // Clicks here must not reach the player, which toggles play.
    <div className={x.fsBar} data-full={full} data-idle={full && idle} onClick={(e) => e.stopPropagation()}>
      {full && (
        <>
          <button type="button" aria-label={playing ? "หยุด" : "เล่น"} title="เล่น/หยุด (Space)" onClick={onToggle}>{playing ? <Pause size={20} aria-hidden /> : <Play size={20} aria-hidden />}</button>
          <input type="range" min={0} max={total} step={0.1} value={Math.min(time, total)} aria-label="ตำแหน่งในภาพยนตร์" aria-valuetext={`${clock(Math.floor(time))} จาก ${clock(Math.round(total))}`} onChange={(e) => onSeek(Number(e.target.value))} />
          <span>{clock(Math.floor(time))} / {clock(Math.round(total))}</span>
        </>
      )}
      <button ref={button} type="button" aria-label={label} title={full ? `${label} (Esc)` : label} onClick={() => void toggleFull()}>{full ? <Minimize size={20} aria-hidden /> : <Maximize size={18} aria-hidden />}</button>
    </div>
  );
}
