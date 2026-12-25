"use client";
// The studio timeline, laid out in seconds like the AI editor: scenes, shot clips, dialogue,
// library sounds and music. Clicking or dragging the ruler scrubs and the playhead follows playback. Shots and scenes
// reorder by dragging and "+" between them inserts a new one; every shot's edges trim its clip
// (later shots ripple), and the music moves along the film with edges that cut its head and its
// length. Ctrl/⌘ + wheel zooms; zoom and fit sit in the corner above the lane names.
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Blend, Link2, LoaderCircle, Maximize2, MessagesSquare, Minus, Music, Plus, Volume2 } from "lucide-react";
import { MUSIC_FADE_MAX, musicFades, musicSpan } from "./music-preview";
import type { FilmClock } from "./film-clock";
import f from "./film.module.css";
import x from "./film-work.module.css";

export type ShotState = "done" | "draft" | "stale" | "work" | "error" | "idle";

export interface TimelineShot {
  /** start/seconds are after trims; full is the clip's whole length. */
  key: string; start: number; seconds: number; full: number; trimIn: number; trimOut: number; scene: number; continues: boolean;
  /** Transition into this shot ("ละลายภาพ 0.5 วิ"); the shot starts that much before the previous one ends. */
  blend?: string;
  /** The shot's number inside its scene ("ฉาก N · ช็อต M"). */
  no: number;
  state: ShotState; label: string; thumb: ReactNode;
  /** Sub-shots inside the clip (hard cuts the model makes); 0 or 1 = one take. */
  cuts: number;
  /** Seconds into the clip of each hard cut; without it the cuts are spread evenly. */
  cutAt?: number[];
  /** The chat edits this shot (or its scene). */
  targeted: boolean;
}
/** A generated dialogue line on the film: where it starts in its clip and on the film. */
export interface TimelineLine {
  key: string; shot: number; line: number;
  /** Seconds from the clip start (what is saved) and the clip's start on the film (before trims). */
  at: number; clipStart: number; seconds: number;
  /** The latest start in the clip that keeps the whole line inside it. */
  max: number;
  speaker: string; text: string;
  /** Not generated yet: the planned start (dashed); moving it changes the shot's dialogue timing. */
  planned?: boolean;
  /** The line sets no start; this is where the server will put it. */
  auto?: boolean;
  /** Spoken inside the video by the model: a mark at about where it is said, which cannot move. */
  fixed?: boolean;
}
export interface TimelineScene { start: number; seconds: number; title: string; first: number; targeted: boolean }

const LANES = [["scene", "ฉาก"], ["video", "วิดีโอ"], ["voice", "บทพูด"], ["sound", "เสียงจากคลัง"], ["music", "เพลง"]] as const;
const ZOOM_MIN = 8;
const ZOOM_MAX = 64;
const clampZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(z)));
const round = (n: number) => Math.round(n * 10) / 10;
const fmt = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
const DRAG_PX = 5;
const SCRUB_MS = 90;
/** Space left between two shots (and two scenes), so where one ends is easy to see. */
const GAP_PX = 6;
const gapped = (start: number, seconds: number, zoom: number) => ({ left: start * zoom + GAP_PX / 2, width: Math.max(4, seconds * zoom - GAP_PX) });

type Drag = { kind: "shot" | "scene" | "music" | "line"; index: number; dx: number };

/** The music as the timeline edits it: where it starts on the film, its trimmed head and its length (0 = to the end). */
export interface TimelineMusic { name: string; seconds: number; volume: number; start: number; trimIn: number; length: number; /** Seconds; null = automatic. */ fadeIn?: number | null; fadeOut?: number | null }
/** A library sound on the film, edited like the music. */
export interface TimelineSound extends TimelineMusic { id: string; busy: boolean; removing?: boolean }
export type MusicPatch = Partial<Pick<TimelineMusic, "start" | "trimIn" | "length"> & { fadeIn: number; fadeOut: number }>;

/** Pointer handlers that report a horizontal drag in seconds, or a click when it never moved. */
function useDragX(zoom: number, on: { start?: () => boolean; move: (sec: number) => void; end: (sec: number, moved: boolean) => void }) {
  const state = useRef<{ x: number; moved: boolean } | null>(null);
  return {
    onPointerDown: (e: ReactPointerEvent) => {
      if (e.button !== 0 || (on.start && !on.start())) return;
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      state.current = { x: e.clientX, moved: false };
    },
    onPointerMove: (e: ReactPointerEvent) => {
      const s = state.current;
      if (!s) return;
      if (!s.moved && Math.abs(e.clientX - s.x) < DRAG_PX) return;
      s.moved = true;
      on.move((e.clientX - s.x) / zoom);
    },
    onPointerUp: (e: ReactPointerEvent) => {
      const s = state.current;
      state.current = null;
      if (s) on.end((e.clientX - s.x) / zoom, s.moved);
    },
    onPointerCancel: () => {
      const s = state.current;
      state.current = null;
      if (s?.moved) on.end(0, true);
    },
  };
}

