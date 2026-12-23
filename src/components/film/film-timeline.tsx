"use client";
// The studio timeline, laid out in seconds like the AI editor: scenes, shot clips, sound effects and
// music. Clicking or dragging the ruler scrubs and the playhead follows playback. Shots and scenes
// reorder by dragging and "+" between them inserts a new one; every shot's edges trim its clip
// (later shots ripple), and the music moves along the film with edges that cut its head and its
// length. Ctrl/⌘ + wheel zooms; zoom and fit sit in the corner above the lane names.
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Blend, Link2, Maximize2, MessagesSquare, Minus, Music, Plus, Volume2 } from "lucide-react";
import { musicSpan } from "./music-preview";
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
  /** Sound effects the model adds; silent shots (with dubbed dialogue) get none. */
  audio: string; silent: boolean;
  /** The sound-library sound under the shot, from the shot's start; seconds is how long it plays. */
  sound: { name: string; seconds: number; volume: number } | null;
  /** The library sound is saving; an unsaved shot cannot take one yet. */
  soundBusy: boolean; soundReady: boolean;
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
}
export interface TimelineScene { start: number; seconds: number; title: string; first: number; targeted: boolean }

const LANES = [["scene", "ฉาก"], ["video", "วิดีโอ"], ["voice", "เสียงพากย์"], ["audio", "เสียงประกอบ"], ["sound", "เสียงจากคลัง"], ["music", "เพลง"]] as const;
const ZOOM_MIN = 8;
const ZOOM_MAX = 64;
const clampZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(z)));
const round = (n: number) => Math.round(n * 10) / 10;
const fmt = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
const DRAG_PX = 5;

type Drag = { kind: "shot" | "scene" | "music" | "line"; index: number; dx: number };

/** The music as the timeline edits it: where it starts on the film, its trimmed head and its length (0 = to the end). */
export interface TimelineMusic { name: string; seconds: number; volume: number; start: number; trimIn: number; length: number }
export type MusicPatch = Partial<Pick<TimelineMusic, "start" | "trimIn" | "length">>;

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

