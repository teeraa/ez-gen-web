"use client";
// Plays an episode as one film: every shot's clip in order on one timeline. The studio owns the
// selected shot, the play state and the playhead; this component only drives the <video>s.
// The next clip is mounted hidden with preload="auto" and keyed by its file path, so advancing
// reuses the already-buffered element, and a refreshed signed URL never reloads a playing clip.
// A clip with a transition (blend) starts that many seconds before the current one ends: the
// hidden next element plays on top and the two are mixed frame by frame with CSS that matches the
// export's FFmpeg xfade closely enough to judge it.
import { useEffect, useRef } from "react";
import type { FilmBlend } from "@/lib/film-api";
import { attachAudio } from "./sync-audio";

/** start/seconds place the clip on the film timeline; trimIn is where playback starts inside the file; blend joins it to the clip before. */
export interface FilmClip { url: string | null; start: number; seconds: number; trimIn: number; muted?: boolean; blend?: FilmBlend | null }

const BLEND_PROPS = ["opacity", "transform", "filter", "clipPath", "zIndex"] as const;

function clearBlend(el: HTMLVideoElement | undefined, hidden: boolean) {
  if (!el) return;
  for (const k of BLEND_PROPS) el.style[k] = "";
  // The hidden next clip keeps React's own opacity 0 until it is blended in again.
  if (hidden) el.style.opacity = "0";
  el.volume = 1;
}

/** Draws transition `name` at progress p (0..1): `out` is the clip leaving, `inc` the one coming in on top. */
function drawBlend(name: string, p: number, out: HTMLVideoElement, inc: HTMLVideoElement) {
  const q = 1 - p;
  let o = { opacity: "1", transform: "", filter: "", clipPath: "" };
  let n = { opacity: String(p), transform: "", filter: "", clipPath: "" };
  switch (name) {
    case "fadeblack":
      o = { ...o, filter: `brightness(${Math.max(0, 1 - 2 * p)})` };
      n = { ...n, opacity: p < 0.5 ? "0" : "1", filter: `brightness(${Math.max(0, 2 * p - 1)})` };
      break;
    case "fadewhite":
      o = { ...o, filter: `brightness(${1 + 6 * Math.min(p, 0.5)})` };
      n = { ...n, opacity: p < 0.5 ? "0" : "1", filter: `brightness(${1 + 6 * Math.min(q, 0.5)})` };
      break;
    case "fadegrays":
      o = { ...o, filter: `grayscale(${Math.min(1, 2 * p)})` };
      n = { ...n, filter: `grayscale(${Math.min(1, 2 * q)})` };
      break;
    case "wipeleft": case "smoothleft":
      n = { ...n, opacity: "1", clipPath: `inset(0 0 0 ${q * 100}%)` };
      break;
    case "wiperight": case "smoothright":
      n = { ...n, opacity: "1", clipPath: `inset(0 ${q * 100}% 0 0)` };
      break;
    case "slideleft":
      o = { ...o, transform: `translateX(${-p * 100}%)` };
      n = { ...n, opacity: "1", transform: `translateX(${q * 100}%)` };
      break;
    case "slideright":
      o = { ...o, transform: `translateX(${p * 100}%)` };
      n = { ...n, opacity: "1", transform: `translateX(${-q * 100}%)` };
      break;
    case "slideup":
      o = { ...o, transform: `translateY(${-p * 100}%)` };
      n = { ...n, opacity: "1", transform: `translateY(${q * 100}%)` };
      break;
    case "slidedown":
      o = { ...o, transform: `translateY(${p * 100}%)` };
      n = { ...n, opacity: "1", transform: `translateY(${-q * 100}%)` };
      break;
    case "circleopen":
      n = { ...n, opacity: "1", clipPath: `circle(${p * 75}% at 50% 50%)` };
      break;
    case "zoomin":
      o = { ...o, opacity: String(q), transform: `scale(${1 + p})` };
      break;
    case "hblur": case "pixelize":
      o = { ...o, filter: `blur(${p * 16}px)` };
      n = { ...n, filter: `blur(${q * 16}px)` };
      break;
    default: // fade, radial: a dissolve
      break;
  }
  Object.assign(out.style, o);
  Object.assign(inc.style, n, { zIndex: "1" });
  out.volume = Math.max(0, Math.min(1, q));
  inc.volume = Math.max(0, Math.min(1, p));
}