export function FilmTimeline({ shots, scenes, lines = [], onMoveLine, total, sel, playhead, zoom, playing, canAdd, saving, addingSoundAt = null, musicRemoving, music, musicMovable, musicBusy, musicTools, help, sounds, canAddSound, onAddSound, onOpenSound, onSoundEdit, onPlayFrom, onSelect, onSelectLine, onSelectScene, onSeek, onInsertShot, onToggleContinue, onInsertScene, onAddMusic, onTrim, onMoveShot, onMoveScene, onRemoveShot, onMusic, onZoom }: {
  shots: TimelineShot[]; scenes: TimelineScene[]; total: number; sel: number; playhead: FilmClock;
  /** Generated dialogue lines; dragging one moves it inside its clip without a new video. */
  lines?: TimelineLine[];
  /** Saves a moved line: its new start in seconds from the clip start. */
  onMoveLine?: (shot: number, line: number, at: number, planned: boolean) => void;
  /** Pixels per second. */
  zoom: number; playing: boolean; canAdd: boolean;
  /** The shots are being saved: they cannot change until the server answers. */
  saving?: boolean;
  /** A library sound is being added at this second. */
  addingSoundAt?: number | null;
  musicRemoving?: boolean;
  /** An audio block was dropped at this second of the film: play from there. */
  onPlayFrom: (t: number) => void;
  /** A click on a dialogue line that can be moved. */
  onSelectLine: (shot: number) => void;
  music: TimelineMusic | null;
  musicMovable: boolean;
  /** The music is uploading or saving. */
  musicBusy: boolean;
  /** Music settings shown in the music lane's name cell, and a help tip for the corner. */
  musicTools?: ReactNode;
  help?: ReactNode;
  sounds: TimelineSound[];
  canAddSound: boolean;
  /** Opens the sound library to add a sound at the playhead. */
  onAddSound: () => void;
  /** Opens a sound's settings. */
  onOpenSound: (id: string) => void;
  /** Saves a moved, cut or faded sound (sent once, when the drag ends). */
  onSoundEdit: (id: string, patch: MusicPatch) => void;
  onSelect: (i: number) => void; onSeek: (t: number) => void;
  /** A click on a scene's label: selects the whole scene. */
  onSelectScene?: (n: number) => void;
  /** Inserts a shot before shot index `at` (shots.length = at the end), in the previous shot's scene. */
  onInsertShot: (at: number) => void;
  /** Turns "start on the previous shot's last frame" on or off for shot `i`. */
  onToggleContinue: (i: number) => void;
  /** Inserts a new scene before shot index `at`, which starts a scene (or is shots.length). */
  onInsertScene: (at: number) => void;
  onAddMusic: () => void;
  onTrim: (i: number, trimIn: number, trimOut: number) => void;
  /** Moves shot `from` so it ends up at index `to`. */
  onMoveShot: (from: number, to: number) => void;
  onMoveScene: (from: number, to: number) => void;
  /** Deletes shot `i`; the selected shot can also be removed with the Delete key. Omit to disable (e.g. while locked). */
  onRemoveShot?: (i: number) => void;
  /** Saves a moved or cut music track (sent once, when the drag ends). */
  onMusic: (patch: MusicPatch) => void;
  onZoom: (zoom: number) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const width = Math.max(total + 6, 30) * zoom;
  const step = zoom >= 48 ? 1 : zoom >= 20 ? 5 : 10;
  const ticks = Array.from({ length: Math.floor(width / zoom / step) + 1 }, (_, k) => k * step);
  const cur = shots[sel];
  const { rows: soundRows, count: soundRowCount } = stackSounds(sounds, total, zoom);
  const scrubbing = useRef(false);

  // Ctrl/⌘ + wheel (and trackpad pinch) zooms around the pointer instead of scrolling the page.
  const zoomRef = useRef({ zoom, onZoom });
  useEffect(() => { zoomRef.current = { zoom, onZoom }; });
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      const { zoom: z, onZoom: set } = zoomRef.current;
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const next = clampZoom(z * (e.deltaY < 0 ? 1.15 : 1 / 1.15));
      if (next === z) return;
      const px = e.clientX - el.getBoundingClientRect().left;
      const at = (el.scrollLeft + px) / z;
      set(next);
      requestAnimationFrame(() => { el.scrollLeft = Math.max(0, at * next - px); });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);

  // On first show the dialogue is readable without its lines stacking up; a film whose lines have
  // room (or none) is shown whole.
  const fitted = useRef(false);
  useEffect(() => {
    const el = scroller.current;
    if (fitted.current || !el || total <= 0) return;
    fitted.current = true;
    zoomRef.current.onZoom(readableZoom(lines, shots, total, el.clientWidth));
  }, [total, lines, shots]);
  // The sidebar opening or closing changes the room: a film shown whole stays whole, otherwise the
  // selected shot stays in view.
  const view = useRef({ total, sel: cur, lines, shots });
  useEffect(() => { view.current = { total, sel: cur, lines, shots }; });
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let was = el.clientWidth;
    const readable = (w: number) => readableZoom(view.current.lines, view.current.shots, view.current.total, w);
    const watch = new ResizeObserver(() => {
      const now = el.clientWidth, { zoom: z, onZoom: set } = zoomRef.current, shot = view.current.sel;
      if (now === was || now === 0) return;
      const whole = was > 0 && z === wholeZoom(view.current.total, was);
      const next = was > 0 && !whole && z === readable(was) ? readable(now) : z;
      was = now;
      if (whole) { set(wholeZoom(view.current.total, now)); el.scrollLeft = 0; return; }
      if (next !== z) set(next);
      if (!shot) return;
      const from = shot.start * next, to = (shot.start + shot.seconds) * next;
      if (from < el.scrollLeft || to > el.scrollLeft + now) el.scrollLeft = Math.max(0, from - 24);
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  // Selecting a shot from outside the timeline brings it into view.
  const curStart = cur?.start, curEnd = cur ? cur.start + cur.seconds : undefined;
  useEffect(() => {
    const el = scroller.current;
    if (!el || curStart === undefined || curEnd === undefined || scrubbing.current) return;
    const { zoom: z } = zoomRef.current;
    if (curEnd * z <= el.scrollLeft || curStart * z >= el.scrollLeft + el.clientWidth) el.scrollLeft = Math.max(0, curStart * z - 24);
  }, [sel, curStart, curEnd]);
  // Shows the whole film; pressed again, goes back to the zoom where the dialogue is readable.
  const fit = () => {
    const el = scroller.current;
    if (!el || total <= 0) return;
    const whole = wholeZoom(total, el.clientWidth);
    if (zoom !== whole) { onZoom(whole); el.scrollLeft = 0; return; }
    const next = readableZoom(lines, shots, total, el.clientWidth);
    onZoom(next);
    const left = Math.max(0, playhead.get() * next - 48);
    requestAnimationFrame(() => { el.scrollLeft = left; });
  };
  // Buttons zoom around the playhead so it stays where the user is looking.
  const zoomBy = (factor: number) => {
    const el = scroller.current;
    const next = clampZoom(zoom * factor);
    if (next === zoom) return;
    const time = playhead.get();
    const px = el ? time * zoom - el.scrollLeft : 0;
    onZoom(next);
    if (el) requestAnimationFrame(() => { el.scrollLeft = Math.max(0, time * next - px); });
  };

  // The pin moves every frame while playing: it is moved here directly, without a React render, and
  // kept in view (unless the user is holding it).
  const pin = useRef<HTMLDivElement>(null);
  const ruler = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const place = () => {
      const time = playhead.get();
      const el = scroller.current;
      if (pin.current) pin.current.style.transform = `translateX(${time * zoom}px)`;
      const now = String(Math.round(time));
      if (ruler.current && ruler.current.getAttribute("aria-valuenow") !== now) {
        ruler.current.setAttribute("aria-valuenow", now);
        ruler.current.setAttribute("aria-valuetext", `${fmt(time)} จาก ${fmt(total)}`);
      }
      if (!el || !playing || scrubbing.current) return;
      const at = time * zoom;
      if (at < el.scrollLeft + 24 || at > el.scrollLeft + el.clientWidth - 48) el.scrollLeft = Math.max(0, at - 48);
    };
    place();
    return playhead.subscribe(place);
  }, [playhead, zoom, playing, total]);

  // Holding the pin or the ruler: the pin follows the pointer at once, and the picture and sound
  // follow a few times a second (every pointer event would leave the video seeking without end).
  // The film keeps playing from wherever the pin is.
  const seekTimer = useRef(0);
  const latestSeek = useRef(onSeek);
  useEffect(() => { latestSeek.current = onSeek; });
  useEffect(() => () => { window.clearTimeout(seekTimer.current); playhead.hold(false); }, [playhead]);
  const scrubTo = (clientX: number) => {
    const el = scroller.current;
    if (!el) return;
    const left = el.getBoundingClientRect().left - el.scrollLeft;
    playhead.set(Math.min(total, Math.max(0, (clientX - left) / zoom)));
    if (!seekTimer.current) seekTimer.current = window.setTimeout(() => { seekTimer.current = 0; latestSeek.current(playhead.get()); }, SCRUB_MS);
  };
  const scrub = {
    onPointerDown: (e: ReactPointerEvent) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      scrubbing.current = true;
      playhead.hold(true);
      scrubTo(e.clientX);
    },
    onPointerMove: (e: ReactPointerEvent) => { if (scrubbing.current) scrubTo(e.clientX); },
    onPointerUp: () => endScrub(),
    onPointerCancel: () => endScrub(),
  };
  const endScrub = () => {
    if (!scrubbing.current) return;
    scrubbing.current = false;
    window.clearTimeout(seekTimer.current);
    seekTimer.current = 0;
    playhead.hold(false);
    onSeek(playhead.get());
  };
  // Trims keep at least one second of the clip.
  const setTrim = (k: number, side: "in" | "out", value: number) => {
    const sh = shots[k];
    if (!sh) return;
    const room = sh.full - 1;
    if (side === "in") onTrim(k, Math.min(Math.max(0, round(value)), room - sh.trimOut), sh.trimOut);
    else onTrim(k, sh.trimIn, Math.min(Math.max(0, round(value)), room - sh.trimIn));
  };
  // Where a block dragged by dx seconds lands among blocks with these [start, length]: the number of
  // other blocks whose centre is before the dragged block's centre.
  const dropIndex = (items: { start: number; seconds: number }[], from: number, dx: number) => {
    const centre = items[from].start + items[from].seconds / 2 + dx;
    return items.filter((it, k) => k !== from && it.start + it.seconds / 2 < centre).length;
  };
  // The boundary (seconds) a drop at index `to` points at, for the drop marker.
  const dropAt = (items: { start: number; seconds: number }[], from: number, to: number) => {
    const rest = items.filter((_, k) => k !== from);
    return to >= rest.length ? (rest.length ? rest[rest.length - 1].start + rest[rest.length - 1].seconds : 0) : rest[to].start;
  };
  const shotTo = drag?.kind === "shot" ? dropIndex(shots, drag.index, drag.dx) : -1;
  const sceneTo = drag?.kind === "scene" ? dropIndex(scenes, drag.index, drag.dx) : -1;
  const lineStack = stackLines(lines, shots, zoom);
  const marker = drag?.kind === "shot" && shotTo !== drag.index ? dropAt(shots, drag.index, shotTo)
    : drag?.kind === "scene" && sceneTo !== drag.index ? dropAt(scenes, drag.index, sceneTo) : null;

  return (
    <div className={x.tl} data-film-timeline aria-busy={saving || undefined} data-saving={saving || undefined} data-dragging={drag ? drag.kind : undefined} style={{ "--tl-sounds": `${(soundRowCount + (addingSoundAt !== null && sounds.length ? 1 : 0)) * SOUND_ROW + 6}px`, "--tl-voice": `${lineStack.count * LINE_ROW + 4}px` } as CSSProperties}>
      <div className={x.tlHeads}>
        <span data-lane="ruler" className={x.tlCorner} role="toolbar" aria-label="ซูม timeline">
          <button type="button" aria-label="ซูมออก" title="ซูมออก (Ctrl/⌘ + ล้อเมาส์)" disabled={zoom <= ZOOM_MIN} onClick={() => zoomBy(1 / 1.4)}><Minus size={13} aria-hidden /></button>
          <button type="button" aria-label="ซูมเข้า" title="ซูมเข้า (Ctrl/⌘ + ล้อเมาส์)" disabled={zoom >= ZOOM_MAX} onClick={() => zoomBy(1.4)}><Plus size={13} aria-hidden /></button>
          <button type="button" aria-label="พอดีจอ" title="เห็นทั้งเรื่อง · กดอีกครั้งเพื่อขยายให้อ่านบทพูด" onClick={fit}><Maximize2 size={12} aria-hidden /></button>
          {help}
        </span>
        {LANES.map(([id, label]) => (
          <span key={id} data-lane={id}>{label}{id === "music" && musicTools}
            {id === "sound" && <button type="button" className={x.tlTool} disabled={!canAddSound} aria-label="เพิ่มเสียงจากคลัง" title="เพิ่มเสียงจากคลังที่ตำแหน่งเล่น" onClick={onAddSound}><Plus size={12} aria-hidden /></button>}
          </span>
        ))}
      </div>
      <div className={x.tlScroll} ref={scroller}>
        <div className={x.tlCanvas} style={{ width }}>
          <div className={x.tlLane} data-lane="ruler" role="slider" ref={ruler} {...scrub}
            aria-label="ตำแหน่งเล่น" aria-valuemin={0} aria-valuemax={Math.round(total)} aria-valuenow={0} tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") { e.preventDefault(); onSeek(Math.min(total, playhead.get() + 1)); }
              if (e.key === "ArrowLeft") { e.preventDefault(); onSeek(Math.max(0, playhead.get() - 1)); }
            }}>
            {ticks.map((t) => <i key={t} className={x.tlTick} style={{ left: t * zoom }} data-major={t % (step * 2) === 0 || undefined}>{t % (step * 2) === 0 ? fmt(t) : ""}</i>)}
          </div>

          <div className={x.tlLane} data-lane="scene">
            {scenes.map((sc, n) => (
              <SceneBlock key={n} n={n} scene={sc} zoom={zoom} current={cur?.scene === n} count={scenes.length}
                dx={drag?.kind === "scene" && drag.index === n ? drag.dx : 0}
                onDrag={(dx) => setDrag({ kind: "scene", index: n, dx })}
                onDrop={(dx) => { const to = dropIndex(scenes, n, dx); setDrag(null); if (to !== n) onMoveScene(n, to); }}
                onClick={() => (onSelectScene ? onSelectScene(n) : onSelect(sc.first))}
                onMove={(d) => onMoveScene(n, n + d)} />
            ))}
            {!drag && scenes.slice(1).map((sc, n) => (
              <InsertButton key={sc.first} left={sc.start * zoom} disabled={!canAdd} label={`แทรกฉากใหม่ก่อนฉาก ${n + 2}`} onClick={() => onInsertScene(sc.first)} />
            ))}
            <button type="button" className={x.tlAddScene} data-lane="scene" style={{ left: total * zoom + 6 }} disabled={!canAdd} onClick={() => onInsertScene(shots.length)}><Plus size={13} /> ฉาก</button>
          </div>

          <div className={x.tlLane} data-lane="video" role="tablist" aria-label={`ช็อตทั้งหมด · รวม ${fmt(total)}`}>
            {shots.map((sh, k) => (
              <ShotBlock key={sh.key} k={k} shot={sh} zoom={zoom} selected={k === sel} count={shots.length}
                dx={drag?.kind === "shot" && drag.index === k ? drag.dx : 0}
                onDrag={(dx) => setDrag({ kind: "shot", index: k, dx })}
                onDrop={(dx) => { const to = dropIndex(shots, k, dx); setDrag(null); if (to !== k) onMoveShot(k, to); }}
                onClick={() => onSelect(k)}
                onMove={(d) => onMoveShot(k, k + d)}
                onRemove={onRemoveShot ? () => onRemoveShot(k) : undefined} />
            ))}
            {!drag && shots.flatMap((sh, k) => (["in", "out"] as const).map((side) => (
              <TrimHandle key={`${sh.key}-${side}`} side={side} zoom={zoom} selected={k === sel} left={side === "in" ? sh.start * zoom + GAP_PX / 2 : (sh.start + sh.seconds) * zoom - GAP_PX / 2}
                value={side === "in" ? sh.trimIn : sh.trimOut} max={sh.full - 1 - (side === "in" ? sh.trimOut : sh.trimIn)}
                label={`ฉาก ${sh.scene + 1} · ช็อต ${sh.no}`}
                onChange={(v) => setTrim(k, side, v)} />
            )))}
            {!drag && shots.slice(1).map((sh, k) => (
              <JoinButton key={`${sh.key}-join`} left={sh.start * zoom} on={sh.continues} disabled={!!saving || sh.state === "work"} from={`ฉาก ${shots[k].scene + 1} · ช็อต ${shots[k].no}`} onClick={() => onToggleContinue(k + 1)} />
            ))}
            {!drag && shots.slice(1).map((sh, k) => (
              <InsertButton key={sh.key} left={sh.start * zoom} disabled={!canAdd} label={`แทรกช็อตก่อนฉาก ${sh.scene + 1} · ช็อต ${sh.no}`} onClick={() => onInsertShot(k + 1)} />
            ))}
            <button type="button" className={x.tlAddScene} style={{ left: total * zoom + 6 }} disabled={!canAdd} onClick={() => onInsertShot(shots.length)}><Plus size={13} /> ช็อต</button>
          </div>

          <div className={x.tlLane} data-lane="voice">
            {lines.map((l, k) => (
              <VoiceBlock key={l.key} line={l} row={lineStack.rows[k]} room={Math.min(lineStack.room[k], (shots[l.shot].start + shots[l.shot].seconds - l.clipStart - l.at) * zoom) - 3} zoom={zoom} selected={l.shot === sel} movable={!!onMoveLine && !l.fixed}
                onDragging={(on) => setDrag(on ? { kind: "line", index: 0, dx: 0 } : null)}
                onSelect={() => onSelectLine(l.shot)}
                onMove={(at) => onMoveLine?.(l.shot, l.line, at, !!l.planned)}
                onPlaced={(at) => onPlayFrom(l.clipStart + at)} />
            ))}
          </div>

          <div className={x.tlLane} data-lane="sound">
            {sounds.map((snd, k) => (
              <MusicBlock key={snd.id} noun="เสียง" top={3 + soundRows[k] * SOUND_ROW} music={snd} total={total} zoom={zoom} movable={!snd.busy} busy={snd.busy} removing={snd.removing} onPlaced={onPlayFrom}
                onDragging={(on) => setDrag(on ? { kind: "music", index: 0, dx: 0 } : null)}
                onOpen={() => onOpenSound(snd.id)} onChange={(patch) => onSoundEdit(snd.id, patch)} />
            ))}
            {addingSoundAt !== null && (
              <span className={x.tlAdding} role="status" style={{ left: addingSoundAt * zoom, top: sounds.length ? 3 + soundRowCount * SOUND_ROW : 3 }}><LoaderCircle size={12} className={f.spin} aria-hidden /> กำลังเพิ่มเสียง…</span>
            )}
            {sounds.length === 0 && addingSoundAt === null && (
              <button type="button" className={x.tlAddMusic} disabled={!canAddSound} title="เพิ่มเสียงจากคลังที่ตำแหน่งเล่น" onClick={onAddSound}><Plus size={12} aria-hidden /> เสียง</button>
            )}
          </div>

          <div className={x.tlLane} data-lane="music">
            {music ? (
              <MusicBlock music={music} total={total} zoom={zoom} movable={musicMovable} busy={musicBusy} removing={musicRemoving} onPlaced={onPlayFrom}
                onDragging={(on) => setDrag(on ? { kind: "music", index: 0, dx: 0 } : null)}
                onChange={onMusic} />
            ) : (
              <button type="button" className={x.tlAddMusic} disabled={musicBusy} title="เพลงประกอบทั้งเรื่อง (MP3, WAV, M4A ไม่เกิน 30 MB)" onClick={onAddMusic}>
                {musicBusy ? <LoaderCircle size={12} className={f.spin} aria-hidden /> : <Plus size={12} aria-hidden />} {musicBusy ? "กำลังอัปโหลด…" : "เพลง"}
              </button>
            )}
          </div>

          {marker !== null && <div className={x.tlDrop} style={{ left: marker * zoom }} aria-hidden />}
          <div className={x.tlPlayhead} ref={pin} title="ลากเพื่อเลื่อนตำแหน่งเล่น" {...scrub} aria-hidden />
        </div>
      </div>
      {saving && <p className={x.tlSaving} role="status"><LoaderCircle size={14} className={f.spin} aria-hidden /> กำลังบันทึกช็อต…</p>}
    </div>
  );
}