export function FilmTimeline({ shots, scenes, lines = [], onMoveLine, total, sel, time, zoom, playing, canAdd, music, musicMovable, musicBusy, musicTools, help, onSound, onSelect, onSelectScene, onSeek, onInsertShot, onInsertScene, onAddMusic, onTrim, onMoveShot, onMoveScene, onRemoveShot, onMusic, onZoom }: {
  shots: TimelineShot[]; scenes: TimelineScene[]; total: number; sel: number; time: number;
  /** Generated dialogue lines; dragging one moves it inside its clip without a new video. */
  lines?: TimelineLine[];
  /** Saves a moved line: its new start in seconds from the clip start. */
  onMoveLine?: (shot: number, line: number, at: number, planned: boolean) => void;
  /** Pixels per second. */
  zoom: number; playing: boolean; canAdd: boolean;
  music: TimelineMusic | null;
  musicMovable: boolean;
  /** The music is uploading or saving. */
  musicBusy: boolean;
  /** Music settings shown in the music lane's name cell, and a help tip for the corner. */
  musicTools?: ReactNode;
  help?: ReactNode;
  /** Adds, changes or removes the library sound under shot `i`. */
  onSound: (i: number) => void;
  onSelect: (i: number) => void; onSeek: (t: number) => void;
  /** A click on a scene's label: selects the whole scene. */
  onSelectScene?: (n: number) => void;
  /** Inserts a shot before shot index `at` (shots.length = at the end), in the previous shot's scene. */
  onInsertShot: (at: number) => void;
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

  // Fit the whole film on first show, so every shot is visible without zooming.
  const fitted = useRef(false);
  useEffect(() => {
    const el = scroller.current;
    if (fitted.current || !el || total <= 0) return;
    fitted.current = true;
    zoomRef.current.onZoom(clampZoom(Math.floor((el.clientWidth - 24) / Math.max(total + 4, 10))));
  }, [total]);
  // The zoom that shows the whole film.
  const fit = () => {
    const el = scroller.current;
    if (!el || total <= 0) return;
    onZoom(clampZoom(Math.floor((el.clientWidth - 24) / Math.max(total + 4, 10))));
    el.scrollLeft = 0;
  };
  // Buttons zoom around the playhead so it stays where the user is looking.
  const zoomBy = (factor: number) => {
    const el = scroller.current;
    const next = clampZoom(zoom * factor);
    if (next === zoom) return;
    const px = el ? time * zoom - el.scrollLeft : 0;
    onZoom(next);
    if (el) requestAnimationFrame(() => { el.scrollLeft = Math.max(0, time * next - px); });
  };

  // Keep the playhead in view while playing.
  useEffect(() => {
    const el = scroller.current;
    if (!el || !playing) return;
    const at = time * zoom;
    if (at < el.scrollLeft + 24 || at > el.scrollLeft + el.clientWidth - 48) el.scrollLeft = Math.max(0, at - 48);
  }, [time, zoom, playing]);

  const seekAt = (clientX: number) => {
    const el = scroller.current;
    if (!el) return;
    const left = el.getBoundingClientRect().left - el.scrollLeft;
    onSeek(Math.min(total, Math.max(0, (clientX - left) / zoom)));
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
  const marker = drag?.kind === "shot" && shotTo !== drag.index ? dropAt(shots, drag.index, shotTo)
    : drag?.kind === "scene" && sceneTo !== drag.index ? dropAt(scenes, drag.index, sceneTo) : null;

  return (
    <div className={x.tl} data-film-timeline data-dragging={drag ? drag.kind : undefined}>
      <div className={x.tlHeads}>
        <span data-lane="ruler" className={x.tlCorner} role="toolbar" aria-label="ซูม timeline">
          <button type="button" aria-label="ซูมออก" title="ซูมออก (Ctrl/⌘ + ล้อเมาส์)" disabled={zoom <= ZOOM_MIN} onClick={() => zoomBy(1 / 1.4)}><Minus size={13} aria-hidden /></button>
          <button type="button" aria-label="ซูมเข้า" title="ซูมเข้า (Ctrl/⌘ + ล้อเมาส์)" disabled={zoom >= ZOOM_MAX} onClick={() => zoomBy(1.4)}><Plus size={13} aria-hidden /></button>
          <button type="button" aria-label="พอดีจอ" title="พอดีจอ · เห็นทั้งเรื่อง" onClick={fit}><Maximize2 size={12} aria-hidden /></button>
          {help}
        </span>
        {LANES.map(([id, label]) => (
          <span key={id} data-lane={id}>{label}{id === "music" && musicTools}</span>
        ))}
      </div>
      <div className={x.tlScroll} ref={scroller}>
        <div className={x.tlCanvas} style={{ width }}>
          <div className={x.tlLane} data-lane="ruler" role="slider"
            onPointerDown={(e) => { if (e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); scrubbing.current = true; seekAt(e.clientX); }}
            onPointerMove={(e) => { if (scrubbing.current) seekAt(e.clientX); }}
            onPointerUp={() => { scrubbing.current = false; }}
            onPointerCancel={() => { scrubbing.current = false; }} aria-label="ตำแหน่งเล่น" aria-valuemin={0} aria-valuemax={Math.round(total)} aria-valuenow={Math.round(time)} aria-valuetext={`${fmt(time)} จาก ${fmt(total)}`} tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") { e.preventDefault(); onSeek(Math.min(total, time + 1)); }
              if (e.key === "ArrowLeft") { e.preventDefault(); onSeek(Math.max(0, time - 1)); }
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
              <TrimHandle key={`${sh.key}-${side}`} side={side} zoom={zoom} selected={k === sel} left={(side === "in" ? sh.start : sh.start + sh.seconds) * zoom}
                value={side === "in" ? sh.trimIn : sh.trimOut} max={sh.full - 1 - (side === "in" ? sh.trimOut : sh.trimIn)}
                label={`ฉาก ${sh.scene + 1} · ช็อต ${sh.no}`}
                onChange={(v) => setTrim(k, side, v)} />
            )))}
            {!drag && shots.slice(1).map((sh, k) => (
              <InsertButton key={sh.key} left={sh.start * zoom} disabled={!canAdd} label={`แทรกช็อตก่อนฉาก ${sh.scene + 1} · ช็อต ${sh.no}`} onClick={() => onInsertShot(k + 1)} />
            ))}
            <button type="button" className={x.tlAddScene} style={{ left: total * zoom + 6 }} disabled={!canAdd} onClick={() => onInsertShot(shots.length)}><Plus size={13} /> ช็อต</button>
          </div>

          <div className={x.tlLane} data-lane="voice">
            {lines.map((l) => (
              <VoiceBlock key={l.key} line={l} zoom={zoom} selected={l.shot === sel} movable={!!onMoveLine}
                onDragging={(on) => setDrag(on ? { kind: "line", index: 0, dx: 0 } : null)}
                onSelect={() => onSelect(l.shot)}
                onMove={(at) => onMoveLine?.(l.shot, l.line, at, !!l.planned)} />
            ))}
          </div>

          <div className={x.tlLane} data-lane="audio">
            {shots.map((sh, k) => (sh.audio || sh.silent) && (
              <button key={sh.key} type="button" className={x.tlAudio} data-silent={sh.silent || undefined} style={{ left: sh.start * zoom, width: sh.seconds * zoom }} title={sh.silent ? "ช็อตที่มีบทพูดไม่มีเสียงประกอบจากโมเดล" : `${sh.audio} — เสียงประกอบอยู่ในวิดีโอ ย้ายตามช็อต`} onClick={() => onSelect(k)}>
                {sh.silent ? "ไม่มีเสียงประกอบ (มีบทพูด)" : sh.audio}
              </button>
            ))}
          </div>

          <div className={x.tlLane} data-lane="sound">
            {shots.map((sh, k) => {
              const where = `ฉาก ${sh.scene + 1} · ช็อต ${sh.no}`;
              const left = sh.start * zoom;
              const width = sh.seconds * zoom;
              if (sh.sound) return (
                <button key={sh.key} type="button" className={x.tlSound} disabled={sh.soundBusy} style={{ left, width: Math.max(18, sh.sound.seconds * zoom) }}
                  aria-label={`เสียงจากคลัง ${where}: ${sh.sound.name}`} title={`${sh.sound.name} · ${round(sh.sound.seconds)} วิ · ${Math.round(sh.sound.volume * 100)}% — กดเพื่อปรับเสียง เปลี่ยน หรือลบ`} onClick={() => onSound(k)}>
                  <Volume2 size={11} aria-hidden /> <span>{sh.sound.name}</span>
                </button>
              );
              return (
                <button key={sh.key} type="button" className={x.tlSoundAdd} disabled={sh.soundBusy || !sh.soundReady} style={{ left: left + 2, width: Math.max(16, width - 4) }}
                  aria-label={`เพิ่มเสียงจากคลังใต้ ${where}`} title={sh.soundReady ? `เพิ่มเสียงจากคลังใต้ ${where}` : "บันทึกช็อตก่อน จึงใส่เสียงจากคลังได้"} onClick={() => onSound(k)}>
                  <Plus size={12} aria-hidden />{width >= 80 && <span>{sh.soundBusy ? "กำลังบันทึก…" : "เสียง"}</span>}
                </button>
              );
            })}
          </div>

          <div className={x.tlLane} data-lane="music">
            {music ? (
              <MusicBlock music={music} total={total} zoom={zoom} movable={musicMovable}
                onDragging={(on) => setDrag(on ? { kind: "music", index: 0, dx: 0 } : null)}
                onChange={onMusic} />
            ) : (
              <button type="button" className={x.tlAddMusic} disabled={musicBusy} title="เพลงประกอบทั้งเรื่อง (MP3, WAV, M4A ไม่เกิน 30 MB)" onClick={onAddMusic}>
                <Plus size={12} aria-hidden /> {musicBusy ? "กำลังอัปโหลด…" : "เพลง"}
              </button>
            )}
          </div>

          {marker !== null && <div className={x.tlDrop} style={{ left: marker * zoom }} aria-hidden />}
          <div className={x.tlPlayhead} style={{ left: time * zoom }} aria-hidden />
        </div>
      </div>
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