export function FilmPlayer({ clips, index, playing, seek, onIndex, onTime, onEnd, label }: {
  clips: FilmClip[];
  index: number;
  playing: boolean;
  /** A new token jumps to `at` seconds inside the current clip. */
  seek: { token: number; at: number };
  onIndex: (i: number) => void;
  /** Playhead in seconds from the start of the film. */
  onTime: (t: number) => void;
  /** Played past the last clip. */
  onEnd: () => void;
  label: string;
}) {
  const videos = useRef(new Map<string, HTMLVideoElement>());
  // Offset to apply once the current element has metadata (after a seek to an unloaded clip).
  const pending = useRef<number | null>(null);
  const path = (url: string | null) => (url ? url.split("?")[0] : null);
  const nextWithClip = (from: number) => {
    for (let j = from + 1; j < clips.length; j++) if (clips[j]?.url) return j;
    return -1;
  };
  const currentUrl = clips[index]?.url ?? null;
  const current = path(currentUrl);
  const start = clips[index]?.start ?? 0;
  const trimIn = clips[index]?.trimIn ?? 0;
  const length = clips[index]?.seconds ?? 0;
  const next = nextWithClip(index);
  const nextUrl = next >= 0 ? clips[next].url : null;
  const nextKey = path(nextUrl);
  const blend = next >= 0 ? clips[next].blend ?? null : null;
  // Primitives, so the playhead loop is not restarted by a new (equal) blend object every render.
  const blendName = blend?.name ?? "";
  const blendSeconds = blend?.seconds ?? 0;
  // The next clip already playing under a transition (its path), or null.
  const blending = useRef<string | null>(null);
  const stopBlend = () => {
    const inc = blending.current ? videos.current.get(blending.current) : undefined;
    if (inc && blending.current !== current) { inc.pause(); clearBlend(inc, true); }
    clearBlend(current ? videos.current.get(current) : undefined, false);
    blending.current = null;
  };
  const stopBlendRef = useRef(stopBlend);
  useEffect(() => { stopBlendRef.current = stopBlend; });

  // Callbacks change every render; effects read the latest ones.
  const latest = useRef({ onIndex, onTime, onEnd, next, nextTrim: next >= 0 ? clips[next].trimIn : 0 });
  useEffect(() => { latest.current = { onIndex, onTime, onEnd, next, nextTrim: next >= 0 ? clips[next].trimIn : 0 }; });
  // The clip whose end was already handled (the trimmed end and the native "ended" both fire).
  const finished = useRef<string | null>(null);
  useEffect(() => {
    finished.current = null;
    // The clip that was blended in is now the current one: it keeps playing, without the effect.
    const el = current ? videos.current.get(current) : undefined;
    if (el && blending.current === current) clearBlend(el, false);
    blending.current = null;
  }, [current]);
  const finish = () => {
    if (!current || finished.current === current) return;
    finished.current = current;
    const n = latest.current.next;
    if (n < 0) { latest.current.onEnd(); return; }
    // The next clip is already loaded and waiting on its first frame: show and start it here, not
    // after React has rendered the new shot, so the cut has no pause.
    const inc = nextKey && nextKey !== current ? videos.current.get(nextKey) : undefined;
    if (inc && inc.readyState >= 2 && blending.current !== nextKey) {
      blending.current = nextKey;
      if (Math.abs(inc.currentTime - latest.current.nextTrim) > 0.05) inc.currentTime = latest.current.nextTrim;
      inc.style.opacity = "1";
      inc.style.zIndex = "1";
      void inc.play().catch(() => {});
    }
    // A clip already running under a transition goes on from where it is.
    pending.current = blending.current && blending.current === path(clips[n]?.url ?? null) ? null : latest.current.nextTrim;
    latest.current.onIndex(n);
  };
  const finishRef = useRef(finish);
  useEffect(() => { finishRef.current = finish; });

  // The waiting clip stands on the frame it will start with, so starting it needs no seek.
  const nextTrim = next >= 0 ? clips[next].trimIn : 0;
  useEffect(() => {
    const inc = nextKey && nextKey !== current ? videos.current.get(nextKey) : undefined;
    if (inc && inc.readyState >= 1 && inc.paused && blending.current !== nextKey && Math.abs(inc.currentTime - nextTrim) > 0.05) inc.currentTime = nextTrim;
  }, [nextKey, current, nextTrim]);

  const seekToken = useRef(seek.token);
  useEffect(() => {
    if (seek.token === seekToken.current) return;
    seekToken.current = seek.token;
    finished.current = null;
    stopBlendRef.current();
    const v = current ? videos.current.get(current) : undefined;
    if (v && v.readyState >= 1) v.currentTime = trimIn + seek.at;
    else pending.current = trimIn + seek.at;
  }, [seek, current, trimIn]);

  // Play/pause; while playing, a shot without a clip is skipped.
  useEffect(() => {
    const v = current ? videos.current.get(current) : undefined;
    if (!playing) {
      v?.pause();
      if (blending.current) videos.current.get(blending.current)?.pause();
      return;
    }
    if (!v) {
      const n = latest.current.next;
      if (n >= 0) { pending.current = latest.current.nextTrim; latest.current.onIndex(n); } else latest.current.onEnd();
      return;
    }
    if (v.currentTime < trimIn - 0.05 && pending.current === null) v.currentTime = trimIn;
    // Only a blocked play stops the film; an interrupted one (a seek, a new source) is not an end.
    void v.play().catch((cause: unknown) => { if ((cause as { name?: string })?.name === "NotAllowedError") latest.current.onEnd(); });
  }, [playing, current, trimIn]);

  // A smooth playhead while playing (timeupdate fires only ~4 times a second).
  useEffect(() => {
    if (!playing || !current) return;
    let frame = 0;
    const tick = () => {
      const v = videos.current.get(current);
      // While the clip loads or jumps its time is not where the film is: the playhead waits there.
      if (v && v.readyState >= 1 && !v.seeking && pending.current === null) {
        const at = Math.max(0, v.currentTime - trimIn);
        latest.current.onTime(start + Math.min(at, length));
        // The last `blend.seconds` of this clip play under the next one.
        const inc = nextKey ? videos.current.get(nextKey) : undefined;
        if (blendName && blendSeconds > 0 && inc && nextKey !== current && at >= length - blendSeconds && at < length) {
          const into = at - (length - blendSeconds);
          if (blending.current !== nextKey) {
            blending.current = nextKey;
            inc.currentTime = latest.current.nextTrim + into;
          }
          if (inc.paused && !v.paused) void inc.play().catch(() => {});
          drawBlend(blendName, Math.min(1, into / blendSeconds), v, inc);
        }
        // A trimmed end stops the clip before the file ends.
        if (at >= length - 0.04 && !v.paused) { v.pause(); finishRef.current(); return; }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, current, start, trimIn, length, nextKey, blendName, blendSeconds]);

  const items = [currentUrl, nextUrl].filter((u): u is string => !!u).filter((u, k, all) => all.findIndex((o) => path(o) === path(u)) === k);
  return (
    <>
      {items.map((url) => {
        const key = path(url) as string;
        const isCurrent = key === current;
        const muted = !!clips.find((c) => path(c.url) === key)?.muted;
        return (
          <video
            key={key}
            ref={(el) => {
              if (!el) { videos.current.delete(key); return; }
              videos.current.set(key, el);
              attachAudio(el, url);
              el.muted = muted;
            }}
            muted={muted}
            playsInline
            preload="auto"
            aria-label={isCurrent ? label : undefined}
            aria-hidden={!isCurrent}
            tabIndex={-1}
            style={isCurrent ? undefined : { position: "absolute", inset: 0, opacity: 0, pointerEvents: "none" }}
            onLoadedMetadata={(e) => {
              if (!isCurrent) {
                if (key === nextKey && nextTrim > 0.05) e.currentTarget.currentTime = nextTrim;
                return;
              }
              if (pending.current === null) return;
              e.currentTarget.currentTime = pending.current;
              pending.current = null;
            }}
            onPlay={(e) => {
              if (isCurrent && pending.current !== null && e.currentTarget.readyState >= 1) {
                e.currentTarget.currentTime = pending.current;
                pending.current = null;
              }
            }}
            onEnded={() => {
              if (isCurrent && playing) finish();
            }}
          />
        );
      })}
    </>
  );
}