type BlockDrag = { dx: number; onDrag: (dx: number) => void; onDrop: (dx: number) => void };

/** A "+" on the boundary before a shot or scene; shown under the pointer, always reachable by Tab. */
function InsertButton({ left, label, disabled, onClick }: { left: number; label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" className={x.tlInsert} style={{ left }} disabled={disabled} aria-label={label} title={label}
      onPointerDown={(e) => e.stopPropagation()} onClick={onClick}>
      <Plus size={11} aria-hidden />
    </button>
  );
}

/** The join before a shot: on = the shot starts on the last frame of the one before it. */
function JoinButton({ left, on, disabled, from, onClick }: { left: number; on: boolean; disabled: boolean; from: string; onClick: () => void }) {
  const label = `ต่อภาพจากช็อตก่อน (${from})`;
  return (
    <button type="button" className={x.tlJoin} style={{ left }} aria-pressed={on} disabled={disabled} aria-label={label}
      title={on ? `${label} · เปิดอยู่ กดเพื่อปิด` : `${label} · ใช้เฟรมสุดท้ายเป็นภาพแรก กดเพื่อเปิด`}
      onPointerDown={(e) => e.stopPropagation()} onClick={onClick}>
      <Link2 size={11} aria-hidden />
    </button>
  );
}

function ShotBlock({ k, shot, zoom, selected, count, dx, onDrag, onDrop, onClick, onMove, onRemove }: BlockDrag & { k: number; shot: TimelineShot; zoom: number; selected: boolean; count: number; onClick: () => void; onMove: (d: -1 | 1) => void; onRemove?: () => void }) {
  const handlers = useDragX(zoom, { move: onDrag, end: (d, moved) => (moved ? onDrop(d) : onClick()) });
  const width = shot.seconds * zoom;
  return (
    <>
      {shot.blend && !dx && <span className={x.tlJoint} style={{ left: shot.start * zoom }} title={`รอยต่อ: ${shot.blend}`}><Blend size={10} aria-hidden /></span>}
      <button type="button" role="tab" aria-selected={selected} aria-label={`${shot.label} · ลากเพื่อย้าย หรือ Alt+ลูกศรซ้ายขวา · Delete เพื่อลบ`} className={x.tlShot} data-state={shot.state} data-target={shot.targeted || undefined} data-dragging={dx ? true : undefined}
        style={{ ...gapped(shot.start, shot.seconds, zoom), transform: dx ? `translateX(${dx * zoom}px)` : undefined }}
        {...handlers}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); }
          if (e.altKey && e.key === "ArrowLeft" && k > 0) { e.preventDefault(); onMove(-1); }
          if (e.altKey && e.key === "ArrowRight" && k < count - 1) { e.preventDefault(); onMove(1); }
          if ((e.key === "Delete" || e.key === "Backspace") && onRemove) { e.preventDefault(); onRemove(); }
        }}>
        <span className={x.tlThumb}>{shot.thumb}</span>
        {(shot.cutAt ?? (shot.cuts > 1 ? Array.from({ length: shot.cuts - 1 }, (_, c) => ((c + 1) * shot.full) / shot.cuts) : [])).map((t, c) => {
          // Timed cuts sit at their seconds; untimed ones spread about evenly. Trims hide the ends.
          const at = t - shot.trimIn;
          return at > 0.2 && at < shot.seconds - 0.2 ? <i key={c} className={x.tlCut} style={{ left: at * zoom - GAP_PX / 2 }} aria-hidden /> : null;
        })}
        {shot.targeted && <span className={x.tlTarget} title="แชตจะแก้ช็อตนี้"><MessagesSquare size={10} aria-hidden />{width >= 90 ? " แชต" : ""}</span>}
        <span className={x.tlShotText}><b title={`ฉาก ${shot.scene + 1} · ช็อต ${shot.no}`}>{width >= 120 ? `ฉาก ${shot.scene + 1} · ช็อต ${shot.no}` : `${shot.scene + 1}.${shot.no}`}</b> {round(shot.seconds)} วิ{shot.cuts > 1 && width >= 170 ? ` · ${shot.cuts} คัต` : ""}{shot.state === "draft" && width >= 140 ? " · draft" : ""}</span>
        {/* Only what needs attention gets a mark; a finished clip has none. */}
        {shot.state !== "done" && shot.state !== "draft" && <i className={x.dot} data-state={shot.state} />}
      </button>
    </>
  );
}