function ShotBlock({ k, shot, zoom, selected, count, dx, onDrag, onDrop, onClick, onMove, onRemove }: BlockDrag & { k: number; shot: TimelineShot; zoom: number; selected: boolean; count: number; onClick: () => void; onMove: (d: -1 | 1) => void; onRemove?: () => void }) {
  const handlers = useDragX(zoom, { move: onDrag, end: (d, moved) => (moved ? onDrop(d) : onClick()) });
  const width = shot.seconds * zoom;
  return (
    <>
      {shot.blend && !dx && <span className={x.tlJoint} style={{ left: shot.start * zoom }} title={`รอยต่อ: ${shot.blend}`}><Blend size={10} aria-hidden /></span>}
      {shot.continues && !shot.blend && !dx && <span className={x.tlJoint} style={{ left: shot.start * zoom }} title="ต่อเนื่องจากเฟรมสุดท้ายของช็อตก่อนหน้า"><Link2 size={10} aria-hidden /></span>}
      <button type="button" role="tab" aria-selected={selected} aria-label={`${shot.label} · ลากเพื่อย้าย หรือ Alt+ลูกศรซ้ายขวา · Delete เพื่อลบ`} className={x.tlShot} data-state={shot.state} data-target={shot.targeted || undefined} data-dragging={dx ? true : undefined}
        style={{ left: shot.start * zoom, width: shot.seconds * zoom, transform: dx ? `translateX(${dx * zoom}px)` : undefined }}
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
          return at > 0.2 && at < shot.seconds - 0.2 ? <i key={c} className={x.tlCut} style={{ left: at * zoom }} aria-hidden /> : null;
        })}
        {shot.targeted && <span className={x.tlTarget} title="แชตจะแก้ช็อตนี้"><MessagesSquare size={10} aria-hidden />{width >= 90 ? " แชต" : ""}</span>}
        <span className={x.tlShotText}><b title={`ฉาก ${shot.scene + 1} · ช็อต ${shot.no}`}>{width >= 120 ? `ฉาก ${shot.scene + 1} · ช็อต ${shot.no}` : `${shot.scene + 1}.${shot.no}`}</b> {round(shot.seconds)} วิ{shot.cuts > 1 && width >= 170 ? ` · ${shot.cuts} คัต` : ""}</span>
        <i className={x.dot} data-state={shot.state} />
      </button>
    </>
  );
}