function SceneBlock({ n, scene, zoom, current, count, dx, onDrag, onDrop, onClick, onMove }: BlockDrag & { n: number; scene: TimelineScene; zoom: number; current: boolean; count: number; onClick: () => void; onMove: (d: -1 | 1) => void }) {
  const handlers = useDragX(zoom, { move: onDrag, end: (d, moved) => (moved ? onDrop(d) : onClick()) });
  return (
    <div className={x.tlScene} style={{ ...gapped(scene.start, scene.seconds, zoom), transform: dx ? `translateX(${dx * zoom}px)` : undefined }} data-current={current || undefined} data-target={scene.targeted || undefined} data-dragging={dx ? true : undefined}>
      <span role="button" tabIndex={0} aria-label={`ฉาก ${n + 1} · คลิกเพื่อแก้ทั้งฉากในแชต · ลากเพื่อย้ายทั้งฉาก หรือ Alt+ลูกศรซ้ายขวา`} title="คลิกเพื่อแก้ทั้งฉากในแชต · ลากเพื่อย้าย" {...handlers}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); }
          if (e.altKey && e.key === "ArrowLeft" && n > 0) { e.preventDefault(); onMove(-1); }
          if (e.altKey && e.key === "ArrowRight" && n < count - 1) { e.preventDefault(); onMove(1); }
        }}>ฉาก {n + 1}{scene.title ? ` · ${scene.title}` : ""}</span>
    </div>
  );
}