function SceneBlock({ n, scene, zoom, current, count, dx, onDrag, onDrop, onClick, onMove }: BlockDrag & { n: number; scene: TimelineScene; zoom: number; current: boolean; count: number; onClick: () => void; onMove: (d: -1 | 1) => void }) {
  const handlers = useDragX(zoom, { move: onDrag, end: (d, moved) => (moved ? onDrop(d) : onClick()) });
  return (
    <div className={x.tlScene} style={{ left: scene.start * zoom, width: scene.seconds * zoom, transform: dx ? `translateX(${dx * zoom}px)` : undefined }} data-current={current || undefined} data-target={scene.targeted || undefined} data-dragging={dx ? true : undefined}>
      <span role="button" tabIndex={0} aria-label={`ฉาก ${n + 1} · คลิกเพื่อแก้ทั้งฉากในแชต · ลากเพื่อย้ายทั้งฉาก หรือ Alt+ลูกศรซ้ายขวา`} title="คลิกเพื่อแก้ทั้งฉากในแชต · ลากเพื่อย้าย" {...handlers}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); }
          if (e.altKey && e.key === "ArrowLeft" && n > 0) { e.preventDefault(); onMove(-1); }
          if (e.altKey && e.key === "ArrowRight" && n < count - 1) { e.preventDefault(); onMove(1); }
        }}>ฉาก {n + 1}{scene.title ? ` · ${scene.title}` : ""}</span>
    </div>
  );
}

/**
 * The music on the film. The body drags the song along the film; the left edge cuts the song's
 * head (the rest stays where it was, like a clip in an editor); the right edge cuts its length.
 * The block shows the change live and saves once when the pointer is released.
 */
function MusicBlock({ music, total, zoom, movable, onDragging, onChange }: { music: TimelineMusic; total: number; zoom: number; movable: boolean; onDragging: (on: boolean) => void; onChange: (patch: MusicPatch) => void }) {
  const [live, setLive] = useState<TimelineMusic | null>(null);
  const drag = useRef<{ x: number; part: "body" | "in" | "out"; moved: boolean } | null>(null);
  const m = live ?? music;
  const span = musicSpan(m);
  // Only the part over the film is shown; the rest would never play.
  const shown = Math.max(0.5, Math.min(span, Math.max(1, total - m.start)));
  const edit = (part: "body" | "in" | "out", d: number): TimelineMusic => {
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
  const down = (e: ReactPointerEvent, part: "body" | "in" | "out") => {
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
    if (!d?.moved) return;
    onDragging(false);
    const next = edit(d.part, (e.clientX - d.x) / zoom);
    setLive(null);
    const patch: MusicPatch = {};
    if (next.start !== music.start) patch.start = next.start;
    if (next.trimIn !== music.trimIn) patch.trimIn = next.trimIn;
    if (next.length !== music.length) patch.length = next.length;
    if (Object.keys(patch).length) onChange(patch);
  };
  const cancel = () => { if (drag.current?.moved) onDragging(false); drag.current = null; setLive(null); };
  const edgeKeys = (e: ReactKeyboardEvent, part: "in" | "out") => {
    const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!dir || !movable) return;
    e.preventDefault();
    const next = edit(part, dir * (e.shiftKey ? 1 : 0.1));
    onChange(part === "in" ? { trimIn: next.trimIn, start: next.start, length: next.length } : { length: next.length });
  };
  const info = `${m.name} · เริ่มที่ ${fmt(m.start)}${m.trimIn ? ` · ข้ามต้นเพลง ${m.trimIn.toFixed(1)} วิ` : ""} · ยาว ${span.toFixed(1)} วิ · ${Math.round(m.volume * 100)}%`;
  return (
    <span className={x.tlMusic} data-movable={movable || undefined} data-dragging={live ? true : undefined} data-cut={m.trimIn > 0 || undefined}
      style={{ left: m.start * zoom, width: shown * zoom }}
      title={`${info}${movable ? " — ลากเพื่อย้าย · ลากขอบซ้าย/ขวาเพื่อตัดหัว/ความยาว" : ""}`}
      onPointerDown={(e) => down(e, "body")} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel}>
      {movable && <i className={x.tlMusicEdge} data-side="in" role="slider" tabIndex={0} aria-label="ตัดต้นเพลง (วินาที)" aria-valuemin={0} aria-valuemax={Math.round(m.seconds)} aria-valuenow={m.trimIn}
        onPointerDown={(e) => down(e, "in")} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onKeyDown={(e) => edgeKeys(e, "in")} />}
      <Music size={11} aria-hidden /> <span>{m.name}</span> <small>{live ? `${fmt(m.start)} · ${span.toFixed(1)} วิ` : `${Math.round(m.volume * 100)}%`}</small>
      {movable && <i className={x.tlMusicEdge} data-side="out" role="slider" tabIndex={0} aria-label="ความยาวเพลง (วินาที)" aria-valuemin={0.5} aria-valuemax={Math.round(m.seconds)} aria-valuenow={round(span)}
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
function VoiceBlock({ line, zoom, selected, movable, onDragging, onSelect, onMove }: { line: TimelineLine; zoom: number; selected: boolean; movable: boolean; onDragging: (on: boolean) => void; onSelect: () => void; onMove: (at: number) => void }) {
  const [dx, setDx] = useState(0);
  const clamp = (at: number) => Math.round(Math.min(line.max, Math.max(0, at)) * 1000) / 1000;
  const at = clamp(line.at + dx);
  const handlers = useDragX(zoom, {
    start: () => movable,
    move: (sec) => { if (dx === 0) onDragging(true); setDx(sec); },
    end: (sec, moved) => {
      setDx(0);
      onDragging(false);
      if (!moved) { onSelect(); return; }
      const next = clamp(line.at + sec);
      if (next !== line.at) onMove(next);
    },
  });
  const nudge = (e: ReactKeyboardEvent) => {
    if (!movable || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
    e.preventDefault();
    const step = e.shiftKey ? 0.1 : 0.01;
    const next = clamp(line.at + (e.key === "ArrowLeft" ? -step : step));
    if (next !== line.at) onMove(next);
  };
  return (
    <button type="button" className={x.tlVoice} data-selected={selected || undefined} data-moving={dx !== 0 || undefined} data-planned={line.planned || undefined}
      style={{ left: (line.clipStart + at) * zoom, width: Math.max(6, line.seconds * zoom) }}
      title={`${line.speaker}: ${line.text}\n${line.planned ? (line.auto ? "เวลาพูดที่ระบบจะใช้ (ยังไม่ได้กำหนด)" : "เวลาพูดที่กำหนดไว้") + " · ยังไม่ได้สร้างเสียง\n" : ""}เริ่มวินาทีที่ ${at.toFixed(3)} ของคลิป · ลากหรือกดลูกศรซ้าย/ขวาเพื่อขยับทีละ 10 ms (Shift = 100 ms)`}
      aria-label={`เสียงพากย์ ${line.speaker} เริ่มวินาทีที่ ${at.toFixed(3)} ของคลิป`}
      {...handlers} onKeyDown={nudge}>
      <b>{line.speaker}</b> {line.text}
      {dx !== 0 && <small className={x.tlVoiceAt}>{at.toFixed(3)} วิ</small>}
    </button>
  );
}