/** Height of one row of the sound lane; sounds that overlap go on separate rows. */
const SOUND_ROW = 26;
const SOUND_MIN_PX = 40;

const LINE_ROW = 26;
const LINE_ROWS_MAX = 3;
const LINE_LABEL_PX = 84;
/** Seconds two lines may touch (their lengths are estimates) and still count as one after the other. */
const LINE_TOUCH = 0.15;
/** The widest a line's block gets to hold its words. */
const LINE_MAX_PX = 260;

/** Where a line's block ends on the film, in seconds: one that runs past its shot is drawn up to the shot's end. */
const lineEnd = (l: TimelineLine, shots: TimelineShot[]) => {
  const shot = shots[l.shot], end = l.clipStart + l.at + l.seconds;
  return shot ? Math.min(end, shot.start + shot.seconds) : end;
};

/**
 * Where each dialogue line goes. A line is often shorter than its words, so its block is
 * widened to hold them, up to the next line (`room`, in px). Lines share one row at any zoom, their words cut
 * short when there is no room; only lines spoken at the same time go on separate rows.
 */
function stackLines(lines: TimelineLine[], shots: TimelineShot[], zoom: number): { rows: number[]; room: number[]; count: number } {
  const starts = lines.map((l) => (l.clipStart + l.at) * zoom);
  const rows = lines.map(() => 0);
  const room = lines.map(() => Infinity);
  const last: number[] = []; // the line that ends each row
  lines.map((_, k) => k).sort((a, b) => starts[a] - starts[b] || a - b).forEach((k) => {
    const free = (row: number) => starts[k] - lineEnd(lines[last[row]], shots) * zoom;
    let row = last.findIndex((_, r) => free(r) >= -LINE_TOUCH * zoom);
    if (row < 0 && last.length < LINE_ROWS_MAX) row = last.length;
    // Every row is taken: use the one that leaves the earlier line the most room.
    if (row < 0) row = last.reduce((best, _, r) => (free(r) > free(best) ? r : best), 0);
    if (last[row] !== undefined) room[last[row]] = starts[k] - starts[last[row]];
    rows[k] = row;
    last[row] = k;
  });
  return { rows, room, count: Math.max(1, last.length) };
}

/** The zoom that shows the whole film in `room` pixels. */
const wholeZoom = (total: number, room: number) => clampZoom(Math.floor((room - 24) / Math.max(total + 4, 10)));

/** Reading a line's words is worth this much zoom; past it the film gets too long to overview. */
const READ_ZOOM_MAX = 40;

let measure: CanvasRenderingContext2D | null = null;
/** Pixels a line's label takes (the voice lane's font), as wide as its block can get. */
function labelWidth(l: TimelineLine): number {
  measure ??= document.createElement("canvas").getContext("2d");
  if (!measure) return LINE_LABEL_PX;
  measure.font = `600 10.5px ${getComputedStyle(document.body).fontFamily}`;
  return Math.min(LINE_MAX_PX, measure.measureText(`${l.speaker} ${l.text}`).width + 24);
}

/**
 * The default zoom: the lines stay on one row (unless they are spoken at the same time) and their
 * words mostly fit, but never smaller than the whole film in view.
 */
function readableZoom(lines: TimelineLine[], shots: TimelineShot[], total: number, room: number): number {
  const sorted = lines.map((l) => ({ l, start: l.clipStart + l.at })).sort((a, b) => a.start - b.start);
  let need = 0;
  sorted.forEach(({ l, start }, k) => {
    const next = sorted[k + 1]?.start ?? Infinity;
    const shot = shots[l.shot];
    if (next >= lineEnd(l, shots) - LINE_TOUCH && next > start && Number.isFinite(next)) need = Math.max(need, Math.ceil(LINE_LABEL_PX / (next - start)));
    const space = Math.min(next, shot ? shot.start + shot.seconds : Infinity) - start;
    if (space > 0.2) need = Math.max(need, Math.min(READ_ZOOM_MAX, Math.ceil(labelWidth(l) / space)));
  });
  return Math.max(wholeZoom(total, room), clampZoom(need));
}

/** The row of each sound: the first one where it does not touch an earlier sound. */
function stackSounds(sounds: TimelineSound[], total: number, zoom: number): { rows: number[]; count: number } {
  const ends: number[] = [];
  const rows = sounds.map(() => 0);
  sounds.map((snd, k) => ({ snd, k })).sort((a, b) => a.snd.start - b.snd.start || a.k - b.k).forEach(({ snd, k }) => {
    const end = snd.start + Math.max(SOUND_MIN_PX / zoom, Math.min(musicSpan(snd), total - snd.start));
    const row = ends.findIndex((e) => e <= snd.start + 0.001);
    rows[k] = row < 0 ? ends.length : row;
    ends[rows[k]] = end;
  });
  return { rows, count: Math.max(1, ends.length) };
}

type MusicPart = "body" | "in" | "out" | "fadeIn" | "fadeOut";

/**
 * The music, or a library sound, on the film. The body drags the song along the film; the left edge cuts the song's
 * head (the rest stays where it was, like a clip in an editor); the right edge cuts its length. The
 * two round handles set how long it fades in and out; the slopes show the fades.
 * The block shows the change live and saves once when the pointer is released.
 */
function MusicBlock({ music, noun = "เพลง", top, total, zoom, movable, busy, removing, onPlaced, onDragging, onOpen, onChange }: { music: TimelineMusic; noun?: string; /** Offset inside a lane with several rows. */ top?: number; /** A click without a drag. */ onOpen?: () => void; total: number; zoom: number; movable: boolean; /** Waiting for the server. */ busy?: boolean; removing?: boolean; /** Dropped so that it starts at this second of the film. */ onPlaced: (t: number) => void; onDragging: (on: boolean) => void; onChange: (patch: MusicPatch) => void }) {
  const [live, setLive] = useState<TimelineMusic | null>(null);
  const drag = useRef<{ x: number; part: MusicPart; moved: boolean } | null>(null);
  const m = live ?? music;
  const span = musicSpan(m);
  // Only the part over the film is shown; the rest would never play.
  const shown = Math.max(0.2, Math.min(span, Math.max(1, total - m.start)));
  const fades = musicFades(m, shown);
  const edit = (part: MusicPart, d: number): TimelineMusic => {
    if (part === "fadeIn" || part === "fadeOut") {
      // A fade never runs into the other one.
      const now = musicFades(music, shown);
      const other = part === "fadeIn" ? now.fadeOut : now.fadeIn;
      return { ...music, [part]: round(Math.min(Math.max(0, now[part] + (part === "fadeIn" ? d : -d)), MUSIC_FADE_MAX, Math.max(0, shown - other))) };
    }
    if (part === "body") return { ...music, start: round(Math.min(Math.max(0, music.start + d), Math.max(0, total - 1))) };
    const full = musicSpan(music);
    if (part === "in") {
      // Cut the head: the song's later part stays at the same film time.
      const room = Math.min(music.seconds - 0.5 - music.trimIn, (music.length || full) - 0.5);
      const step = round(Math.min(Math.max(d, -music.trimIn, -music.start), room));
      return { ...music, trimIn: round(music.trimIn + step), start: round(music.start + step), length: music.length ? round(music.length - step) : 0 };
    }
    const visible = Math.min(full, Math.max(1, total - music.start));
    const next = round(Math.min(Math.max(0.5, visible + d), music.seconds - music.trimIn));
    return { ...music, length: next >= music.seconds - music.trimIn - 0.05 ? 0 : next };
  };
  const down = (e: ReactPointerEvent, part: MusicPart) => {
    if (e.button !== 0 || !movable) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, part, moved: false };
  };
  const move = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.abs(e.clientX - d.x) < DRAG_PX) return;
    if (!d.moved) onDragging(true);
    d.moved = true;
    setLive(edit(d.part, (e.clientX - d.x) / zoom));
  };
  const up = (e: ReactPointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (!d.moved) { if (d.part === "body") onOpen?.(); return; }
    onDragging(false);
    const next = edit(d.part, (e.clientX - d.x) / zoom);
    setLive(null);
    const patch: MusicPatch = {};
    if (next.start !== music.start) patch.start = next.start;
    if (next.trimIn !== music.trimIn) patch.trimIn = next.trimIn;
    if (next.length !== music.length) patch.length = next.length;
    if (next.fadeIn != null && next.fadeIn !== music.fadeIn) patch.fadeIn = next.fadeIn;
    if (next.fadeOut != null && next.fadeOut !== music.fadeOut) patch.fadeOut = next.fadeOut;
    if (Object.keys(patch).length) onChange(patch);
    if (d.part === "body" && patch.start !== undefined) onPlaced(patch.start);
  };
  const cancel = () => { if (drag.current?.moved) onDragging(false); drag.current = null; setLive(null); };
  const edgeKeys = (e: ReactKeyboardEvent, part: "in" | "out") => {
    const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!dir || !movable) return;
    e.preventDefault();
    const next = edit(part, dir * (e.shiftKey ? 1 : 0.1));
    onChange(part === "in" ? { trimIn: next.trimIn, start: next.start, length: next.length } : { length: next.length });
  };
  const bodyKeys = (e: ReactKeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); onOpen?.(); return; }
    const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!dir || !movable) return;
    e.preventDefault();
    onChange({ start: edit("body", dir * (e.shiftKey ? 1 : 0.1)).start });
  };
  const fadeKeys = (e: ReactKeyboardEvent, part: "fadeIn" | "fadeOut") => {
    const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!dir || !movable) return;
    e.preventDefault();
    const value = edit(part, dir * (e.shiftKey ? 1 : 0.1))[part];
    if (value != null) onChange(part === "fadeIn" ? { fadeIn: value } : { fadeOut: value });
  };
  const fading = live && (live.fadeIn !== music.fadeIn || live.fadeOut !== music.fadeOut);
  const width = shown * zoom;
  // Clear of the edge that cuts the song, also when there is no fade.
  const knob = (part: "fadeIn" | "fadeOut") => Math.min(Math.max(fades[part] * zoom, 16), width / 2 - 6);
  const fadeKnob = (part: "fadeIn" | "fadeOut") => (
    <i className={x.tlFadeKnob} style={part === "fadeIn" ? { left: knob(part) } : { right: knob(part) }} role="slider" tabIndex={0}
      aria-label={part === "fadeIn" ? `Fade in ${noun} (วินาที)` : `Fade out ${noun} (วินาที)`} aria-valuemin={0} aria-valuemax={MUSIC_FADE_MAX} aria-valuenow={round(fades[part])}
      title={`${part === "fadeIn" ? "Fade in" : "Fade out"} ${fades[part].toFixed(1)} วิ — ลากเพื่อปรับ`}
      onPointerDown={(e) => down(e, part)} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onKeyDown={(e) => fadeKeys(e, part)} />
  );
  const info = `${m.name} · เริ่มที่ ${fmt(m.start)}${m.trimIn ? ` · ข้ามต้น ${m.trimIn.toFixed(1)} วิ` : ""} · ยาว ${span.toFixed(1)} วิ · fade in ${fades.fadeIn.toFixed(1)} วิ · fade out ${fades.fadeOut.toFixed(1)} วิ · ${Math.round(m.volume * 100)}%`;
  return (
    <span className={x.tlMusic} data-sound={onOpen ? true : undefined} data-movable={movable || undefined} data-removing={removing || undefined} data-dragging={live ? true : undefined} data-cut={m.trimIn > 0 || undefined}
      style={{ left: m.start * zoom, width: onOpen ? Math.max(SOUND_MIN_PX, width) : width, ...(top === undefined ? {} : { top, bottom: "auto", height: SOUND_ROW - 4 }) }}
      title={`${info}${movable ? " — ลากเพื่อย้าย · ลากขอบซ้าย/ขวาเพื่อตัดหัว/ความยาว · ลากจุดกลมเพื่อปรับ fade" : ""}${onOpen ? " · กดเพื่อตั้งค่า" : ""}`}
      onPointerDown={(e) => down(e, "body")} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel}>
      {movable && <i className={x.tlMusicEdge} data-side="in" role="slider" tabIndex={0} aria-label={`ตัดต้น${noun} (วินาที)`} aria-valuemin={0} aria-valuemax={Math.round(m.seconds)} aria-valuenow={m.trimIn}
        onPointerDown={(e) => down(e, "in")} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onKeyDown={(e) => edgeKeys(e, "in")} />}
      {fades.fadeIn > 0 && <i className={x.tlFade} data-side="in" style={{ width: fades.fadeIn * zoom }} aria-hidden />}
      {fades.fadeOut > 0 && <i className={x.tlFade} data-side="out" style={{ width: fades.fadeOut * zoom }} aria-hidden />}
      {movable && width >= 60 && <>{fadeKnob("fadeIn")}{fadeKnob("fadeOut")}</>}
      {onOpen ? (
        <span role="button" tabIndex={0} aria-label={`เสียง ${m.name} · Enter เพื่อตั้งค่า · ลูกศรซ้ายขวาเพื่อย้าย`} onKeyDown={bodyKeys}>{busy ? <LoaderCircle size={11} className={f.spin} aria-hidden /> : <Volume2 size={11} aria-hidden />} {removing ? "กำลังลบ…" : m.name}</span>
      ) : <>{busy ? <LoaderCircle size={11} className={f.spin} aria-hidden /> : <Music size={11} aria-hidden />} <span>{removing ? "กำลังลบ…" : m.name}</span></>} <small>{fading ? `in ${fades.fadeIn.toFixed(1)} · out ${fades.fadeOut.toFixed(1)} วิ` : live ? `${fmt(m.start)} · ${span.toFixed(1)} วิ` : `${Math.round(m.volume * 100)}%`}</small>
      {movable && <i className={x.tlMusicEdge} data-side="out" role="slider" tabIndex={0} aria-label={`ความยาว${noun} (วินาที)`} aria-valuemin={0.5} aria-valuemax={Math.round(m.seconds)} aria-valuenow={round(span)}
        onPointerDown={(e) => down(e, "out")} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onKeyDown={(e) => edgeKeys(e, "out")} />}
    </span>
  );
}

/**
 * A draggable (and arrow-key) handle at a shot's start or end. Every shot has them: the selected
 * shot's are always shown, the others appear under the pointer. While dragging, a bubble shows the cut.
 */
function TrimHandle({ side, left, value, max, zoom, selected, label, onChange }: { side: "in" | "out"; left: number; value: number; max: number; zoom: number; selected: boolean; label: string; onChange: (value: number) => void }) {
  const drag = useRef<{ x: number; value: number } | null>(null);
  const [active, setActive] = useState(false);
  // Moving right cuts more at the start and less at the end.
  const sign = side === "in" ? 1 : -1;
  const name = side === "in" ? "ตัดหัว" : "ตัดท้าย";
  return (
    <span className={x.tlHandle} data-side={side} data-selected={selected || undefined} data-active={active || undefined} style={{ left }} role="slider" tabIndex={selected ? 0 : -1}
      aria-label={`${name}${label} (วินาที)`} aria-valuemin={0} aria-valuemax={Math.max(0, max)} aria-valuenow={value}
      title={`${label} · ${name} ${value} วิ — ลากเพื่อปรับ (ลูกศรซ้าย/ขวา ทีละ 0.1 วิ, Shift ทีละ 0.5 วิ)`}
      onPointerDown={(e) => { if (e.button !== 0) return; e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, value }; setActive(true); }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (d) onChange(d.value + (sign * (e.clientX - d.x)) / zoom);
      }}
      onPointerUp={() => { drag.current = null; setActive(false); }}
      onPointerCancel={() => { drag.current = null; setActive(false); }}
      onKeyDown={(e) => {
        const dir = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
        if (!dir) return;
        e.preventDefault();
        onChange(value + sign * dir * (e.shiftKey ? 0.5 : 0.1));
      }}>
      {active && <b className={x.tlBubble}>{name} {value.toFixed(1)} วิ</b>}
    </span>
  );
}

/**
 * A dubbed line in the voice lane. Dragging moves it along its own clip (millisecond steps, the
 * whole line stays inside the clip); arrow keys nudge it by 10 ms, 100 ms with Shift. The move is
 * sent once, on release.
 */
function VoiceBlock({ line, row, room, zoom, selected, movable, onDragging, onSelect, onMove, onPlaced }: { line: TimelineLine; row: number; /** Pixels the block may take: until the next line in its row or the end of its shot. */ room: number; zoom: number; selected: boolean; movable: boolean; onDragging: (on: boolean) => void; onSelect: () => void; onMove: (at: number) => void; /** Dropped at this second of its clip. */ onPlaced: (at: number) => void }) {
  const [dx, setDx] = useState(0);
  const clamp = (at: number) => Math.round(Math.min(line.max, Math.max(0, at)) * 1000) / 1000;
  const at = clamp(line.at + dx);
  const handlers = useDragX(zoom, {
    move: (sec) => { if (!movable) return; if (dx === 0) onDragging(true); setDx(sec); },
    end: (sec, moved) => {
      setDx(0);
      onDragging(false);
      if (!moved) { onSelect(); return; }
      if (!movable) return;
      const next = clamp(line.at + sec);
      if (next !== line.at) { onMove(next); if (!line.planned) onPlaced(next); }
    },
  });
  const nudge = (e: ReactKeyboardEvent) => {
    if (!movable || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
    e.preventDefault();
    const step = e.shiftKey ? 0.1 : 0.01;
    const next = clamp(line.at + (e.key === "ArrowLeft" ? -step : step));
    if (next !== line.at) onMove(next);
  };
  const spoken = Math.max(6, Math.min(line.seconds * zoom, room > 0 ? Math.max(room, (line.seconds - LINE_TOUCH) * zoom - 3) : Infinity));
  const box = { left: (line.clipStart + at) * zoom, width: "max-content", minWidth: spoken, maxWidth: Math.max(spoken, Math.min(room, LINE_MAX_PX)), top: 3 + row * LINE_ROW, zIndex: selected ? 2 : 1 };
  const narrow = box.maxWidth < 30 || undefined;
  // The darker part is how long the line is spoken; the rest only makes room for its words.
  const words = <><i className={x.tlVoiceSpan} style={{ width: spoken }} aria-hidden /><span className={x.tlVoiceText}><b>{line.speaker}</b> {line.text}</span></>;
  // Spoken inside the video: only a mark of where it is said, nothing to press or move.
  if (line.fixed) {
    return <span className={x.tlVoice} data-fixed data-narrow={narrow} style={box} title={`${line.speaker}: ${line.text}\nเสียงพูดในวิดีโอ ประมาณวินาทีที่ ${at.toFixed(1)} ของคลิป · เปลี่ยนเวลาต้องสร้างวิดีโอใหม่`}>{words}</span>;
  }
  return (
    <button type="button" className={x.tlVoice} data-selected={selected || undefined} data-moving={dx !== 0 || undefined} data-planned={line.planned || undefined} data-narrow={narrow}
      style={box}
      title={`${line.speaker}: ${line.text}\n${line.planned ? (line.auto ? "เวลาพูดที่ระบบจะใช้ (ยังไม่ได้กำหนด)" : "เวลาพูดที่กำหนดไว้") + " · ยังไม่ได้สร้างเสียง\n" : ""}เริ่มวินาทีที่ ${at.toFixed(3)} ของคลิป · ลากหรือกดลูกศรซ้าย/ขวาเพื่อขยับทีละ 10 ms (Shift = 100 ms)`}
      aria-label={`บทพูด ${line.speaker} เริ่มวินาทีที่ ${at.toFixed(3)} ของคลิป`}
      {...handlers} onKeyDown={nudge}>
      {words}
      {dx !== 0 && <small className={x.tlVoiceAt}>{at.toFixed(3)} วิ</small>}
    </button>
  );
}
