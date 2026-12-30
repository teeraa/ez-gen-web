"use client";
// ภาพยนตร์ — one episode, wired to the film API. Left: chat with the planning assistant (story,
// elements and shots, or one shot). Right: three steps — story, elements (image + voice), studio
// (scenes and shots with per-shot reference-to-video, then the whole film).
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { PageCrumbs } from "@/components/shell/page-crumbs";
import { useCompactRail } from "@/components/shell/shell-frame";
import {
  AlertCircle, ArrowLeft, ArrowUp, Camera, Check, ChevronLeft, ChevronRight, Clapperboard, Clock, Download, Film, HelpCircle, Link2, LoaderCircle, MapPin,
  FileText, MessagesSquare, Mic, Package, PanelLeftClose, Pause, Pencil, Play, Plus, RefreshCw, Save, Scissors, Settings2, Sparkles, Trash2, Users, Wand2, X,
} from "lucide-react";
import { ShotArt } from "@/components/director/shot-art";
import { useConfirm } from "@/components/director/use-confirm";
import { CreateModal } from "@/components/director/modal";
import { createClock, useClock, type FilmClock } from "./film-clock";
import { Fold } from "./fold";
import { FilmPlayer } from "./film-player";
import { PlayerFullscreen } from "./player-fullscreen";
import { FilmTimeline, type MusicPatch, type ShotState } from "./film-timeline";
import { ElementEditor, type ElementEditorTarget } from "./element-editor";
import { FilmExportPanel } from "./film-export-panel";
import { FilmSteps, NextStep, stepBlockers, type FilmStep } from "./film-steps";
import { StoryPanel } from "./story-panel";
import { OutlineCard } from "./outline-card";
import { FilmSkillPicker } from "./film-skill-picker";
import { MentionTextarea } from "./mention-textarea";
import { MusicPreview, musicFades, musicSpan } from "./music-preview";
import { MusicBar } from "./music-bar";
import { BlendPicker, BLEND_OPTIONS, type BlendOption } from "./blend-picker";
import { SoundEditor } from "./sound-editor";
import { SoundPicker } from "./sound-picker";
import { DialoguePreview, type PlacedLine } from "./dialogue-preview";
import { characterVoiceLabel } from "@/lib/voice-api";
import { definiteRejection, finishSubmission, prepareSubmission } from "@/lib/director-submission";
import {
  FilmError, KIND_LABEL, STYLE_LABEL, SPEECH_MODE_KEY, clock, lineSchedule, filmCutSpans, filmSplitShot, filmAddCut, filmRemoveCut, filmCutTimes, filmHardCuts, dialogueBudget, dialogueChars, dialogueProblem, filmApi, filmErrorMessage, LINE_EMOTIONS, missingElements, positionLabel, POSITION_PATTERN, ELEMENT_EDIT_PATTERN, ELEMENT_CHANGE_PATTERN, THIS_POSITION_PATTERN, promptSeconds, WHOLE_EPISODE_PATTERN, shotLength, toDraft, videoCost, voiceCost,
  FILM_BLEND_DEFAULT_SECONDS, FILM_BLEND_MAX_SECONDS, FILM_BLEND_MIN_SECONDS, filmBlendLabel, FILM_SOUNDS_MAX, shotBlends, shotStarts,
  type ElementKind, type FilmElement, type FilmEpisode, type FilmPending, type PlanScope, type ShotDraft, type SpeechMode, type VideoKind,
} from "@/lib/film-api";
import { watchFilmEpisode } from "@/lib/film-events";
import { DIRECTIONS_LANG_KEY, directionLimits, directionTexts, mapDirections, needsEnglish, type DirectionsLang } from "@/lib/film-thai";
import f from "./film.module.css";
import x from "./film-work.module.css";

const LENGTHS = [30, 60, 120, 180];

const KIND_ICON = { character: Users, location: MapPin, prop: Package } as const;
const SECONDS_MIN = 4;
// The longest shot any model makes (Seedance 2.5); the chosen model's own range is shown and checked.
const SECONDS_MAX = 30;
const active = (s: string | undefined) => s === "queued" || s === "processing";
// Video edit keeps the clip's motion: an instruction about movement or fighting rarely lands, so
// the edit box points to rewriting the shot's action and making a new clip instead.
const MOTION_EDIT = /ฟัน|ท่า(?:ทาง|ต่อสู้)?|ต่อสู้|ปะทะ|กระทบ|ชก|ต่อย|เตะ|ถีบ|วิ่ง|กระโดด|เคลื่อนไหว|ขยับ|หลบ|ป้องกัน|บล็อก|โจมตี|แทง|ฟาด|ล้ม|strike|swing|slash|hit|punch|kick|fight|block|clash|dodge|jump|run|move/i;
const blankShot = (first: boolean): ShotDraft => ({ seconds: 5, transition: first ? "cut" : "cut", characterIds: [], locationId: "", propIds: [], action: "", camera: "", blocking: "", dialogue: [], audio: "" });

const MAX_CHARACTERS = 10;
// Reference images a video model takes per clip (a shot's characters, location and props):
// Seedance 2.5 takes 30, 2.5 flash 10, the 2.0 series 9.
const modelRefLimit = (modelId: string) => (modelId.includes("2-5-flash") ? 10 : modelId.includes("2-5") ? 30 : 9);
const refCount = (s: Pick<ShotDraft, "characterIds" | "propIds" | "locationId">) => s.characterIds.length + s.propIds.length + (s.locationId ? 1 : 0);

/** The play time as text; it renders once a second on its own, not the studio with it. */
function PlayTime({ playhead }: { playhead: FilmClock }) {
  return <>{clock(useClock(playhead, 1))}</>;
}

export function FilmWorkspace({ seriesId, episodeId }: { seriesId: string; episodeId: string }) {
  const [ep, setEp] = useState<FilmEpisode | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [reload, setReload] = useState(0);
  // The change stream is delivering.
  const [live, setLive] = useState(false);
  const [tab, setTab] = useState<FilmStep>("elements");
  const [drafts, setDrafts] = useState<ShotDraft[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string[]>([]);
  const [subtitles, setSubtitles] = useState(false);
  const [editor, setEditor] = useState<ElementEditorTarget | null>(null);
  const [log, setLog] = useState<string[]>([]);
  // Activity notes stay one line in the chat: the latest, with the earlier ones folded under it.
  const [logOpen, setLogOpen] = useState(false);
  // Shot directions are stored and sent to the video model in English; "th" shows them in Thai.
  const [lang, setLang] = useState<DirectionsLang>("th");
  // English direction -> its Thai rendering (or the Thai the user typed for it).
  const [thai, setThai] = useState<Record<string, string>>({});
  const [translating, setTranslating] = useState(false);
  const [translateFailed, setTranslateFailed] = useState(false);
  const asked = useRef(new Set<string>());
  const [model, setModel] = useState("");
  const [prompt, setPrompt] = useState("");
  // Transition panel: the join into the selected shot, or the episode default.
  const [blendScope, setBlendScope] = useState<"shot" | "all">("shot");
  // The library-sound dialog: a sound's settings, or a new sound for the second `at` of the film.
  const [soundDialog, setSoundDialog] = useState<{ id: string } | { at: number } | null>(null);
  // ↑/↓ in the chat box walks the messages sent before; null = editing a fresh message (kept in draft).
  const [history, setHistory] = useState<{ index: number; draft: string } | null>(null);
  // The shot picked for a chat edit; it is dropped from use once that shot no longer exists.
  const [targetId, setTarget] = useState<string | null>(null);
  // Whether a chat edit of the selected shot covers the shot or its whole scene.
  const [scope, setScope] = useState<PlanScope>("shot");
  const [sel, setSel] = useState(0);
  // Which part of the selected shot the studio inspector shows.
  const [inspTab, setInspTab] = useState<"shot" | "cast">("shot");
  // Shot details open as a sidebar beside the clip (a click on a shot, the shot-bar buttons, or
  // adding a shot); the timeline keeps its full width, so it never jumps under the pointer.
  const [detailsOpen, showDetails] = useState(false);
  useCompactRail();
  /** How a shot opened before the timeline's join button made it continue the previous one. */
  const openedAs = useRef(new Map<string, ShotDraft["transition"]>());
  // Sidebar sections the user opened or closed; the long directions start closed.
  const [folds, setFolds] = useState<Record<string, boolean>>({ what: false });
  const fold = (id: string) => ({ open: folds[id] ?? true, onToggle: () => setFolds((m) => ({ ...m, [id]: !(m[id] ?? true) })) });
  // Opens the sidebar ready to type in: after adding a shot, or on a field that must be filled.
  const openToType = (part: "shot" | "cast") => {
    setInspTab(part);
    setFolds((m) => ({ ...m, what: true, lines: true }));
    showDetails(true);
    window.setTimeout(() => drawerRef.current?.querySelector<HTMLElement>("section:not([hidden]) textarea:not([disabled])")?.focus(), 40);
  };
  const drawerRef = useRef<HTMLElement>(null);
  // Edit mode: the instruction being typed for a shot's clip, and its popover.
  const [editDraft, setEditDraft] = useState<{ shot: string; text: string }>({ shot: "", text: "" });
  const editPop = useRef<HTMLDetailsElement>(null);
  // An edit runs in the background: say in the chat log when it finishes, either way.
  const editRuns = useRef(new Map<string, string>());
  useEffect(() => {
    if (!ep) return;
    const seen = editRuns.current;
    ep.shots.forEach((s, i) => {
      const v = s.video;
      if (!s.id) return;
      const was = seen.get(s.id);
      if (v?.mode === "edit" && active(v.status)) { seen.set(s.id, v.edit || was || ""); return; }
      if (was === undefined) return;
      seen.delete(s.id);
      const where = positionLabel(ep.shots, i);
      if (v?.editFailed) { note(`แก้ไขคลิป ${where} ไม่สำเร็จ · ใช้คลิปเดิม คืนแต้มแล้ว · ${v.editFailed}`); setNotice(`แก้ไขคลิป ${where} ไม่สำเร็จ: ${v.editFailed}`); }
      else if (v?.status === "succeeded") { const what = v.edit || was; note(`แก้ไขคลิป ${where} สำเร็จ${what ? ` · “${what}”` : ""}`); }
      else if (v?.status === "failed") note(`แก้ไขคลิป ${where} ไม่สำเร็จ${v.failureMessage ? ` · ${v.failureMessage}` : ""}`);
    });
  }, [ep]);
  // Studio playback: the playhead in seconds from the film start, and jumps inside the current clip.
  const [playing, setPlaying] = useState(false);
  const [playhead] = useState(createClock);
  const [seek, setSeek] = useState({ token: 0, at: 0 });
  const [zoom, setZoom] = useState(24);
  const [exportOpen, setExportOpen] = useState(false);
  // Music volume while the slider moves; saved when it is released.
  const [musicVolume, setMusicVolume] = useState<number | null>(null);
  // What is waiting for the server right now, shown on the item itself.
  const [addingSoundAt, setAddingSoundAt] = useState<number | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const musicInput = useRef<HTMLInputElement>(null);
  // window.confirm is silently suppressed in some embedded browsers (e.g. the Claude browser pane).
  const [confirm, confirmDialog] = useConfirm();
  const [quality, setQuality] = useState<"draft" | "full">("draft");
  // "native" (default): the video model speaks from each character's voice sample. "dub"
  // (experimental, opt-in): the bound voices speak the exact Thai lines first, the video is made to
  // them (audio reference + per-line timing) without speech of its own, and the lines stay a
  // separate track that can be moved or re-voiced without a new video.
  // Native speech is the default every time the studio opens: the dub mode is an experiment chosen
  // per visit, never remembered (a remembered "dub" silently made every later shot a dub).
  const [speech, setSpeech] = useState<SpeechMode>("native");
  useEffect(() => {
    try { localStorage.removeItem(SPEECH_MODE_KEY); } catch { /* storage unavailable */ }
  }, []);
  const [length, setLength] = useState(0);
  // The typed length a chip was clicked over: that chip wins until the typed length changes.
  const [lengthFor, setLengthFor] = useState<number | null>(null);
  const tabChosen = useRef(false);
  const threadRef = useRef<HTMLDivElement>(null);

  // The request in flight, and whether the server reported a change meanwhile: loads queue up
  // instead of cutting each other off, or steady changes could keep any of them from finishing.
  const loading = useRef<AbortController | null>(null);
  const changed = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    loading.current = controller;
    changed.current = false;
    void filmApi.episode(episodeId, controller.signal)
      .then((value) => {
        setEp(value);
        setLoadError(null);
        if (!tabChosen.current) {
          tabChosen.current = true;
          setTab(value.shots.length > 0 ? "studio" : value.elements.length > 0 ? "elements" : "story");
        }
      })
      .catch((cause) => { if (!controller.signal.aborted) setLoadError(cause); })
      .finally(() => {
        if (loading.current !== controller) return;
        loading.current = null;
        if (changed.current) setReload((n) => n + 1);
      });
    return () => controller.abort();
  }, [episodeId, reload]);

  // While something is being made the server says when it changed; polling is the backup, slow
  // while that stream works and as before when it does not.
  const planning = !!ep?.plan && active(ep.plan.status);
  const working = !!ep && (planning || ep.elements.some((e) => active(e.imageStatus)) || ep.shots.some((s) => active(s.video?.status) || s.video?.voice === "updating") || active(ep.export?.status));
  const messageCount = ep?.messages.length ?? 0;
  useEffect(() => {
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: "smooth" });
  }, [messageCount, planning]);
  useEffect(() => {
    if (!working) return;
    return watchFilmEpisode(episodeId, {
      onLive: setLive,
      onChange: () => { if (loading.current) changed.current = true; else setReload((n) => n + 1); },
    });
  }, [working, episodeId]);
  useEffect(() => {
    if (!working) return;
    const t = setTimeout(() => setReload((n) => n + 1), live ? 30000 : 4000);
    return () => clearTimeout(t);
  }, [working, reload, live]);

  const note = (text: string) => setLog((l) => (l[l.length - 1] === text ? l : [...l.slice(-19), text]));
  // A new reply in the thread replaces the notes that led to it.
  useEffect(() => {
    setLog([]);
    setLogOpen(false);
  }, [messageCount]);
  useEffect(() => {
    try { if (localStorage.getItem(DIRECTIONS_LANG_KEY) === "en") setLang("en"); } catch { /* storage unavailable */ }
  }, []);
  const chooseLang = (l: DirectionsLang) => {
    setLang(l);
    try { localStorage.setItem(DIRECTIONS_LANG_KEY, l); } catch { /* storage unavailable */ }
  };
  // Thai view: translate the saved shots' English directions that have no Thai yet.
  const savedShots = ep?.shots;
  useEffect(() => {
    if (lang !== "th" || !ep?.projectId || !savedShots?.length) return;
    const todo = directionTexts(savedShots.map(toDraft)).filter((t) => !needsEnglish(t) && !asked.current.has(t)).slice(0, 400);
    if (todo.length === 0) return;
    todo.forEach((t) => asked.current.add(t));
    let live = true;
    setTranslating(true);
    filmApi.translate(ep.projectId, "th", todo)
      .then((r) => {
        setTranslateFailed(false);
        setThai((m) => {
          const next = { ...m };
          todo.forEach((t, k) => { if (r.texts[k] && next[t] === undefined) next[t] = r.texts[k]; });
          return next;
        });
      })
      .catch(() => { todo.forEach((t) => asked.current.delete(t)); if (live) setTranslateFailed(true); })
      .finally(() => { if (live) setTranslating(false); });
    return () => { live = false; };
  }, [lang, ep?.projectId, savedShots]);
  const run = async (key: string, fn: () => Promise<void>) => {
    if (busy.includes(key)) return;
    setBusy((b) => [...b, key]);
    setNotice(null);
    try { await fn(); } catch (cause) { setNotice(filmErrorMessage(cause)); } finally { setBusy((b) => b.filter((k) => k !== key)); }
  };
  // Paid requests keep one idempotency key until the server gives a definite answer.
  const paid = async <T,>(scope: string, body: Record<string, unknown>, fn: (key: string) => Promise<T>): Promise<T> => {
    const submission = prepareSubmission(scope, body);
    try {
      const out = await fn(submission.key);
      finishSubmission(scope);
      return out;
    } catch (cause) {
      if (cause instanceof FilmError && definiteRejection(cause)) finishSubmission(scope);
      throw cause;
    }
  };

  // Bulk actions send one request per item and can hit the per-minute limit; wait and resend
  // instead of stopping halfway (a rejected request is not charged).
  const paidRetry = async <T,>(scope: string, body: Record<string, unknown>, fn: (key: string) => Promise<T>): Promise<T> => {
    for (let attempt = 0; ; attempt++) {
      try {
        return await paid(scope, body, fn);
      } catch (cause) {
        if (!(cause instanceof FilmError && cause.code === "RATE_LIMITED") || attempt >= 8) throw cause;
        setNotice("ส่งคำขอถี่เกินไป ระบบจะส่งรายการที่เหลือต่อให้อัตโนมัติ…");
        await new Promise((resolve) => setTimeout(resolve, 15000));
        setNotice(null);
      }
    }
  };

  if (loadError instanceof FilmError && loadError.status === 404) {
    return <div className={x.center}><h3>ไม่พบตอนนี้</h3><p>ตอนอาจถูกลบ หรือไม่ได้อยู่ในเมนูภาพยนตร์</p><Link href={`/studio/film/${seriesId}`} className={f.primary}>กลับไปหน้าตอนทั้งหมด</Link></div>;
  }
  if (!ep) {
    return <div className={x.center} role={loadError ? "alert" : "status"}>
      {loadError ? <><h3>เปิดตอนไม่สำเร็จ</h3><p>{filmErrorMessage(loadError)}</p><button type="button" className={f.primary} onClick={() => { setLoadError(null); setReload((n) => n + 1); }}>ลองใหม่</button></> : <><LoaderCircle className={f.spin} /> กำลังเปิดตอน…</>}
    </div>;
  }

  const shots = drafts ?? ep.shots.map(toDraft);
  const dirty = drafts !== null;
  const videoModel = model || ep.videoModels.find((m) => m.default)?.id || ep.videoModels[0]?.id || "";
  const modelInfo = ep.videoModels.find((m) => m.id === videoModel);
  // Drafts are 480p previews that can later be refined into the full clip without re-rolling the shot.
  const draftOn = !!modelInfo?.draft && ep.draftPointsPer5s > 0;
  const newKind: VideoKind = draftOn && quality === "draft" ? "draft" : "full";
  const rate = (kind: VideoKind) => (kind === "draft" ? ep.draftPointsPer5s : ep.videoPointsPer5s);
  // What a shot video costs, dubbing of its dialogue included.
  const shotCost = (kind: VideoKind, sh: Pick<ShotDraft, "seconds" | "dialogue">) => videoCost(kind === "finalize" ? ep.videoPointsPer5s : rate(kind), sh.seconds) + voiceCost(sh, ep.elements);
  // Film length after studio trims, with transitions overlapping the shots they join.
  const blends = shotBlends(shots, ep.blend);
  const { starts, total } = shotStarts(shots, blends);
  // Export uses every finished clip, including ones made before the shot was last edited.
  const readyClips = ep.shots.filter((s) => s.video?.status === "succeeded").length;
  const title = `ตอนที่ ${ep.episodeNumber ?? "?"}${ep.episodeTitle ? ` · ${ep.episodeTitle}` : ""}`;
  const byKind = (k: ElementKind) => ep.elements.filter((e) => e.kind === k);

  const edit = (i: number, patch: Partial<ShotDraft>) => setDrafts(shots.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  // A direction as the user reads it: Thai when the Thai view is on and a rendering exists.
  const shown = (v: string | undefined) => (v && lang === "th" && !needsEnglish(v) ? thai[v.trim()] ?? v : v ?? "");
  const move = (i: number, d: -1 | 1) => {
    const next = [...shots];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    if (next[0].transition !== "cut") next[0] = { ...next[0], transition: "cut" };
    setDrafts(next);
  setSel(i + d);
  };
  const removeShot = (i: number) => {
    const next = shots.filter((_, j) => j !== i);
    if (next[0] && next[0].transition !== "cut") next[0] = { ...next[0], transition: "cut" };
    setDrafts(next);
  setSel(Math.max(0, Math.min(i, next.length - 1)));
  };
  const addShot = () => {
    setDrafts([...shots, blankShot(shots.length === 0)]);
    setSel(shots.length);
    openToType("shot");
  };
  // Inserts a shot before index `at`: a new camera angle (its own clip) in the previous shot's scene and place.
  const insertShot = (at: number) => {
    const prev = shots[at - 1];
    const next = [...shots];
    next.splice(at, 0, prev ? { ...blankShot(false), transition: "angle", locationId: prev.locationId, characterIds: [...prev.characterIds] } : blankShot(true));
    setDrafts(next);
    setSel(at);
    openToType("shot");
  };
  // Inserts a new scene (a shot that cuts) before index `at`; `at` is the first shot of a scene or the end.
  const insertScene = (at: number) => {
    const next = [...shots];
    next.splice(at, 0, blankShot(true));
    setDrafts(next);
    setSel(at);
    openToType("shot");
  };
  // Finds the first shot the API would reject for a blank field, so the drawer can open on it.
  const blankField = (): { index: number; tab: "shot" | "cast"; text: string } | null => {
    for (let i = 0; i < shots.length; i++) {
      const s = shots[i];
      if (!s.action.trim()) return { index: i, tab: "shot", text: "ยังไม่ได้ใส่สิ่งที่เกิดขึ้นในช็อต" };
      const k = s.dialogue.findIndex((l) => !s.characterIds.includes(l.speakerId) || !l.line.trim());
      if (k >= 0) {
        const l = s.dialogue[k];
        return { index: i, tab: "cast", text: `บทพูดบรรทัดที่ ${k + 1}: ${!s.characterIds.includes(l.speakerId) ? "ผู้พูดไม่ได้อยู่ในตัวละครของช็อตนี้" : "ยังไม่ได้ใส่ข้อความ"}` };
      }
    }
    return null;
  };
  const save = () => run("save", async () => {
    const blank = blankField();
    if (blank) {
      setSel(blank.index);
      openToType(blank.tab);
      throw new FilmError(`${positionLabel(shots, blank.index)}: ${blank.text}`, 0, "INVALID_SHOT");
    }
    setSaving(true);
    try {
      // The video model gets English: Thai the user typed is translated before the shots are saved.
      const thaiTexts = directionTexts(shots).filter(needsEnglish);
      let toSave = shots;
      if (thaiTexts.length > 0) {
        const limits = directionLimits(shots);
        const r = await filmApi.translate(ep.projectId, "en", thaiTexts, thaiTexts.map((t) => limits.get(t) ?? 2000));
        const en = new Map(thaiTexts.map((t, k) => [t, (r.texts[k] || t).trim()]));
        toSave = shots.map((s) => mapDirections(s, (v) => en.get(v.trim()) ?? v));
        setThai((m) => {
          const next = { ...m };
          en.forEach((e, t) => { next[e] = t; asked.current.add(e); });
          return next;
        });
      }
      const next = await filmApi.saveShots(ep.projectId, ep.revision, toSave);
      setEp(next);
      setDrafts(null);
      note(`บันทึกช็อตแล้ว ${next.shots.length} ช็อต · ${clock(next.totalSeconds)}`);
    } catch (cause) {
      if (cause instanceof FilmError && cause.code === "REVISION_CONFLICT") setReload((n) => n + 1);
      throw cause;
    } finally { setSaving(false); }
  });
  const makeVideo = (shotId: string, seconds: number, kind: VideoKind, modelId = videoModel) => run(`video:${shotId}`, async () => {
    const next = await paid(`film-video:${shotId}:${kind}`, { modelId, kind, speech }, (key) => filmApi.requestVideo(ep.projectId, shotId, modelId, kind, key, speech));
    setEp(next);
    const label = kind === "draft" ? "draft" : kind === "finalize" ? "ตัวเต็มจาก draft" : "วิดีโอ";
    note(`เริ่มสร้าง${label} ${positionLabel(next.shots, next.shots.findIndex((s) => s.id === shotId))} · ${videoCost(rate(kind), seconds)} แต้ม`);
  });
  // Edit mode: the shot's finished clip is edited with an instruction and the result replaces it.
  const editShot = (shotId: string, instruction: string, points: number) => run(`video:${shotId}`, async () => {
    const next = await paid(`film-edit:${shotId}`, { edit: instruction }, (key) => filmApi.editVideo(ep.projectId, shotId, instruction, key));
    setEp(next);
    setEditDraft({ shot: "", text: "" });
    if (editPop.current) editPop.current.open = false;
    note(`เริ่มแก้ไขคลิป ${positionLabel(next.shots, next.shots.findIndex((s) => s.id === shotId))} · ${points} แต้ม`);
  });
  const imageAction = (el: FilmElement, mode: "generate" | "prepare") => run(`image:${el.id}`, async () => {
    const next = await paid(`film-image:${el.id}`, { mode }, (key) => filmApi.requestImage(el.id, mode, key));
    setEp((cur) => (cur ? { ...cur, elements: cur.elements.map((e) => (e.id === next.id ? next : e)) } : cur));
    note(mode === "prepare" ? `กำลังเตรียมภาพสมจริงของ ${el.name}` : `กำลังสร้างภาพ ${KIND_LABEL[el.kind]} ${el.name}`);
  });
  const exportFilm = () => run("export", async () => {
    const next = await paid(`film-export:${ep.projectId}`, { subtitles }, (key) => filmApi.exportFilm(ep.projectId, { subtitles, idempotencyKey: key }));
    setEp(next);
    note(`เริ่มรวม ${next.export?.clipCount ?? 0} คลิปเป็นภาพยนตร์`);
  });
  // Mixes the characters' current voices into every clip that still has an old voice (no new video).
  const redubAll = (cur: FilmEpisode, question = `อัปเดตเสียงใน ${cur.redubShots} คลิป?`) => run("redub", async () => {
    if (!(await confirm(question, `${cur.redubShots} คลิป · ใช้ ${cur.redubPoints} แต้ม ไม่ต้องสร้างวิดีโอใหม่`, "อัปเดตเสียง"))) return;
    const next = await paid(`film-redub:${cur.projectId}`, { shots: cur.redubShots, points: cur.redubPoints }, (key) => filmApi.redub(cur.projectId, key));
    setEp(next);
    note(`กำลังอัปเดตเสียงใน ${cur.redubShots} คลิป · ${cur.redubPoints} แต้ม`);
  });
  // Clips made before dubbing was kept apart: their voices only change with a new video.
  const legacyClips = ep.shots.filter((s) => s.video?.status === "succeeded" && !s.video.stale && s.video.voice === "legacy" && s.video.speech !== "native").length;
  // New voices for one clip only (a separate dub track): the video stays as it is.
  const redubShot = (shotId: string, where: string, points: number) => run(`redub:${shotId}`, async () => {
    const next = await paid(`film-redub-shot:${ep.projectId}:${shotId}`, { shotId, points }, (key) => filmApi.redub(ep.projectId, key, shotId));
    setEp(next);
    note(`กำลังสร้างเสียงพากย์ใหม่ของ ${where} · ${points} แต้ม (วิดีโอเดิม)`);
  });
  const voiceBanner = (ep.redubShots > 0 || legacyClips > 0) && (
    <div className={x.voiceBanner}>
      {ep.redubShots > 0 && (
        <p><Mic size={14} aria-hidden /> <span>เสียงหรือบทพูดเปลี่ยนแล้ว มี {ep.redubShots} คลิปที่ยังใช้เสียงพากย์เดิม · อัปเดตเฉพาะเสียงได้ ไม่ต้องสร้างวิดีโอใหม่</span>
          <button type="button" className={f.primary} disabled={busy.includes("redub") || dirty || !ep.redubAvailable} title={!ep.redubAvailable ? "ระบบเสียงพากย์ยังไม่พร้อมใช้งาน" : dirty ? "บันทึกช็อตก่อน" : undefined} onClick={() => redubAll(ep)}>
            {busy.includes("redub") ? <LoaderCircle size={14} className={f.spin} /> : <RefreshCw size={14} />} อัปเดตเสียงทุกคลิป · {ep.redubPoints} แต้ม
          </button>
        </p>
      )}
      {legacyClips > 0 && <p data-tone="warn"><AlertCircle size={14} aria-hidden /> <span>{legacyClips} คลิปสร้างก่อนระบบแยกเสียงพากย์ เปลี่ยนเสียงในคลิปเหล่านี้ไม่ได้ ถ้าต้องการเสียงใหม่ต้องสร้างวิดีโอช็อตนั้นใหม่</span></p>}
    </div>
  );
  const uploadMusic = (file: File) => run("music", async () => {
    if (file.size > 30 * 1024 * 1024) throw new FilmError("ไฟล์เพลงใหญ่เกิน 30 MB", 0, "FILE_TOO_LARGE");
    const next = await paid(`film-music:${ep.projectId}`, { name: file.name, size: file.size }, (key) => filmApi.uploadMusic(ep.projectId, file, key));
    setEp(next);
    setMusicVolume(null);
    note(`เพิ่มเพลง ${next.music?.name ?? file.name} แล้ว`);
  });
  const saveMusicVolume = () => {
    const volume = musicVolume;
    if (volume === null || !ep.music || volume === ep.music.volume) return;
    void run("music", async () => {
      const next = await paid(`film-music-volume:${ep.projectId}`, { volume }, (key) => filmApi.updateMusic(ep.projectId, { idempotencyKey: key, volume }));
      setEp(next);
      setMusicVolume(null);
    });
  };
  // Moves or cuts the music (start on the film, skipped head, length). Independent of the shots,
  // so it works with unsaved shot edits too.
  const patchMusic = (patch: MusicPatch) => {
    if (!ep.music || Object.keys(patch).length === 0) return;
    // Show the change at once; the server's answer replaces it.
    setEp((cur) => (cur?.music ? { ...cur, music: { ...cur.music, ...patch } } : cur));
    void run("music", async () => {
      try {
        const next = await paid(`film-music-edit:${ep.projectId}`, patch, (key) => filmApi.updateMusic(ep.projectId, { idempotencyKey: key, ...patch }));
        setEp((cur) => (cur ? { ...cur, music: next.music, revision: next.revision } : next));
      } catch (cause) {
        setReload((n) => n + 1);
        throw cause;
      }
    });
  };
  const removeMusic = () => run("music", async () => {
    if (!(await confirm("ลบเพลงประกอบ?", "เพลงจะหายจากภาพยนตร์ทั้งเรื่อง", "ลบ"))) return;
    setRemoving("music");
    try {
      setEp(await paid(`film-music-remove:${ep.projectId}`, { remove: true }, (key) => filmApi.updateMusic(ep.projectId, { idempotencyKey: key, remove: true })));
    } finally { setRemoving(null); }
    setMusicVolume(null);
    note("ลบเพลงประกอบแล้ว");
  });
  const removeElement = (el: FilmElement) => run(`remove:${el.id}`, async () => {
    if (!(await confirm(`ลบ${KIND_LABEL[el.kind]} “${el.name}”?`, "ช็อตที่ใช้อยู่จะต้องเลือกใหม่", "ลบ"))) return;
    setRemoving(el.id);
    try { await filmApi.removeElement(el.id); } finally { setRemoving(null); }
    setEp((cur) => (cur ? { ...cur, elements: cur.elements.filter((e) => e.id !== el.id) } : cur));
    note(`ลบ ${el.name} แล้ว`);
    setReload((n) => n + 1);
  });
  const imageCost = (el: FilmElement) => ep.imagePoints * (ep.filmed && el.kind === "character" ? 2 : 1);
  // A length written in the first message ("10วิ", "1 นาที") wins over the chips unless a chip
  // was clicked after it was typed.
  const typedLength = ep.shots.length === 0 ? promptSeconds(prompt) : null;
  const targetLength = (typedLength && lengthFor !== typedLength ? typedLength : length) || ep.targetSeconds || 60;
  const targetIndex = targetId ? ep.shots.findIndex((s) => s.id === targetId) : -1;
  const target = targetIndex >= 0 ? targetId : null;
  // Mirrors the API: a quarter only for one selected shot when the message names no other position.
  // A message about the whole episode ("ทุกฉาก", "ทั้งเรื่อง", a new total length) ignores the shot selected in the timeline.
  const wholeEpisode = ep.shots.length > 0 && !POSITION_PATTERN.test(prompt) && WHOLE_EPISODE_PATTERN.test(prompt);
  // A change to a character or place itself ("แก้ตัวละคร…") also needs no position, and a message
  // that names an element (no position) is sent for the assistant to place.
  // A message about an element leaves the timeline selection, but with a shot selected only a real
  // change to an element does ("แก้ชุดตัวละคร"), not a shot request that mentions characters.
  const elementWords = ep.shots.length > 0 && !POSITION_PATTERN.test(prompt) && !(target && THIS_POSITION_PATTERN.test(prompt))
    && (target ? ELEMENT_CHANGE_PATTERN.test(prompt) : ELEMENT_EDIT_PATTERN.test(prompt));
  const elementEdit = elementWords || (ep.shots.length > 0 && !target && !POSITION_PATTERN.test(prompt) && ep.elements.some((el) => el.name.length >= 2 && prompt.toLowerCase().includes(el.name.toLowerCase())));
  const sendTarget = wholeEpisode || elementWords ? null : target;
  // A shot alone, or the outline that starts an empty episode, costs a quarter of a plan.
  const planCost = (sendTarget && scope === "shot" && !POSITION_PATTERN.test(prompt)) || ep.shots.length === 0 ? Math.max(1, Math.ceil(ep.planPoints / 4)) : ep.planPoints;
  const lastOutline = ep.messages.map((m) => !!m.outline).lastIndexOf(true);
  // Positions read "ฉาก N · ช็อต M" everywhere (shots are numbered again in every scene).
  // Labelled on the studio's current order (unsaved moves included; sending waits for a save).
  const targetLabel = target ? positionLabel(shots, Math.max(0, shots.findIndex((s) => s.id === target)), scope) : "";
  const posOf = (shotId: string) => { const k = ep.shots.findIndex((s) => s.id === shotId); return k >= 0 ? positionLabel(ep.shots, k) : ""; };
  // With shots, an edit must say where: the server asks back (free) when it does not.
  const needsPosition = ep.shots.length > 0 && !target && prompt.trim() !== "" && !POSITION_PATTERN.test(prompt) && !wholeEpisode && !elementEdit;
  // Film skills apply to every later plan or edit of this episode (free; the next message pays as usual).
  const chooseSkills = (skillIds: string[]) => run("skills", async () => {
    const next = await paid(`film-skills:${ep.projectId}`, { skillIds }, (key) => filmApi.setSkills(ep.projectId, { skillIds, idempotencyKey: key }));
    setEp(next);
    note(next.skills.length ? `ใช้สกิล: ${next.skills.map((k) => k.name).join(", ")}` : "เอาสกิลออกทั้งหมดแล้ว");
  });
  // The default transition applies to every join without its own choice; it saves at once (free)
  // and never needs a new video. `everywhere` also clears each shot's own choice.
  const chooseBlend = (name: string, seconds: number, everywhere = false) => run("blend", async () => {
    const body = { name, seconds: name ? seconds : 0, ...(everywhere ? { resetShots: true } : {}) };
    const next = await paid(`film-blend:${ep.projectId}`, body, (key) => filmApi.setBlend(ep.projectId, { ...body, idempotencyKey: key }));
    setEp(next);
    if (everywhere) setDrafts((cur) => (cur ? cur.map((d) => ({ ...d, blend: "", blendSeconds: 0 })) : cur));
    note(name ? `รอยต่อทุกช็อต: ${filmBlendLabel(name)} ${next.blend?.seconds ?? seconds} วิ${everywhere ? " (ล้างค่าที่ตั้งรายช็อตแล้ว)" : ""}` : "รอยต่อทุกช็อต: ตัดชน");
  });
  // Library sounds on the film: any number, each placed, cut and faded like the music. Free, and saved
  // at once, also with unsaved shot edits.
  const addSound = (soundId: string, name: string, start: number) => run("sound:new", async () => {
    const body = { soundId, start };
    setAddingSoundAt(start);
    try {
      setEp(await paid(`film-sound:${ep.projectId}`, body, (key) => filmApi.setSound(ep.projectId, { ...body, idempotencyKey: key })));
    } finally { setAddingSoundAt(null); }
    note(`เพิ่มเสียง “${name}” ที่ ${clock(Math.floor(start))} แล้ว`);
  });
  const changeSound = (trackId: string, body: MusicPatch & { volume?: number; soundId?: string; remove?: boolean }, done?: string) => {
    // Show a move, cut, fade or level at once; the server's answer replaces it.
    if (!body.soundId && !body.remove) setEp((cur) => (cur ? { ...cur, sounds: cur.sounds.map((o) => (o.id === trackId ? { ...o, ...body } : o)) } : cur));
    void run(`sound:${trackId}`, async () => {
      if (body.remove) setRemoving(trackId);
      try {
        const next = await paid(`film-sound:${ep.projectId}:${trackId}`, body, (key) => filmApi.setSound(ep.projectId, { ...body, trackId, idempotencyKey: key }));
        // Only this sound is taken from the answer: others may still be saving.
        const saved = next.sounds.find((o) => o.id === trackId);
        setEp((cur) => (cur ? { ...cur, revision: next.revision, export: next.export, sounds: cur.sounds.flatMap((o) => (o.id !== trackId ? [o] : saved ? [saved] : [])) } : next));
        if (done) note(done);
      } catch (cause) {
        setReload((n) => n + 1);
        throw cause;
      } finally { if (body.remove) setRemoving(null); }
    });
  };
  // The studio below has a `notice` of its own (about the selected shot).
  const problem = notice;
  const sendPlan = () => run("plan", async () => {
    const text = prompt.trim();
    if (!text || planning) return;
    if (dirty) throw new FilmError("บันทึกหรือยกเลิกการแก้ช็อตก่อนส่งข้อความ", 0, "DIRTY");
    // With shots, the message edits the positions it names (or the timeline selection); deleting a
    // paid clip or changing a voice comes back as a card to confirm.
    const body = { prompt: text, ...(sendTarget ? { shotId: sendTarget, scope } : ep.shots.length === 0 ? { targetSeconds: targetLength } : {}) };
    let next: FilmEpisode;
    try {
      next = await paid(`film-plan:${ep.projectId}`, body, (key) => filmApi.plan(ep.projectId, { ...body, idempotencyKey: key }));
    } catch (cause) {
      // The selected shot was removed elsewhere: drop it and reload instead of failing every send.
      if (cause instanceof FilmError && cause.status === 404) { setTarget(null); setReload((n) => n + 1); }
      throw cause;
    }
    setEp(next);
    setPrompt("");
  });
  // Plans the characters and shots from the approved outline (full plan price).
  const approveOutline = () => run("plan", async () => {
    if (planning || dirty) return;
    const body = { prompt: "ใช้โครงเรื่องนี้ สร้างตัวละครและช็อต", useOutline: true };
    const next = await paid(`film-plan:${ep.projectId}`, body, (key) => filmApi.plan(ep.projectId, { ...body, idempotencyKey: key }));
    setEp(next);
  });
  const confirmPending = (p: FilmPending, accept: boolean) => run("confirm", async () => {
    let next: FilmEpisode;
    try {
      // Confirm and cancel are different requests: each keeps its own key until answered.
      next = await paid(`film-plan-confirm:${p.id}:${accept ? "accept" : "cancel"}`, { accept }, (key) => filmApi.confirmPlan(ep.projectId, { pendingId: p.id, accept, idempotencyKey: key }));
    } catch (cause) {
      // The card may be out of date (or already done): show the episode as it is now.
      if (cause instanceof FilmError && (cause.code === "PLAN_STALE" || cause.code === "IDEMPOTENCY_CONFLICT" || !definiteRejection(cause))) setReload((n) => n + 1);
      throw cause;
    }
    setEp(next);
    if (accept && p.redubPoints + p.videoPoints > 0) note(`ยืนยันแล้ว · ใช้ ${p.redubPoints + p.videoPoints} แต้ม`);
  });
  // Bulk actions send the same requests as the single buttons, one after another.
  const missingImages = ep.elements.filter((e) => !e.prepared && !active(e.imageStatus));
  const bulkImageCost = missingImages.reduce((n, e) => n + (ep.filmed && e.kind === "character" && e.imageUrl ? ep.imagePoints : imageCost(e)), 0);
  const generateAll = () => run("bulk-images", async () => {
    if (!(await confirm(`สร้างภาพ ${missingImages.length} รายการ?`, `ใช้ ${bulkImageCost} แต้ม`, "สร้างภาพ"))) return;
    for (const el of missingImages) {
      const mode = ep.filmed && el.kind === "character" && el.imageUrl ? "prepare" : "generate";
      const next = await paidRetry(`film-image:${el.id}`, { mode }, (key) => filmApi.requestImage(el.id, mode, key));
      setEp((cur) => (cur ? { ...cur, elements: cur.elements.map((e) => (e.id === next.id ? next : e)) } : cur));
    }
    note(`เริ่มสร้างภาพ ${missingImages.length} รายการ`);
  });
  const readyShots = ep.shots.filter((s) => !active(s.video?.status) && (s.video?.status !== "succeeded" || s.video.stale || (newKind === "full" && s.video.draft && !s.video.canFinalize)) && s.action.trim() && missingElements(toDraft(s), ep.elements).length === 0 && !dialogueProblem(s) && refCount(s) <= modelRefLimit(videoModel));
  const bulkVideoCost = readyShots.reduce((n, s) => n + shotCost(newKind, s), 0);
  const videoAll = () => run("bulk-videos", async () => {
    const what = newKind === "draft" ? "draft 480p" : "วิดีโอ";
    if (!(await confirm(`สร้าง${what} ${readyShots.length} ช็อต?`, `ใช้ ${bulkVideoCost} แต้ม ช็อตแบบต่อเนื่องจะรอช็อตก่อนหน้าให้เสร็จก่อน`, "สร้าง"))) return;
    let last: FilmEpisode | null = null;
    for (const s of readyShots) {
      last = await paidRetry(`film-video:${s.id}:${newKind}`, { modelId: videoModel, kind: newKind, speech }, (key) => filmApi.requestVideo(ep.projectId, s.id, videoModel, newKind, key, speech));
      setEp(last);
    }
    if (last) setEp(last);
    note(`เริ่มสร้าง${what} ${readyShots.length} ช็อต · ${bulkVideoCost} แต้ม`);
  });

  return (
    <div className={f.root}>
      {confirmDialog}
      {/* ---------- Assistant column ---------- */}
      <section className={f.chat} aria-label="ผู้ช่วย">
        <div className={f.thread} ref={threadRef}>
          {ep.messages.length === 0 && (
            <div className={f.aiMsg}>
              <span className={f.avatar} aria-hidden="true"><Sparkles size={14} /></span>
              <div className={f.aiBody}>
                <p>เล่าไอเดียของตอนนี้ได้เลย ผมจะเขียนเรื่องย่อ สร้างตัวละคร สถานที่ ของ และแตกเป็นช็อตพร้อมเวลา กล้อง บทพูด และเสียงให้</p>
                <ol className={x.steps}>
                  <li data-done={ep.shots.length > 0}>เล่าไอเดียในแชต (หรือเขียนช็อตเองทางขวา)</li>
                  <li data-done={stepBlockers(ep, "elements").length === 0}>สร้างภาพองค์ประกอบให้ตัวละครทุกตัว (เลือกเสียงพากย์หรือไม่ก็ได้)</li>
                  <li data-done={ep.shots.some((s) => s.video?.status === "succeeded")}>สร้างวิดีโอในสตูดิโอ แล้วรวมเป็นภาพยนตร์</li>
                </ol>
              </div>
            </div>
          )}
          {ep.messages.map((m, i) => m.role === "user" ? (
            <div key={i} className={f.userMsg}>
              {(m.target || m.shotId) && <span className={f.ctxTag}>{m.target || posOf(m.shotId) || "ช็อตที่ถูกลบ"}</span>}
              <p>{m.text}</p>
            </div>
          ) : (
            <div key={i} className={f.aiMsg}>
              <span className={f.avatar} aria-hidden="true"><Sparkles size={14} /></span>
              <div className={f.aiBody}>
                <p data-outline={(m.outline && !m.outlineCard) || undefined}>{m.text}</p>
                {m.outlineCard && <OutlineCard card={m.outlineCard} />}
                {m.outline && ep.shots.length === 0 && i === lastOutline && !planning && (
                  <div className={f.chips}>
                    <button type="button" className={f.chip} data-strong="true" disabled={busy.includes("plan") || !ep.planAvailable} onClick={() => void approveOutline()}><Sparkles size={12} /> ใช้โครงนี้ · สร้างตัวละครและช็อต · {ep.planPoints} แต้ม</button>
                  </div>
                )}
                {i === ep.messages.length - 1 && !planning && !ep.pending && (
                  <div className={f.chips}>
                    {ep.story && <button type="button" className={f.chip} onClick={() => setTab("story")}>ดูเรื่องราว</button>}
                    {stepBlockers(ep, "elements").length > 0 && <button type="button" className={f.chip} onClick={() => setTab("elements")}>เตรียมภาพและเสียงองค์ประกอบ</button>}
                    {/* Approve image generation right from the chat: same bulk request as the Elements tab button. */}
                    {missingImages.length > 0 && <button type="button" className={f.chip} data-strong="true" disabled={busy.includes("bulk-images")} onClick={() => { setTab("elements"); void generateAll(); }}><Wand2 size={12} /> สร้างภาพองค์ประกอบ ({missingImages.length}) · {bulkImageCost} แต้ม</button>}
                    {ep.shots.length > 0 && <button type="button" className={f.chip} onClick={() => setTab("studio")}>ไปสตูดิโอ</button>}
                    {/* The assistant only plans; video starts from these buttons (the chat cannot render). */}
                    {(() => {
                      const word = newKind === "draft" ? "draft" : "วิดีโอ";
                      const one = m.shotId ? readyShots.find((s) => s.id === m.shotId) : undefined;
                      if (one) {
                        const no = ep.shots.findIndex((s) => s.id === one.id) + 1;
                        return <button type="button" className={f.chip} data-strong="true" disabled={dirty || busy.includes(`video:${one.id}`)} onClick={() => { setSel(no - 1); setTab("studio"); void makeVideo(one.id, one.seconds, newKind); }}><Play size={12} /> สร้าง{word} {positionLabel(ep.shots, no - 1)} · {shotCost(newKind, one)} แต้ม</button>;
                      }
                      return readyShots.length > 0 && !dirty ? <button type="button" className={f.chip} data-strong="true" disabled={busy.includes("bulk-videos")} onClick={() => { setTab("studio"); void videoAll(); }}><Play size={12} /> สร้าง{word}ช็อตที่พร้อม ({readyShots.length}) · {bulkVideoCost} แต้ม</button> : null;
                    })()}
                  </div>
                )}
              </div>
            </div>
          ))}
          {ep.pending && !planning && (() => {
            const p = ep.pending;
            const points = p.redubPoints + p.videoPoints;
            return (
              <div className={f.aiMsg} role="group" aria-label="ยืนยันการแก้ไข">
                <span className={f.avatar} aria-hidden="true"><AlertCircle size={14} /></span>
                <div className={`${f.aiBody} ${f.pending}`}>
                  <p><strong>ยืนยันก่อนแก้</strong> · {p.summary}</p>
                  {p.deletes.length > 0 && <p className={f.pendingWarn}><Trash2 size={13} aria-hidden /> คลิปที่จ่ายแต้มไปแล้วจะหายไป: {p.deletes.join(", ")}</p>}
                  {p.voices.map((v) => (
                    <p key={v.name}><Mic size={13} aria-hidden /> @{v.name} → {v.voice}{v.redubClips > 0 ? ` · พากย์ใหม่ ${v.redubClips} คลิป` : ""}{v.remakeClips > 0 ? ` · สร้างวิดีโอใหม่ ${v.remakeClips} คลิป (เสียงฝังอยู่ในวิดีโอ)` : ""}</p>
                  ))}
                  {points > 0 && <p>ใช้ {points} แต้ม{p.redubPoints > 0 && p.videoPoints > 0 ? ` (พากย์ใหม่ ${p.redubPoints} · วิดีโอใหม่ ${p.videoPoints})` : ""} · คงเหลือ {ep.balance} แต้ม</p>}
                  {p.outdated.length > 0 && <p className={f.pendingWarn}><RefreshCw size={13} aria-hidden /> คลิปที่จ่ายแต้มแล้วจะกลายเป็นวิดีโอเก่า ต้องสร้างใหม่: {p.outdated.join(", ")}</p>}
                  {p.stale > 0 && <p className={f.muted}>คลิปที่ต่อจากเฟรมสุดท้ายของคลิปที่สร้างใหม่ {p.stale} คลิปจะกลายเป็นวิดีโอเก่า ต้องสร้างใหม่ภายหลัง</p>}
                  {dirty && <p className={f.muted}>บันทึกหรือยกเลิกการแก้ช็อตในสตูดิโอก่อน จึงจะยืนยันได้</p>}
                  <div className={f.chips}>
                    <button type="button" className={f.chip} data-strong="true" disabled={busy.includes("confirm") || dirty} onClick={() => confirmPending(p, true)}>
                      {busy.includes("confirm") ? <LoaderCircle size={12} className={f.spin} /> : <Check size={12} />} ยืนยัน{points > 0 ? ` · ${points} แต้ม` : ""}
                    </button>
                    <button type="button" className={f.chip} disabled={busy.includes("confirm")} onClick={() => confirmPending(p, false)}><X size={12} /> ยกเลิก</button>
                  </div>
                </div>
              </div>
            );
          })()}
          {log.length > 0 && (
            <div className={f.aiMsg} role="status">
              <span className={f.avatar} aria-hidden="true"><Check size={14} /></span>
              <div className={`${f.aiBody} ${f.logGroup}`}>
                {logOpen && log.length > 1 && (
                  <ul className={f.logList}>
                    {log.slice(0, -1).map((l, i) => <li key={`log-${i}`}>{l}</li>)}
                  </ul>
                )}
                <p className={f.muted}>{log[log.length - 1]}</p>
                <div className={f.logActions}>
                  {log.length > 1 && (
                    <button type="button" className={f.logMore} aria-expanded={logOpen} onClick={() => setLogOpen((o) => !o)}>
                      {logOpen ? "ซ่อนรายการก่อนหน้า" : `ดูอีก ${log.length - 1} รายการ`}
                    </button>
                  )}
                  <button type="button" className={f.logMore} onClick={() => { setLog([]); setLogOpen(false); }}>ล้าง</button>
                </div>
              </div>
            </div>
          )}
          {planning && (
            <div className={f.aiMsg} role="status">
              <span className={f.avatar} aria-hidden="true"><Sparkles size={14} /></span>
              <div className={f.typing}><LoaderCircle size={14} className={f.spin} /> {ep.plan?.phase ? ep.plan.phase : ep.plan?.target ? `กำลังแก้ ${ep.plan.target}…` : ep.shots.length ? "กำลังแก้ตามตำแหน่งที่ระบุ…" : "กำลังวางเรื่อง ตัวละคร และช็อต…"}</div>
            </div>
          )}
        </div>
        <form className={f.composer} onSubmit={(e) => { e.preventDefault(); sendPlan(); }}>
          {target && targetIndex >= 0 && (
            <div className={f.target} data-off={wholeEpisode || undefined}>
              <Pencil size={13} aria-hidden /> กำลังแก้: <strong>{targetLabel}</strong>
              <span className={f.scope} role="radiogroup" aria-label="ขอบเขตการแก้"
                onKeyDown={(e) => {
                  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
                  e.preventDefault();
                  const next: PlanScope = scope === "shot" ? "scene" : "shot";
                  setScope(next);
                  (e.currentTarget.querySelector(`[data-scope="${next}"]`) as HTMLButtonElement | null)?.focus();
                }}>
                <button type="button" role="radio" data-scope="shot" aria-checked={scope === "shot"} tabIndex={scope === "shot" ? 0 : -1} data-on={scope === "shot"} onClick={() => setScope("shot")}>ช็อตนี้</button>
                <button type="button" role="radio" data-scope="scene" aria-checked={scope === "scene"} tabIndex={scope === "scene" ? 0 : -1} data-on={scope === "scene"} onClick={() => setScope("scene")}>ทั้งฉาก</button>
              </span>
              <button type="button" aria-label="ยกเลิกการเลือก" onClick={() => { setTarget(null); setScope("shot"); }}><X size={14} /></button>
            </div>
          )}
          {ep.skillsAvailable && (
            <FilmSkillPicker style={ep.style} chosen={ep.skills} saving={busy.includes("skills")} disabled={planning || busy.includes("skills")} onChange={chooseSkills} />
          )}
          <label htmlFor="film-chat" className={f.sr}>ข้อความถึงผู้ช่วย</label>
          {/* "@" lists the episode's characters, places and props, like the shot fields. */}
          <MentionTextarea
            id="film-chat"
            rows={3}
            maxLength={2000}
            value={prompt}
            elements={ep.elements}
            disabled={!ep.planAvailable || planning}
            onValueChange={(text) => { setPrompt(text); setHistory(null); }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); setHistory(null); sendPlan(); return; }
              if ((e.key !== "ArrowUp" && e.key !== "ArrowDown") || e.shiftKey || e.altKey || e.metaKey || e.ctrlKey || e.nativeEvent.isComposing) return;
              const box = e.currentTarget;
              // Only from the first line (↑) or the last line (↓), so moving inside a long message still works.
              if (box.selectionStart !== box.selectionEnd) return;
              if (e.key === "ArrowUp" && box.value.slice(0, box.selectionStart).includes("\n")) return;
              if (e.key === "ArrowDown" && box.value.slice(box.selectionEnd).includes("\n")) return;
              const sent = ep.messages.filter((m) => m.role === "user").map((m) => m.text).filter((t, k, all) => t.trim() && t !== all[k - 1]);
              if (sent.length === 0) return;
              const at = history ? history.index : sent.length;
              const next = e.key === "ArrowUp" ? at - 1 : at + 1;
              if (next < 0 || (!history && e.key === "ArrowDown")) return;
              e.preventDefault();
              const draft = history ? history.draft : prompt;
              const text = next >= sent.length ? draft : sent[next];
              setHistory(next >= sent.length ? null : { index: next, draft });
              setPrompt(text);
              requestAnimationFrame(() => { box.selectionStart = box.selectionEnd = e.key === "ArrowUp" ? 0 : text.length; });
            }}
            placeholder={!ep.planAvailable ? "ระบบวางเรื่องยังไม่ได้ตั้งค่าบนเซิร์ฟเวอร์" : target && !wholeEpisode ? `อยากแก้ ${targetLabel} อย่างไร…` : ep.shots.length ? "อยากแก้อะไร เช่น ฉาก 2 · ช็อต 1 ให้ซูมเข้า · พิมพ์ @ เพื่อแท็กองค์ประกอบ" : lastOutline >= 0 ? "อยากแก้โครงเรื่องตรงไหน หรือกด “ใช้โครงนี้”…" : "เล่าไอเดียของตอนนี้ สั้นๆ ก็ได้ ผู้ช่วยจะขยายเป็นโครงเรื่องให้ดูก่อน… (พิมพ์ @ เพื่อแท็กองค์ประกอบ)"}
          />
          <div className={f.composerRow}>
            {!target && ep.shots.length === 0 ? (
              <div className={f.settings} role="group" aria-label="ความยาวตอน">
                {typedLength && !LENGTHS.includes(typedLength) && <button type="button" aria-pressed={targetLength === typedLength} data-on={targetLength === typedLength} title="ความยาวจากข้อความที่พิมพ์" onClick={() => { setLength(typedLength); setLengthFor(null); }}><Clock size={13} /> {typedLength < 60 || typedLength % 60 ? `${typedLength} วิ` : `${typedLength / 60} นาที`}</button>}
                {LENGTHS.map((n) => <button key={n} type="button" aria-pressed={targetLength === n} data-on={targetLength === n} onClick={() => { setLength(n); setLengthFor(typedLength && typedLength !== n ? typedLength : null); }}><Clock size={13} /> {n < 60 ? `${n} วิ` : `${n / 60} นาที`}</button>)}
              </div>
            ) : <span className={f.hint} aria-live="polite" data-tone={needsPosition || ep.pending ? "warn" : undefined}>{ep.pending && prompt.trim() ? "ส่งข้อความใหม่จะยกเลิกรายการที่รอยืนยันอยู่" : sendTarget ? (scope === "scene" ? `แก้เฉพาะ ${targetLabel} ฉากอื่นไม่เปลี่ยน` : `แก้เฉพาะ ${targetLabel} ช็อตอื่นไม่เปลี่ยน`) : needsPosition ? "ยังไม่ได้ระบุ “ฉาก N · ช็อต M” หรือ “ทุกฉาก” ระบบจะถามกลับโดยไม่คิดแต้ม" : wholeEpisode ? `แก้ทั้งตอน${target ? " (ไม่ใช้ช็อตที่เลือก)" : ""} ถ้ากระทบวิดีโอที่สร้างแล้วจะให้ยืนยันก่อน` : elementEdit ? `แก้ตัวละคร/สถานที่${target && elementWords ? " (ไม่ใช้ช็อตที่เลือก)" : ""} ถ้ากระทบวิดีโอที่สร้างแล้วจะให้ยืนยันก่อน` : "แก้เฉพาะตำแหน่งที่ระบุ ช็อตที่ไม่ได้แก้จะเก็บวิดีโอไว้"}</span>}
            <button type="submit" className={f.send} aria-label={`ส่ง · ${planCost} แต้ม`} title={`${planCost} แต้ม`} disabled={!prompt.trim() || planning || !ep.planAvailable || busy.includes("plan")}>
              {busy.includes("plan") ? <LoaderCircle size={18} className={f.spin} /> : <ArrowUp size={18} />}
            </button>
          </div>
          {notice && <p role="alert" className={f.composerError}><AlertCircle size={13} /> {notice}</p>}
          <small className={f.hint}>Enter เพื่อส่ง · {sendTarget ? (scope === "scene" ? "แก้ทั้งฉาก" : "แก้ช็อต") : ep.shots.length ? "แก้ตามตำแหน่ง" : lastOutline >= 0 ? "แก้โครงเรื่อง" : "วางโครงเรื่อง"} {planCost} แต้ม{ep.shots.length > 0 ? " · ถ้าต้องถามกลับจะไม่คิดแต้ม" : ""}</small>
        </form>
      </section>

      {/* ---------- Result column ---------- */}
      <section className={f.result} aria-label="ผลลัพธ์">
        <PageCrumbs trail={[{ label: "ภาพยนตร์", href: "/studio/film" }, { label: "ตอนทั้งหมด", href: `/studio/film/${seriesId}` }, { label: title }]} />
        <FilmSteps ep={ep} step={tab} onStep={setTab} leading={
          <div className={f.stepLead}>
            <Link href={`/studio/film/${seriesId}`} className={f.filmBack} aria-label="กลับไปหน้าตอนทั้งหมด"><ArrowLeft size={18} /></Link>
            <div className={f.leadTitle}><strong>{title}</strong><span>{ep.aspectRatio} · {STYLE_LABEL[ep.style] ?? ep.style} · {clock(total)}</span></div>
          </div>
        } hints={{
          story: ep.story ? ep.story.title || "มีเรื่องย่อแล้ว" : "ยังไม่ได้วางเรื่อง",
          elements: `${ep.elements.length} รายการ · ${ep.elements.filter((e) => e.prepared).length} มีภาพ · ${ep.elements.filter((e) => e.kind === "character" && e.voice).length}/${byKind("character").length} มีเสียง`,
          studio: `${shots.length} ช็อต · ${clock(total)} · ${ep.export?.status === "succeeded" ? (ep.export.stale ? "มีคลิปใหม่ รวมใหม่ได้" : "รวมแล้ว") : active(ep.export?.status) ? `กำลังรวม ${ep.export?.progress ?? 0}%` : `${readyClips} คลิปพร้อม`}`,
        }} />

        <div className={f.body} data-studio={(tab === "studio" && shots.length > 0) || undefined}>
          {dirty && tab !== "studio" && (
            <div className={x.dirtyBar} role="status">
              <span>มีช็อตที่แก้แล้วยังไม่บันทึก</span>
              <button type="button" className={x.ghostBtn} disabled={saving} onClick={() => setDrafts(null)}>ยกเลิกการแก้</button>
              <button type="button" className={x.primaryBtn} disabled={saving} onClick={save}>{saving ? <LoaderCircle size={15} className={f.spin} /> : <Save size={15} />} บันทึกช็อต</button>
            </div>
          )}
          {notice && <div role="alert" className={x.alert}><AlertCircle size={16} /> {notice} <button type="button" aria-label="ปิด" onClick={() => setNotice(null)}><X size={14} /></button></div>}

          {tab === "story" && (
            <div className={f.panel}>
              <StoryPanel ep={ep} title={title} total={total} />
              <NextStep ep={ep} step="story" onStep={setTab} />
            </div>
          )}

          {tab === "elements" && (
            <div className={f.panel}>
              {voiceBanner}
              {missingImages.length > 0 && (
                <div className={x.bulk}>
                  <span>ยังขาดภาพ {missingImages.length} รายการ</span>
                  <button type="button" className={f.primary} disabled={busy.includes("bulk-images")} onClick={generateAll}><Wand2 size={16} /> สร้างภาพที่ขาดทั้งหมด · {bulkImageCost} แต้ม</button>
                </div>
              )}
              {(["character", "location", "prop"] as const).map((kind) => {
                const Icon = KIND_ICON[kind];
                return (
                  <section key={kind} className={x.group}>
                    <header className={x.groupHead}>
                      <h2><Icon size={18} /> {KIND_LABEL[kind]}</h2>
                      <button type="button" className={f.secondary} onClick={() => setEditor({ kind })}><Plus size={16} /> เพิ่ม{KIND_LABEL[kind]}</button>
                    </header>
                    {byKind(kind).length === 0 ? <p className={x.empty}>ยังไม่มี{KIND_LABEL[kind]} {kind === "character" ? "เช่น ขุนอินทร์, ทหารหนุ่ม" : kind === "location" ? "เช่น แนวค่ายอยุธยา" : "เช่น ดาบไทย, ธงทัพ"}</p> : (
                      <div className={x.elGrid}>
                        {byKind(kind).map((el) => {
                          const needsPrepare = ep.filmed && kind === "character" && !!el.imageUrl && !el.prepared && !active(el.imageStatus);
                          const isBusy = active(el.imageStatus) || busy.includes(`image:${el.id}`);
                          return (
                            <article key={el.id} className={x.elCard}>
                              <div className={x.elArt} data-kind={kind}>
                                <ShotArt url={el.imageUrl} label={el.name} onError={() => setReload((n) => n + 1)} />
                                <span className={x.elBadge} data-tone={el.prepared ? "ok" : el.imageStatus === "failed" ? "error" : isBusy ? "work" : "idle"}>
                                  {isBusy ? <><LoaderCircle size={12} className={f.spin} /> กำลังสร้าง</> : el.prepared ? <><Check size={12} /> พร้อมใช้</> : el.imageStatus === "failed" ? "ไม่สำเร็จ" : needsPrepare ? "ต้องเตรียมภาพ" : "ยังไม่มีภาพ"}
                                </span>
                              </div>
                              <div className={x.elBody}>
                                <strong>{kind === "character" ? "@" : kind === "location" ? "#" : ""}{el.name}</strong>
                                <p>{el.spec || <span className={f.muted}>ยังไม่มีคำบรรยาย</span>}</p>
                                {kind === "character" && (
                                  el.voice ? (
                                    <p className={x.voiceTag} title="เสียงของตัวละคร ใช้พากย์บทพูดในทุกช็อต"><Mic size={12} aria-hidden /> {characterVoiceLabel(el.voice)}</p>
                                  ) : (
                                    <button type="button" className={x.voiceAdd} onClick={() => setEditor({ kind, element: el })}><Mic size={12} aria-hidden /> เลือกเสียงพากย์ (ไม่บังคับ)</button>
                                  )
                                )}
                                {el.imageStatus === "failed" && el.failureMessage && <p className={x.error}>{el.failureMessage}</p>}
                                <div className={x.actions}>
                                  {needsPrepare ? (
                                    <button type="button" className={x.act} data-strong="true" disabled={isBusy} onClick={() => imageAction(el, "prepare")}><Wand2 size={13} /> เตรียมภาพสมจริง · {ep.imagePoints}</button>
                                  ) : (
                                    <button type="button" className={x.act} data-strong={!el.imageUrl} disabled={isBusy} onClick={() => imageAction(el, "generate")}><RefreshCw size={13} /> {el.imageUrl ? "สร้างใหม่" : "สร้างภาพ"} · {imageCost(el)}</button>
                                  )}
                                  <button type="button" className={x.act} onClick={() => setEditor({ kind, element: el })} aria-label={`แก้ ${el.name}`}><Pencil size={13} /></button>
                                  <button type="button" className={x.act} disabled={isBusy} onClick={() => removeElement(el)} aria-label={removing === el.id ? `กำลังลบ ${el.name}` : `ลบ ${el.name}`}>{removing === el.id ? <><LoaderCircle size={13} className={f.spin} /> กำลังลบ…</> : <Trash2 size={13} />}</button>
                                </div>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );
              })}
              {ep.filmed && <p className={x.hint}>โหมดสมจริง: ตัวละครที่เป็นคนต้องกดเตรียมภาพสมจริงก่อนสร้างวิดีโอ ระบบจะคุมหน้าในวิดีโอให้ใกล้เคียงภาพตัวละครในทุกช็อต</p>}
              <NextStep ep={ep} step="elements" onStep={setTab} />
            </div>
          )}

          {tab === "studio" && (() => {
            if (shots.length === 0) {
              return (
                <div className={f.panel}>
                  <div className={x.shotEmpty}>
                    <Clapperboard aria-hidden />
                    <h3>ยังไม่มีช็อต</h3>
                    <p>เล่าไอเดียในแชต ผู้ช่วยจะแตกเรื่องเป็นฉากและช็อตให้ หรือเพิ่มช็อตเองก็ได้</p>
                    <button type="button" className={f.secondary} onClick={addShot}><Plus size={16} /> เพิ่มช็อตเอง</button>
                  </div>
                </div>
              );
            }
            const i = Math.min(sel, shots.length - 1);
            const s = shots[i];
            const saved = s.id ? ep.shots.find((o) => o.id === s.id) : undefined;
            const v = saved?.video ?? null;
            const missing = missingElements(s, ep.elements);
            const start = starts[i];
            const lockedByVideo = active(v?.status);
            const speakers = ep.elements.filter((e) => s.characterIds.includes(e.id));
            const outOfRange = !!modelInfo && (s.seconds < modelInfo.minSeconds || s.seconds > modelInfo.maxSeconds);
            const cannot = dirty ? "บันทึกช็อตก่อนสร้างวิดีโอ" : !s.id ? "บันทึกช็อตก่อน" : lockedByVideo ? "" : missing.length ? `ยังไม่พร้อม: ${missing.map((m) => m.name).join(", ")}` : !s.action.trim() ? "ใส่สิ่งที่เกิดขึ้นในช็อตก่อน" : dialogueProblem(s) ? dialogueProblem(s) : refCount(s) > modelRefLimit(videoModel) ? `ภาพอ้างอิงเกิน ${modelRefLimit(videoModel)} ภาพของโมเดลนี้` : outOfRange ? `โมเดลนี้รองรับ ${modelInfo?.minSeconds}–${modelInfo?.maxSeconds} วินาที` : "";
            // A scene is a run of shots joined by "angle" or "continue"; a cut starts the next scene.
            const scenes: number[][] = [];
            shots.forEach((sh, k) => { if (k === 0 || sh.transition === "cut") scenes.push([k]); else scenes[scenes.length - 1].push(k); });
            const sceneOf = scenes.findIndex((sc) => sc.includes(i));
            const shotInScene = scenes[sceneOf].indexOf(i) + 1;
            const elName = (id: string) => ep.elements.find((e) => e.id === id)?.name;
            const videoOf = (sh: ShotDraft) => (sh.id ? ep.shots.find((o) => o.id === sh.id)?.video ?? null : null);
            const stateOf = (sh: ShotDraft): ShotState => {
              const sv = videoOf(sh);
              return sv?.status === "succeeded" ? (sv.stale ? "stale" : sv.draft ? "draft" : "done") : active(sv?.status) ? "work" : sv?.status === "failed" ? "error" : "idle";
            };
            const thumbOf = (sh: ShotDraft) => {
              const sv = videoOf(sh);
              if (sv?.status === "succeeded" && sv.url) return <video src={`${sv.url}#t=0.1`} muted playsInline preload="metadata" aria-hidden />;
              const el = ep.elements.find((e) => e.id === sh.locationId) ?? ep.elements.find((e) => sh.characterIds.includes(e.id));
              return <ShotArt url={el?.imageUrl} label={el?.name ?? "ช็อต"} />;
            };
            const STATE_LABEL = { done: "มีวิดีโอแล้ว", draft: "มี draft แล้ว", stale: "วิดีโอเก่า ต้องสร้างใหม่", work: "กำลังสร้าง", error: "สร้างไม่สำเร็จ", idle: "ยังไม่มีวิดีโอ" } as const;
            const clips = shots.map((sh, k) => {
              const sv = videoOf(sh);
              // With generated dialogue clips, the player plays the clip without dialogue and the lines on top.
              const url = sv?.status === "succeeded" ? (sv.rawUrl && sv.lines.length ? sv.rawUrl : sv.url) : null;
              // The clip's own audio is muted under dubbed lines (the model may still speak them), unless
              // it is the scene's ambience with the model's speech already turned down (separate dub).
              return { url, start: starts[k], seconds: shotLength(sh), trimIn: Math.max(sh.trimIn ?? 0, sh.transition === "continue" && sv?.start === "frame" ? 1 / 24 : 0), muted: !!(sv?.rawUrl && sv.lines.length && !sv.ambience), blend: blends[k] };
            });
            // Where a shot's dialogue lines are now (seconds from the clip start): moved, generated or estimated.
            const linesOf = (sh: ShotDraft) => {
              const sv = videoOf(sh);
              if (sv?.status === "succeeded" && sv.lines.length) {
                const moved = sh.lineAt?.length === sv.lines.length ? sh.lineAt : null;
                return sv.lines.map((l, j) => ({ speaker: elName(l.speakerId) ?? "?", text: l.text, at: moved ? moved[j] : l.at, seconds: l.seconds, real: true, url: l.url, idx: j, auto: false }));
              }
              // Not generated yet: where the server will place each line (its planned start or the estimate).
              const plan = lineSchedule(sh.dialogue, sh.cuts, sh.seconds, elName);
              return sh.dialogue.flatMap((l, idx) => l.line.trim()
                ? [{ speaker: elName(l.speakerId) ?? "?", text: l.line, at: plan[idx].at, seconds: plan[idx].seconds, real: false, url: "", idx, auto: plan[idx].auto }]
                : []);
            };
            // The generated lines on the film timeline, cut to their shot's trimmed span.
            const placed: PlacedLine[] = shots.flatMap((sh, k) => linesOf(sh).filter((l) => l.real).flatMap((l, j) => {
              const clipStart = starts[k] - (sh.trimIn ?? 0);
              const from = Math.max(clipStart + l.at, starts[k]);
              const to = Math.min(clipStart + l.at + l.seconds, starts[k] + shotLength(sh));
              return to - from > 0.05 ? [{ key: `${sh.id ?? k}-${j}-${l.url.split("?")[0]}`, url: l.url, at: from, seconds: to - from, offset: from - (clipStart + l.at) }] : [];
            }));
            const moveShot = (from: number, to: number) => {
              if (to < 0 || to >= shots.length || from === to) return;
              setPlaying(false);
              const next = [...shots];
              const [item] = next.splice(from, 1);
              next.splice(to, 0, item);
              if (next[0].transition !== "cut") next[0] = { ...next[0], transition: "cut" };
              setDrafts(next);
              setSel(to);
            };
            const moveScene = (from: number, to: number) => {
              if (to < 0 || to >= scenes.length || from === to) return;
              setPlaying(false);
              const order = scenes.map((_, n) => n);
              order.splice(to, 0, order.splice(from, 1)[0]);
              const next = order.flatMap((n) => scenes[n].map((k) => shots[k]));
              if (next[0].transition !== "cut") next[0] = { ...next[0], transition: "cut" };
              setDrafts(next);
              setSel(next.indexOf(shots[scenes[from][0]]));
            };
            const hasClip = clips.some((c) => c.url);
            // Seek to a time in the film: selects the shot under it.
            const seekTo = (t: number) => {
              const at = Math.min(Math.max(0, t), total);
              let k = starts.findIndex((st, j) => at < st + shotLength(shots[j]));
              if (k < 0) k = shots.length - 1;
              setSel(k);
              playhead.set(at);
              setSeek((cur) => ({ token: cur.token + 1, at: at - starts[k] }));
            };
            // Clicking a shot or scene in the timeline also points the chat at it.
            const pick = (k: number, sc: PlanScope) => {
              const id = shots[k]?.id;
              if (!id || !ep.planAvailable) return;
              setTarget(id);
              setScope(sc);
            };
            // An audio block was dropped: hear it right away, from where it now starts.
            const playFrom = (t: number) => { seekTo(t); if (hasClip) setPlaying(true); };
            const togglePlay = () => {
              if (playing) { setPlaying(false); return; }
              if (playhead.get() >= total - 0.05) seekTo(0);
              setPlaying(true);
            };
            // One short line under the shot name says why the shot needs attention (full text on hover).
            type Notice = { tone: "warn" | "error" | "muted" | "ok"; text: string; full?: string; action?: { label: string; go: () => void } };
            const names = (list: { name: string }[]) => list.map((m) => m.name).join(", ");
            const notice: Notice | null =
              v?.status === "failed" && v.failureMessage ? { tone: "error", text: "สร้างไม่สำเร็จ", full: `${v.failureMessage}${v.pointsRefunded > 0 ? ` · คืน ${v.pointsRefunded} แต้มแล้ว` : ""}` }
              : v?.mode === "edit" && active(v.status) ? { tone: "muted", text: `กำลังแก้ไขคลิป ${v.progress}%`, full: `แก้: ${v.edit ?? ""} · คลิปเดิมยังเล่นได้จนกว่าจะเสร็จ` }
              : v?.status === "succeeded" && v.editFailed ? { tone: "error", text: "แก้ไขคลิปไม่สำเร็จ", full: v.editFailed }
              : missing.length > 0 && !dirty ? { tone: "warn", text: `${names(missing)} ยังไม่มีภาพ`, action: { label: "ไปแก้", go: () => setTab("elements") } }
              : v?.stale ? (v.voice === "overlap"
                ? { tone: "warn", text: "เสียงพากย์ซ้อน ต้องสร้างใหม่", full: "เสียงพากย์ซ้อนกับเสียงพูดจากโมเดลวิดีโอ กรุณาสร้างวิดีโอช็อตนี้ใหม่ (ช็อตที่มีบทพูดจะสร้างแบบไม่มีเสียงจากโมเดลแล้ว)" }
                : { tone: "warn", text: "แก้หลังสร้างคลิป ต้องสร้างใหม่", full: "ช็อตหรือองค์ประกอบถูกแก้หลังสร้างคลิป" })
              : v?.status === "succeeded" && v.voice === "updating" ? { tone: "muted", text: "กำลังอัปเดตเสียงพากย์…" }
              : v?.status === "succeeded" && v.voice === "outdated" ? { tone: "warn", text: "เสียงพากย์ยังเป็นของเดิม", full: "เสียงตัวละครหรือบทพูดเปลี่ยนหลังสร้างคลิป กด “อัปเดตเสียง” เพื่อพากย์ใหม่ทับคลิปเดิม ไม่ต้องสร้างวิดีโอใหม่ (ปากยังขยับตามจังหวะเดิม บทที่ยาวขึ้นมากอาจไม่ตรงปาก)" }
              : v?.status === "succeeded" && v.voice === "failed" ? { tone: "error", text: "อัปเดตเสียงไม่สำเร็จ", full: v.voiceMessage ?? undefined }
              : v?.status === "succeeded" && v.voice === "legacy" && v.speech !== "native" ? { tone: "warn", text: "คลิปรุ่นเก่า เปลี่ยนเสียงต้องสร้างใหม่", full: "คลิปนี้สร้างก่อนระบบแยกเสียงพากย์ ถ้าเปลี่ยนเสียงตัวละคร ต้องสร้างวิดีโอช็อตนี้ใหม่" }
              : cannot && !lockedByVideo ? { tone: "muted", text: cannot }
              : v?.status === "succeeded" && s.transition === "continue" && v.start === "reference" ? { tone: "warn", text: "ต่อภาพไม่สำเร็จ ภาพอาจกระโดด", full: "บริการไม่รับเฟรมสุดท้ายของช็อตก่อน (มักเป็นเพราะใบหน้าสมจริง) คลิปนี้จึงสร้างจากภาพอ้างอิงแทน ไม่ได้เริ่มจากภาพสุดท้ายของช็อตก่อน ลองสร้างใหม่ หรือเปลี่ยนเป็น “เปลี่ยนมุมกล้อง”" }
              : v?.status === "succeeded" && s.transition === "continue" && v.start === "loose" ? { tone: "warn", text: "ต่อภาพแบบหลวม (มีบทพูด)", full: "ช็อตที่มีเสียงพูดส่งเฟรมสุดท้ายของช็อตก่อนได้แค่เป็นภาพอ้างอิง ไม่ใช่ภาพแรก มุม ระยะ หรือซ้ายขวาจึงอาจคลาดได้" }
              : v?.status === "succeeded" && v.mode === "edit" ? { tone: "ok", text: "แก้ไขคลิปแล้ว", full: v.edit ? `แก้ล่าสุด: ${v.edit}` : "คลิปนี้คือผลที่แก้แล้ว" }
              : null;
            const xp = ep.export;
            const exporting = active(xp?.status) || busy.includes("export");
            return (
              <div className={x.studio} data-details={detailsOpen || undefined} onKeyDown={(e) => {
                const tag = (e.target as HTMLElement).tagName;
                if (e.key === " " && !["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(tag)) { e.preventDefault(); if (hasClip) togglePlay(); }
              }}>
                <header className={x.studioHead}>
                  <div>
                    <strong>{ep.story?.title || title}</strong>
                    <span className={`${f.stats} ${x.headStats}`}>
                      <span data-ok={total > 0}><Clock size={13} /> {clock(Math.round(total))}</span>
                      <span>{scenes.length} ฉาก · {shots.length} ช็อต</span>
                      <span>{ep.shots.filter((o) => o.video?.status === "succeeded" && !o.video.stale).length} คลิปพร้อม</span>
                      {dirty ? <span data-warn="true">ยังไม่บันทึก</span> : working ? <span><LoaderCircle size={12} className={f.spin} /> กำลังสร้าง…</span> : null}
                    </span>
                  </div>
                  {dirty && (
                    <>
                      <button type="button" className={x.ghostBtn} disabled={saving} onClick={() => setDrafts(null)}>ยกเลิกการแก้</button>
                      <button type="button" className={x.primaryBtn} disabled={saving} onClick={save}>{saving ? <LoaderCircle size={15} className={f.spin} /> : <Save size={15} />} บันทึกช็อต</button>
                    </>
                  )}
                  {readyShots.length > 0 && !dirty && (
                    <button type="button" className={x.ghostBtn} disabled={busy.includes("bulk-videos")} onClick={videoAll}>
                      <Play size={14} /> {newKind === "draft" ? "draft" : "สร้าง"}ทุกช็อตที่พร้อม ({readyShots.length}) · {bulkVideoCost}
                    </button>
                  )}
                  {xp?.status === "succeeded" && !xp.stale && <span className={x.exportState}>รวมล่าสุดแล้ว</span>}
                  {xp?.stale && <span className={x.exportState} data-tone="warn">มีการแก้หลัง export ล่าสุด</span>}
                  <button type="button" className={x.primaryBtn} onClick={() => setExportOpen(true)}>
                      {exporting ? <LoaderCircle size={15} className={f.spin} /> : xp?.status === "succeeded" && !xp.stale ? <Download size={15} /> : <Film size={15} />}
                      {exporting ? ` กำลังรวม ${xp?.progress ?? 0}%` : xp?.status === "succeeded" && !xp.stale ? " ดาวน์โหลดภาพยนตร์" : " Export"}
                    </button>
                </header>
                {detailsOpen && (
                  <aside ref={drawerRef} id="film-shot-sidebar" className={`${x.inspector} ${x.sidebar}`} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); showDetails(false); } }} aria-label={`รายละเอียด ฉาก ${sceneOf + 1} · ช็อต ${shotInScene}`}>
                  <header className={x.inspHead}>
                    <div><strong>ฉาก {sceneOf + 1} · ช็อต {shotInScene}</strong><small>{clock(Math.floor(start))}–{clock(Math.floor(start + shotLength(s)))}{s.locationId ? ` · #${elName(s.locationId) ?? ""}` : ""}</small></div>
                    <span className={x.inspTools}>
                      {s.id && ep.planAvailable && <button type="button" className={x.icon} aria-pressed={target === s.id} disabled={dirty || lockedByVideo} title={dirty ? "บันทึกช็อตก่อน" : "พิมพ์ในแชตเพื่อแก้เฉพาะช็อตนี้"} aria-label="แก้ช็อตนี้ด้วยแชต" onClick={() => { setTarget(target === s.id ? null : s.id ?? null); setScope("shot"); document.getElementById("film-chat")?.focus(); }}><MessagesSquare size={15} /></button>}
                      <button type="button" className={x.icon} aria-label="ย้ายไปก่อนหน้า" title="ย้ายไปก่อนหน้า" disabled={i === 0} onClick={() => move(i, -1)}><ChevronLeft size={16} /></button>
                      <button type="button" className={x.icon} aria-label="ย้ายไปถัดไป" title="ย้ายไปถัดไป" disabled={i === shots.length - 1} onClick={() => move(i, 1)}><ChevronRight size={16} /></button>
                      <button type="button" className={x.icon} aria-label="ลบช็อต" title="ลบช็อต" disabled={lockedByVideo} onClick={() => removeShot(i)}><Trash2 size={15} /></button>
                      <button type="button" className={x.icon} aria-label="ปิดรายละเอียดช็อต" title="ปิด (Esc)" onClick={() => showDetails(false)}><PanelLeftClose size={15} /></button>
                    </span>
                  </header>
                  <div className={x.inspTabs} role="tablist" aria-label="ส่วนของช็อต">
                    {([["shot", "รายละเอียดช็อตและฉาก"], ["cast", `ตัวละครและบทพูด${s.dialogue.length ? ` (${s.dialogue.length})` : ""}`]] as const).map(([id, label]) => (
                      <button key={id} type="button" role="tab" aria-selected={inspTab === id} onClick={() => setInspTab(id)}>{label}</button>
                    ))}
                  </div>
                  <div className={x.langRow}>
                    <div className={x.langSwitch} role="radiogroup" aria-label="ภาษาของรายละเอียดช็อต">
                      {([["th", "ไทย"], ["en", "EN"]] as const).map(([l, label]) => (
                        <button key={l} type="button" role="radio" aria-checked={lang === l} onClick={() => chooseLang(l)}>{label}</button>
                      ))}
                    </div>
                    <small>
                      {lang === "th"
                        ? translating ? <><LoaderCircle size={11} className={f.spin} aria-hidden /> กำลังแปลเป็นไทย…</> : translateFailed ? "แปลไม่สำเร็จ แสดงต้นฉบับภาษาอังกฤษ" : "แสดงเป็นไทย · ระบบส่งภาษาอังกฤษให้โมเดลเสมอ แก้เป็นไทยได้ จะแปลเป็นอังกฤษตอนบันทึก"
                        : "ข้อความที่ส่งให้โมเดลจริง (ภาษาอังกฤษ)"}
                    </small>
                  </div>
                  <div className={x.fields} data-tabbed role="tabpanel" aria-label={`ข้อมูล ฉาก ${sceneOf + 1} · ช็อต ${shotInScene}`}>
                    <Fold title="ตัวละครในช็อต" count={`${s.characterIds.length}/${MAX_CHARACTERS}`} preview={speakers.map((e) => e.name).join(", ")} hidden={inspTab !== "cast"} {...fold("cast")}>
                      {refCount(s) > modelRefLimit(videoModel) && (
                        <p className={x.hint} role="alert" style={{ color: "var(--danger, #c0392b)" }}>
                          ช็อตนี้ใช้ภาพอ้างอิง {refCount(s)} ภาพ (ตัวละคร สถานที่และของ) แต่{modelInfo?.label ?? "โมเดลที่เลือก"}รับได้ {modelRefLimit(videoModel)} ภาพ · เลือก Seedance 2.5 หรือลดองค์ประกอบ
                        </p>
                      )}
                      <div className={x.refRow}>
                        <span className={x.refLabel}><Users size={13} aria-hidden /> ตัวละคร</span>
                        <div className={x.refChips}>
                          {byKind("character").map((e) => {
                            const on = s.characterIds.includes(e.id);
                            return <button key={e.id} type="button" className={x.chip} aria-pressed={on} disabled={lockedByVideo || (!on && s.characterIds.length >= MAX_CHARACTERS)} onClick={() => edit(i, { characterIds: on ? s.characterIds.filter((c) => c !== e.id) : [...s.characterIds, e.id], dialogue: on ? s.dialogue.filter((l) => l.speakerId !== e.id) : s.dialogue })}>{on && <Check size={12} aria-hidden />}{e.name}</button>;
                          })}
                          {byKind("character").length === 0 && <button type="button" className={x.link} onClick={() => setTab("elements")}>เพิ่มตัวละครก่อน</button>}
                        </div>
                      </div>
                    </Fold>

                    <Fold title="เกิดอะไรขึ้น" preview={shown(s.action) || "ยังไม่ได้ใส่สิ่งที่เกิดขึ้นในช็อต"} hidden={inspTab !== "shot"} {...fold("what")}>
                      <label className={x.field}><span>การกระทำ / ลำดับการเคลื่อนไหว</span>
                        <textarea maxLength={2000} disabled={lockedByVideo} value={shown(s.action)} placeholder="เช่น ทหารหนุ่มวิ่งขึ้นบันไดไม้ หยุดตรงหน้าขุนอินทร์ ก้มหัวรายงาน ขุนอินทร์ค่อย ๆ หันมา" onChange={(e) => edit(i, { action: e.target.value })} />
                      </label>
                      <label className={x.field}><span>กล้อง</span>
                        <textarea maxLength={300} disabled={lockedByVideo} value={shown(s.camera)} placeholder="เช่น tracking ตามขึ้นบันได แล้วหยุดเป็น over-the-shoulder" onChange={(e) => edit(i, { camera: e.target.value })} />
                      </label>
                      <label className={x.field}><span>ตำแหน่งและท่าทาง (blocking) · ใช้ต่อทุกช็อตในฉาก กันซ้ายขวาสลับ นั่ง/ยืนไม่ต่อเนื่อง</span>
                        <textarea maxLength={600} disabled={lockedByVideo} value={shown(s.blocking)} placeholder="เช่น @มิว: screen-left, seated at her desk, facing right; @บอส: screen-right, standing, facing left" onChange={(e) => edit(i, { blocking: e.target.value })} />
                      </label>
                      {(s.cuts?.length ?? 0) === 0 && (
                        <div className={x.cutAdd}>
                          <button type="button" disabled={lockedByVideo || s.seconds < 1} onClick={() => { const c = filmSplitShot(s.seconds, s.camera ?? "", s.action ?? ""); if (c) edit(i, { cuts: c }); }}>
                            + แบ่งช็อตเป็นช่วง (ตัดมุมกล้องในคลิปเดียว)
                          </button>
                          <small>เช่น โคลสอัพหน้าแต่ละคนก่อนพูด · โมเดลตัดภาพระหว่างช่วงเองในคลิปเดียว ไม่เสียแต้มเพิ่ม</small>
                        </div>
                      )}
                      {(s.cuts?.length ?? 0) > 0 && (() => {
                        const { spans, timed } = filmCutSpans(s.cuts!, s.seconds);
                        const angles = filmHardCuts(s.cuts);
                        const secs = (v: number) => `${Math.round(v * 2) / 2}`;
                        // Moving a segment's end moves the next segment's start with it.
                        const setEnd = (k: number, to: number) => edit(i, { cuts: s.cuts!.map((o, j) => j === k ? { ...o, to } : j === k + 1 ? { ...o, from: to } : o) });
                        return (
                        <div className={x.field}><span>{angles === 1 ? `ไทม์ไลน์ในช็อตนี้ (${s.cuts!.length} จังหวะ) · กล้องเดียวต่อเนื่อง ไม่ตัดภาพ` : `ไทม์ไลน์ในช็อตนี้ (${s.cuts!.length} ช่วง · ${angles} มุมกล้อง) · โมเดลตัดภาพระหว่างมุมเองในคลิปเดียว`}</span>
                          {s.cuts!.map((c, k) => (
                            <div key={k} className={x.cutRow}>
                              <b aria-hidden title={`${timed ? "" : "ประมาณ "}${clock(Math.floor(spans[k][0]))}–${clock(Math.ceil(spans[k][1]))} ในคลิป`}>{k + 1}</b>
                              <div className={x.cutMeta}>
                                <button type="button" className={x.cutRemove} disabled={lockedByVideo} title={s.cuts!.length <= 2 ? "รวมกลับเป็นช็อตเดียว ไม่แบ่งช่วง" : "ลบช่วงนี้ (เวลาไปรวมกับช่วงก่อนหน้า)"} aria-label={`ลบช่วง ${k + 1}`}
                                  onClick={() => edit(i, { cuts: filmRemoveCut(s.cuts!, s.seconds, k) })}>ลบ</button>
                                <small>{timed ? "" : "ประมาณ "}วินาที {secs(spans[k][0])}–{secs(spans[k][1])}</small>
                                {timed && k < s.cuts!.length - 1 && (
                                  <label><small>จบที่วินาที</small>
                                    <input type="number" step={0.5} min={spans[k][0] + 0.5} max={spans[k + 1][1] - 0.5} disabled={lockedByVideo} value={c.to ?? 0} aria-label={`วินาทีที่ช่วง ${k + 1} จบ`}
                                      onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v >= spans[k][0] + 0.5 && v <= spans[k + 1][1] - 0.5) setEnd(k, v); }} />
                                  </label>
                                )}
                                {k > 0 && (
                                  // How this segment starts: a hard cut to a new angle, or the same camera going on.
                                  <span className={x.cutMode} role="radiogroup" aria-label={`ช่วง ${k + 1} เริ่มอย่างไร`}>
                                    <button type="button" role="radio" aria-checked={!c.same} disabled={lockedByVideo} title="ตัดภาพไปมุมกล้องใหม่ตอนเริ่มช่วงนี้ (เช่น โคลสอัพหน้าคนที่จะพูด)"
                                      onClick={() => edit(i, { cuts: s.cuts!.map((o, j) => j === k ? { ...o, same: false } : o) })}>ตัดไปมุมใหม่</button>
                                    <button type="button" role="radio" aria-checked={!!c.same} disabled={lockedByVideo} title="กล้องเดิมถ่ายต่อเนื่อง ไม่ตัดภาพ"
                                      onClick={() => edit(i, { cuts: s.cuts!.map((o, j) => j === k ? { ...o, same: true } : o) })}>กล้องเดิม</button>
                                  </span>
                                )}
                              </div>
                              <label><small>กล้อง</small>
                                <textarea maxLength={200} rows={1} disabled={lockedByVideo} value={shown(c.camera)} aria-label={`กล้องช็อตย่อย ${k + 1}`} onChange={(e) => edit(i, { cuts: s.cuts!.map((o, j) => j === k ? { ...o, camera: e.target.value } : o) })} />
                              </label>
                              <label><small>สิ่งที่เกิดขึ้น</small>
                                <textarea maxLength={500} rows={1} disabled={lockedByVideo} value={shown(c.action)} aria-label={`การกระทำช็อตย่อย ${k + 1}`} onChange={(e) => edit(i, { cuts: s.cuts!.map((o, j) => j === k ? { ...o, action: e.target.value } : o) })} />
                              </label>
                            </div>
                          ))}
                          {s.cuts!.length < 8 && (
                            <div className={x.cutAdd}>
                              <button type="button" disabled={lockedByVideo || !filmAddCut(s.cuts!, s.seconds)} title="แบ่งช่วงที่ยาวที่สุดครึ่งหนึ่ง ช่วงใหม่ตัดไปมุมกล้องใหม่" onClick={() => { const c = filmAddCut(s.cuts!, s.seconds); if (c) edit(i, { cuts: c }); }}>+ เพิ่มช่วง</button>
                              <small>ช่วงที่ยังไม่ใส่ “สิ่งที่เกิดขึ้น” จะถูกตัดทิ้งตอนบันทึก</small>
                            </div>
                          )}
                        </div>
                        );
                      })()}
                    </Fold>

                    <Fold title="สถานที่และของสำคัญ" preview={[s.locationId, ...s.propIds].map((id) => elName(id)).filter(Boolean).join(", ")} hidden={inspTab !== "shot"} {...fold("place")}>
                      <div className={x.refRow}>
                        <span className={x.refLabel}><MapPin size={13} aria-hidden /> สถานที่</span>
                        <div className={x.refChips}>
                          {byKind("location").map((e) => <button key={e.id} type="button" className={x.chip} aria-pressed={s.locationId === e.id} disabled={lockedByVideo} onClick={() => edit(i, { locationId: s.locationId === e.id ? "" : e.id })}>{s.locationId === e.id && <Check size={12} aria-hidden />}{e.name}</button>)}
                          {byKind("location").length === 0 && <span className={f.muted}>—</span>}
                        </div>
                      </div>
                      <div className={x.refRow}>
                        <span className={x.refLabel}><Package size={13} aria-hidden /> ของสำคัญ</span>
                        <div className={x.refChips}>
                          {byKind("prop").map((e) => {
                            const on = s.propIds.includes(e.id);
                            return <button key={e.id} type="button" className={x.chip} aria-pressed={on} disabled={lockedByVideo || (!on && s.propIds.length >= 3)} onClick={() => edit(i, { propIds: on ? s.propIds.filter((c) => c !== e.id) : [...s.propIds, e.id] })}>{on && <Check size={12} aria-hidden />}{e.name}</button>;
                          })}
                          {byKind("prop").length === 0 && <span className={f.muted}>—</span>}
                        </div>
                      </div>
                    </Fold>

                    <Fold title="บทพูด" count={s.dialogue.length ? `${s.dialogue.length}/6` : undefined} preview={s.dialogue.map((l) => l.line).join(" · ")} hidden={inspTab !== "cast"} {...fold("lines")}>
                      {s.dialogue.length > 0 && (() => {
                        // Spoken length against what the shot's seconds can hold (the model rushes and slurs past it).
                        const n = dialogueChars(s.dialogue), max = dialogueBudget(s.seconds), problem = dialogueProblem(s);
                        return <p className={x.hint} role={problem ? "alert" : undefined} style={problem ? { color: "var(--danger, #c0392b)" } : undefined}>
                          ความยาวบท {n}/{max} ตัวอักษร (ช็อต {s.seconds} วิ){problem ? ` · ${problem}` : " · พอดีกับช็อต"}
                        </p>;
                      })()}
                      {s.dialogue.map((l, k) => (
                        <div key={k} className={x.line}>
                          <div className={x.lineHead}>
                            <select aria-label="ผู้พูด" value={l.speakerId} disabled={lockedByVideo} onChange={(e) => edit(i, { dialogue: s.dialogue.map((o, m) => (m === k ? { ...o, speakerId: e.target.value } : o)) })}>
                              {speakers.map((sp) => <option key={sp.id} value={sp.id}>{sp.name}</option>)}
                            </select>
                            <select aria-label="อารมณ์ของบรรทัดนี้" title="อารมณ์ของเสียงในบรรทัดนี้ (ผู้ช่วยเลือกให้ตามช็อตและฉาก)" value={l.emotion ?? ""} disabled={lockedByVideo} onChange={(e) => edit(i, { dialogue: s.dialogue.map((o, m) => (m === k ? { ...o, emotion: e.target.value } : o)) })}>
                              <option value="">อารมณ์ตามตัวละคร</option>
                              {LINE_EMOTIONS.map((em) => <option key={em} value={em}>{em}</option>)}
                            </select>
                            <input aria-label="น้ำเสียง" maxLength={120} disabled={lockedByVideo} value={shown(l.delivery)} placeholder="น้ำเสียง เช่น หอบ ตื่นตระหนก" onChange={(e) => edit(i, { dialogue: s.dialogue.map((o, m) => (m === k ? { ...o, delivery: e.target.value } : o)) })} />
                            <label className={x.lineAt} title="วินาทีที่เริ่มพูดในช็อต (ละเอียดถึงมิลลิวินาที) · เสียงพากย์จะวางตรงนี้และภาพจะขยับปากตามเวลานี้ · ว่าง = ให้ระบบวางต่อจากบรรทัดก่อน">
                              <small>พูดที่</small>
                              <input type="number" step={0.001} min={0} max={s.seconds} disabled={lockedByVideo} value={l.at ? l.at : ""} placeholder={`อัตโนมัติ ~${lineSchedule(s.dialogue, s.cuts, s.seconds, (id) => ep.elements.find((e) => e.id === id)?.name)[k]?.at ?? 0.4}`} aria-label="วินาทีที่เริ่มพูด"
                                onChange={(e) => { const v = e.target.value === "" ? 0 : Math.round(Number(e.target.value) * 1000) / 1000; if (Number.isFinite(v)) edit(i, { dialogue: s.dialogue.map((o, m) => (m === k ? { ...o, at: Math.min(Math.max(0, v), s.seconds) } : o)) }); }} />
                              <small>วิ (ถึง 0.001)</small>
                            </label>
                            <button type="button" className={x.icon} aria-label="ลบบทพูด" disabled={lockedByVideo} onClick={() => edit(i, { dialogue: s.dialogue.filter((_, m) => m !== k) })}><X size={14} /></button>
                          </div>
                          <textarea aria-label="บทพูด" maxLength={300} disabled={lockedByVideo} value={l.line} placeholder="ท่านขุน! ข้าศึกมากันเต็มทุ่งแล้ว!" onChange={(e) => edit(i, { dialogue: s.dialogue.map((o, m) => (m === k ? { ...o, line: e.target.value } : o)) })} />
                        </div>
                      ))}
                      {(() => {
                        // A separate dub track: its lines can be moved in the clip without a new video.
                        const sv = s.id ? ep.shots.find((o) => o.id === s.id)?.video ?? null : null;
                        if (!sv || sv.status !== "succeeded" || !sv.lines.length || sv.speech === "native") return null;
                        const at = s.lineAt?.length === sv.lines.length ? s.lineAt : sv.lines.map((l) => l.at);
                        const move = (k: number, v: number) => {
                          const max = Math.max(0, s.seconds - 0.2);
                          // Millisecond steps: lip sync is judged frame by frame.
                          const next = at.map((a, j) => (j === k ? Math.round(Math.min(max, Math.max(0, v)) * 1000) / 1000 : a));
                          edit(i, { lineAt: next });
                        };
                        return (
                          <div className={x.field}><span>ตำแหน่งเสียงพากย์ในคลิป (วินาที ละเอียดถึง 0.001) · ปุ่มขยับทีละ 10 มิลลิวินาที กด Shift ค้างทีละ 100 · ไม่ต้องสร้างวิดีโอใหม่</span>
                            {sv.lines.map((l, k) => (
                              <div key={k} className={x.lineTime}>
                                <small>{elName(l.speakerId) ?? "?"}: {l.text.length > 28 ? `${l.text.slice(0, 28)}…` : l.text}</small>
                                <button type="button" className={x.icon} title="เร็วขึ้น 10 ms (Shift = 100 ms)" aria-label={`เลื่อนบรรทัด ${k + 1} เร็วขึ้น 10 มิลลิวินาที`} onClick={(e) => move(k, at[k] - (e.shiftKey ? 0.1 : 0.01))}>−</button>
                                <input type="number" step={0.001} min={0} max={s.seconds} value={at[k]} aria-label={`บรรทัด ${k + 1} เริ่มที่วินาที`} onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) move(k, v); }} />
                                <button type="button" className={x.icon} title="ช้าลง 10 ms (Shift = 100 ms)" aria-label={`เลื่อนบรรทัด ${k + 1} ช้าลง 10 มิลลิวินาที`} onClick={(e) => move(k, at[k] + (e.shiftKey ? 0.1 : 0.01))}>+</button>
                                <small>ยาว {l.seconds.toFixed(3)} วิ</small>
                              </div>
                            ))}
                            {s.lineAt?.length ? <button type="button" className={x.addLine} onClick={() => edit(i, { lineAt: [] })}>กลับตำแหน่งเดิม</button> : null}
                          </div>
                        );
                      })()}
                      <button type="button" className={x.addLine} disabled={lockedByVideo || speakers.length === 0 || s.dialogue.length >= 6} onClick={() => edit(i, { dialogue: [...s.dialogue, { speakerId: speakers[0]?.id ?? "", line: "", delivery: "" }] })}>
                        <Plus size={14} /> {speakers.length === 0 ? "เลือกตัวละครในช็อตก่อนเพิ่มบทพูด" : "เพิ่มบทพูด"}
                      </button>
                    </Fold>

                    <Fold title="เสียงประกอบ" preview={shown(s.audio)} hidden={inspTab !== "shot"} {...fold("audio")}>
                      {s.dialogue.length > 0 && <p className={x.hint}>{speech === "dub" ? "โหมดเสียงพากย์แยก: โมเดลสร้างเสียงประกอบนี้ (บรรยากาศและเอฟเฟกต์) ตามเดิม แต่ไม่สร้างเสียงพูดและเพลง เสียงพากย์วางแยกเป็นอีกแทร็ก" : "ช็อตที่มีบทพูดสร้างวิดีโอแบบไม่มีเสียงจากโมเดล เพื่อไม่ให้เสียงพูดซ้อนกับเสียงพากย์ของตัวละคร จึงจะไม่มีเสียงประกอบนี้ในคลิป"}</p>}
                      <label className={x.field}>
                        <textarea aria-label="เสียงประกอบ" maxLength={600} disabled={lockedByVideo} value={shown(s.audio)} placeholder="เช่น เสียงฝีเท้าบนไม้ เสียงหอบ กลองศึกไกล ๆ" onChange={(e) => edit(i, { audio: e.target.value })} />
                      </label>
                      <p className={x.hint}>เสียงจากคลังใส่ได้ที่แถว “เสียงจากคลัง” บนไทม์ไลน์ กี่เสียงก็ได้</p>
                    </Fold>

                    <Fold title="การเปิดช็อต" preview={`${s.transition === "cut" ? "เริ่มฉากใหม่" : s.transition === "angle" ? "เปลี่ยนมุมกล้อง" : "ต่อภาพจากช็อตก่อน"} · ${s.seconds} วิ`} hidden={inspTab !== "shot"} {...fold("opening")}>
                      <div className={x.choices} role="radiogroup" aria-label="การต่อภาพ">
                        <button type="button" role="radio" aria-checked={s.transition === "cut"} className={x.choice} disabled={lockedByVideo} onClick={() => edit(i, { transition: "cut" })}>
                          <Scissors size={16} aria-hidden /><span><strong>เริ่มฉากใหม่</strong><small>ตัดภาพไปเหตุการณ์หรือสถานที่ใหม่</small></span>
                        </button>
                        <button type="button" role="radio" aria-checked={s.transition === "angle"} className={x.choice} disabled={i === 0 || lockedByVideo} onClick={() => edit(i, { transition: "angle" })}>
                          <Camera size={16} aria-hidden /><span><strong>เปลี่ยนมุมกล้อง (ฉากเดิม)</strong><small>{i === 0 ? "ช็อตแรกต้องเริ่มฉากใหม่" : "คลิปแยกของตัวเอง ตัดภาพไปอีกมุมของเหตุการณ์เดียวกัน"}</small></span>
                        </button>
                        <button type="button" role="radio" aria-checked={s.transition === "continue"} className={x.choice} disabled={i === 0 || lockedByVideo} onClick={() => edit(i, { transition: "continue" })}>
                          <Link2 size={16} aria-hidden /><span><strong>ต่อภาพจาก{i > 0 ? positionLabel(shots, i - 1) : "ช็อตก่อน"}</strong><small>{i === 0 ? "ช็อตแรกต้องเริ่มฉากใหม่" : "ไม่ตัดภาพ ใช้เฟรมสุดท้ายของช็อตก่อนเป็นภาพแรก"}</small></span>
                        </button>
                      </div>
                      {s.transition === "continue" && i > 0 && (() => {
                        const prev = shots[i - 1];
                        const notes = [
                          s.dialogue.length > 0 ? "ช็อตต่อภาพที่มีบทพูดใช้เสียงพากย์ทับเสมอ (บริการรับเสียงคู่กับภาพแรกไม่ได้): ภาพต่อตรงจากช็อตก่อน ปากขยับตามจังหวะแต่ไม่ตรงคำ ถ้าต้องการปากตรง ให้ใช้ “เปลี่ยนมุมกล้อง”" : "",
                          (prev.trimOut ?? 0) > 0 ? `${positionLabel(shots, i - 1)} ถูกตัดท้าย ${prev.trimOut} วิ ภาพสุดท้ายที่ใช้ต่อจึงไม่ใช่ภาพที่เห็นตอนเล่น รอยต่อจะกระโดด` : "",
                          (s.trimIn ?? 0) > 0 ? `ช็อตนี้ถูกตัดหัว ${s.trimIn} วิ ภาพเปิดจึงไม่ต่อจากช็อตก่อน` : "",
                          s.blend && s.blend !== "none" ? "ช็อตนี้ตั้งรอยต่อเอง ภาพสองช็อตจะซ้อนกันตรงรอยต่อ" : "",
                        ].filter(Boolean);
                        return notes.length > 0 ? <div className={x.hint} role="note">{notes.map((t) => <p key={t}>⚠ {t}</p>)}</div> : null;
                      })()}
                      <label className={x.inline}>ความยาว
                        {(() => {
                          // Typed freely (a half-typed "2" on the way to "25" is kept), clamped on blur.
                          const lo = Math.max(SECONDS_MIN, modelInfo?.minSeconds ?? SECONDS_MIN), hi = Math.min(SECONDS_MAX, modelInfo?.maxSeconds ?? SECONDS_MAX);
                          const set = (n: number) => { const fits = (s.trimIn ?? 0) + (s.trimOut ?? 0) <= n - 1; edit(i, { seconds: n, ...(fits ? {} : { trimIn: 0, trimOut: 0 }) }); };
                          return <>
                            <input type="number" inputMode="numeric" min={lo} max={hi} step={1} style={{ width: "5.5em" }} disabled={lockedByVideo} value={s.seconds || ""} aria-describedby={`shot-seconds-${i}`}
                              onChange={(e) => { const n = Math.trunc(Number(e.target.value)); if (e.target.value === "") set(0); else if (Number.isFinite(n) && n >= 0 && n <= 99) set(n); }}
                              onBlur={() => { if (s.seconds < lo || s.seconds > SECONDS_MAX) set(Math.min(Math.max(s.seconds, lo), hi)); }} />
                            <small id={`shot-seconds-${i}`}>วินาที ({lo}–{hi}{modelInfo ? ` · ${modelInfo.label}` : ""})</small>
                          </>;
                        })()}
                      </label>
                        <div className={x.trims}>
                          <label>ตัดหัว (วินาที)
                            <input type="number" min={0} step={0.1} max={Math.max(0, s.seconds - 1 - (s.trimOut ?? 0))} value={s.trimIn ?? 0} onChange={(e) => { const n = Math.round(Math.max(0, Number(e.target.value) || 0) * 10) / 10; if (n + (s.trimOut ?? 0) <= s.seconds - 1) edit(i, { trimIn: n }); }} />
                          </label>
                          <label>ตัดท้าย (วินาที)
                            <input type="number" min={0} step={0.1} max={Math.max(0, s.seconds - 1 - (s.trimIn ?? 0))} value={s.trimOut ?? 0} onChange={(e) => { const n = Math.round(Math.max(0, Number(e.target.value) || 0) * 10) / 10; if (n + (s.trimIn ?? 0) <= s.seconds - 1) edit(i, { trimOut: n }); }} />
                          </label>
                        </div>
                        <p className={x.hint}>ตัดหัวท้ายไม่ต้องสร้างวิดีโอใหม่ ใช้ทั้งตอนเล่นและตอน export ลากขอบช็อตใน timeline ก็ได้</p>
                    </Fold>

                    <Fold title="เอฟเฟกต์รอยต่อ" preview={blends[i] ? `${filmBlendLabel(blends[i]!.name)} ${blends[i]!.seconds} วิ` : "ตัดชน"} hidden={inspTab !== "shot"} {...fold("blend")}>
                      {(() => {
                        const own = s.blend ?? "";
                        const into = blends[i];
                        const shownSeconds = own && own !== "none" ? (s.blendSeconds || FILM_BLEND_DEFAULT_SECONDS) : 0;
                        const setSeconds = (raw: string) => {
                          const n = Math.round(Number(raw) * 10) / 10;
                          if (Number.isFinite(n)) edit(i, { blendSeconds: Math.min(FILM_BLEND_MAX_SECONDS, Math.max(FILM_BLEND_MIN_SECONDS, n)) });
                        };
                        const defaultLabel = ep.blend ? `${filmBlendLabel(ep.blend.name)} ${ep.blend.seconds} วิ` : "ตัดชน";
                        // Pictures of the shot before and this one, so the examples show this very cut.
                        const art = (sh: ShotDraft | undefined) => sh ? (ep.elements.find((e) => e.id === sh.locationId) ?? ep.elements.find((e) => sh.characterIds.includes(e.id)))?.imageUrl ?? null : null;
                        const shotOptions: BlendOption[] = [
                          { id: "", label: "ตามค่าทั้งเรื่อง", preview: ep.blend?.name ?? "none", note: defaultLabel },
                          { id: "none", label: "ตัดชน", note: "ไม่มีเอฟเฟกต์" },
                          ...BLEND_OPTIONS,
                        ];
                        const allOptions: BlendOption[] = [{ id: "", label: "ตัดชน", preview: "none", note: "ไม่มีเอฟเฟกต์" }, ...BLEND_OPTIONS];
                        const all = blendScope === "all" || i === 0;
                        return <>
                          <div className={x.segmented} role="tablist" aria-label="ตั้งรอยต่อของ">
                            <button type="button" role="tab" aria-selected={!all} disabled={i === 0} onClick={() => setBlendScope("shot")}>เข้าช็อตนี้</button>
                            <button type="button" role="tab" aria-selected={all} onClick={() => setBlendScope("all")}>ทั้งเรื่อง</button>
                          </div>
                          {!all ? <>
                            <BlendPicker label="เอฟเฟกต์ตอนเข้าช็อตนี้" value={own} options={shotOptions} a={art(shots[i - 1])} b={art(s)}
                              onChange={(id) => edit(i, { blend: id, blendSeconds: id && id !== "none" ? s.blendSeconds || FILM_BLEND_DEFAULT_SECONDS : 0 })} />
                            {shownSeconds > 0 && (
                              <label className={x.inline}>ยาว
                                <input type="number" inputMode="decimal" min={FILM_BLEND_MIN_SECONDS} max={FILM_BLEND_MAX_SECONDS} step={0.1} style={{ width: "5.5em" }} value={shownSeconds} onChange={(e) => setSeconds(e.target.value)} />
                                <small>วินาที ({FILM_BLEND_MIN_SECONDS}–{FILM_BLEND_MAX_SECONDS})</small>
                              </label>
                            )}
                            <p className={x.hint} id={`shot-blend-${i}`}>
                              {into ? `ผสมภาพจาก${positionLabel(shots, i - 1)} ${into.seconds} วิ (ภาพยนตร์สั้นลงเท่าความยาวรอยต่อ) · ไม่ต้องสร้างวิดีโอใหม่ · กดบันทึกช็อตเพื่อใช้`
                                : s.transition === "continue" && !own && ep.blend ? "ช็อตต่อภาพไม่ใช้รอยต่อของทั้งเรื่อง (ภาพจะซ้อนกัน) เลือกเองได้ถ้าต้องการ"
                                : "ตัดชนตรง ๆ"}
                            </p>
                          </> : <>
                            <BlendPicker label="เอฟเฟกต์รอยต่อของทั้งเรื่อง" value={ep.blend?.name ?? ""} options={allOptions} disabled={busy.includes("blend")} a={art(shots[Math.max(0, i - 1)])} b={art(shots[i + (i === 0 ? 1 : 0)] ?? s)}
                              onChange={(id) => chooseBlend(id, ep.blend?.seconds ?? FILM_BLEND_DEFAULT_SECONDS)} />
                            {ep.blend && (
                              <label className={x.inline}>ยาว
                                <input type="number" inputMode="decimal" min={FILM_BLEND_MIN_SECONDS} max={FILM_BLEND_MAX_SECONDS} step={0.1} style={{ width: "5.5em" }} disabled={busy.includes("blend")}
                                  defaultValue={ep.blend.seconds} key={`${ep.blend.name}-${ep.blend.seconds}`}
                                  onBlur={(e) => { const n = Math.round(Math.min(FILM_BLEND_MAX_SECONDS, Math.max(FILM_BLEND_MIN_SECONDS, Number(e.target.value) || FILM_BLEND_DEFAULT_SECONDS)) * 10) / 10; if (ep.blend && n !== ep.blend.seconds) chooseBlend(ep.blend.name, n); else e.target.value = String(ep.blend?.seconds ?? n); }}
                                  onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
                                <small>วินาที · บันทึกทันที</small>
                              </label>
                            )}
                            <p className={x.hint}>ใช้กับทุกรอยต่อที่ไม่ได้เลือกเองรายช็อต (ยกเว้นช็อตต่อภาพ){i === 0 ? " · ช็อตแรกไม่มีรอยต่อของตัวเอง" : ""}</p>
                            {shots.some((sh, k) => k > 0 && sh.blend) && (
                              <button type="button" className={x.addLine} disabled={busy.includes("blend")} onClick={() => chooseBlend(ep.blend?.name ?? "", ep.blend?.seconds ?? FILM_BLEND_DEFAULT_SECONDS, true)}>ล้างค่ารายช็อต ให้ทุกรอยต่อใช้ค่านี้</button>
                            )}
                          </>}
                        </>;
                      })()}
                    </Fold>
                  </div>
                  <footer className={x.sideSave}>
                    {dirty && problem && <p role="alert"><AlertCircle size={13} aria-hidden /> {problem}</p>}
                    <button type="button" className={x.ghostBtn} disabled={!dirty || saving} onClick={() => setDrafts(null)}>ยกเลิก</button>
                    <button type="button" className={x.primaryBtn} disabled={!dirty || saving} onClick={save}>{saving ? <LoaderCircle size={15} className={f.spin} aria-hidden /> : dirty ? <Save size={15} aria-hidden /> : <Check size={15} aria-hidden />} {saving ? "กำลังบันทึก…" : dirty ? "บันทึกช็อต" : "บันทึกแล้ว"}</button>
                  </footer>
                </aside>
                )}
                <div className={x.studioMain}>
                  {voiceBanner}
                  <div className={x.screen}>
                    <div className={x.player} data-player tabIndex={-1} data-ratio={ep.aspectRatio} onClick={() => { if (hasClip) togglePlay(); }}>
                      {ep.music?.url && <MusicPreview url={ep.music.url} volume={musicVolume ?? ep.music.volume} start={ep.music.start} trimIn={ep.music.trimIn} span={Math.min(musicSpan(ep.music), Math.max(0, total - ep.music.start))} fades={musicFades(ep.music, Math.min(musicSpan(ep.music), Math.max(0, total - ep.music.start)))} playing={playing} playhead={playhead} seekToken={seek.token} />}
                      {ep.sounds.map((snd) => {
                        const span = Math.min(musicSpan(snd), Math.max(0, total - snd.start));
                        return snd.url && <MusicPreview key={`${snd.id}-${snd.soundId}`} url={snd.url} volume={snd.volume} start={snd.start} trimIn={snd.trimIn} span={span} fades={musicFades(snd, span)} playing={playing} playhead={playhead} seekToken={seek.token} />;
                      })}
                      <DialoguePreview lines={placed} playing={playing} playhead={playhead} seekToken={seek.token} />
                      <FilmPlayer clips={clips} index={i} playing={playing} seek={seek} onIndex={setSel} onTime={playhead.tick} onEnd={() => setPlaying(false)} label={`วิดีโอ ฉาก ${sceneOf + 1} · ช็อต ${shotInScene}`} />
                      {!v?.url && (
                        <div className={x.playerEmpty}>
                          <span className={x.playerBg} aria-hidden>{thumbOf(s)}</span>
                          {active(v?.status) ? <><LoaderCircle className={f.spin} /> <strong>{v?.progress ?? 0}%</strong><small>{v?.status === "queued" ? "รอคิว" : v?.mode === "finalize" ? "ทำตัวเต็มจาก draft" : v?.mode === "continue" ? "ต่อจากเฟรมสุดท้ายของช็อตก่อน" : "สร้างจากภาพอ้างอิง"}{v?.draft ? " · draft 480p" : ""}</small></> : <><Film /><small>ยังไม่มีวิดีโอ</small></>}
                        </div>
                      )}
                      <span className={x.stageTag}><span className={x.stageWhere}>ฉาก {sceneOf + 1} · ช็อต {shotInScene} · <PlayTime playhead={playhead} /></span>{v?.draft && v.status === "succeeded" && <b className={x.draftTag}>DRAFT 480p</b>}</span>
                      {v?.url && (
                        <button type="button" className={x.bigPlay} data-playing={playing || undefined} tabIndex={-1} aria-hidden={playing} aria-label="เล่น" onClick={(e) => { e.stopPropagation(); togglePlay(); }}><Play size={30} fill="currentColor" aria-hidden /></button>
                      )}
                      {active(v?.status) && <div className={x.progress}><i style={{ width: `${v?.progress ?? 0}%` }} /></div>}
                      {hasClip && <PlayerFullscreen playing={playing} playhead={playhead} total={total} onToggle={togglePlay} onSeek={seekTo} onUnavailable={() => note("เบราว์เซอร์นี้ไม่อนุญาตให้เปิดเต็มจอ")} />}
                    </div>
                  </div>
                  <div className={x.makeBar}>
                  <div className={x.makeRow}>
                    <div className={x.transport}>
                      <button type="button" className={x.playBtn} disabled={!hasClip} aria-label={playing ? "หยุด" : "เล่นทั้งเรื่อง"} title={hasClip ? "เล่น/หยุด (Space)" : "ยังไม่มีคลิป"} onClick={togglePlay}>{playing ? <Pause size={16} /> : <Play size={16} />}</button>
                      <span className={x.timecode}><PlayTime playhead={playhead} /> / {clock(Math.round(total))}</span>
                    </div>

                    <div className={x.detailBtns} role="group" aria-label={`รายละเอียด ฉาก ${sceneOf + 1} · ช็อต ${shotInScene}`}>
                      {([["shot", "รายละเอียดช็อตและฉาก", "ช็อตและฉาก"], ["cast", "ตัวละครและบทพูด", `ตัวละคร · บทพูด${s.dialogue.length ? ` (${s.dialogue.length})` : ""}`]] as const).map(([id, full, short]) => {
                        const on = detailsOpen && inspTab === id;
                        return (
                          <button key={id} type="button" aria-expanded={on} aria-controls="film-shot-sidebar" title={on ? `ปิด${full}` : full} aria-label={full} onClick={() => { if (on) showDetails(false); else { setInspTab(id); showDetails(true); } }}>
                            {id === "shot" ? <FileText size={15} aria-hidden /> : <Users size={15} aria-hidden />}<span>{short}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className={x.shotBox} aria-label={`สร้างวิดีโอ ฉาก ${sceneOf + 1} · ช็อต ${shotInScene}`}>
                      <span className={x.shotWho}>
                        <b>ฉาก {sceneOf + 1} · ช็อต {shotInScene}</b>
                        {notice ? (
                          <small data-tone={notice.tone} title={notice.full ?? notice.text}>
                            <span>{notice.text}</span>
                            {notice.action && <button type="button" className={x.link} onClick={notice.action.go}>{notice.action.label}</button>}
                          </small>
                        ) : <small data-state={stateOf(s)}>{STATE_LABEL[stateOf(s)]}</small>}
                      </span>
                      {(() => {
                        // Separate dub track: new voices over the same video, for the shot's voice points only.
                        if (!s.id || !v || v.status !== "succeeded" || v.speech === "native" || !v.rawUrl || v.lines.length === 0 || v.stale || !ep.redubAvailable) return null;
                        const sid = s.id;
                        const points = Math.max(1, voiceCost(s, ep.elements));
                        const updating = v.voice === "updating" || busy.includes(`redub:${sid}`);
                        const outdated = v.voice === "outdated" || v.voice === "failed";
                        const where = `ฉาก ${sceneOf + 1} · ช็อต ${shotInScene}`;
                        return (
                          <button type="button" className={`${outdated ? x.primaryBtn : x.ghostBtn} ${x.redubBtn}`} disabled={updating || dirty}
                            aria-label={updating ? "กำลังพากย์ใหม่" : `${outdated ? "อัปเดตเสียงพากย์" : "พากย์เสียงใหม่"} ${points} แต้ม`}
                            title={dirty ? "บันทึกช็อตก่อน" : outdated ? "พากย์บทพูดปัจจุบันทับคลิปเดิม ไม่ต้องสร้างวิดีโอใหม่" : "สร้างเสียงพากย์ชุดใหม่ (เทคใหม่) ทับคลิปเดิม ตำแหน่งบรรทัดคงเดิม ไม่ต้องสร้างวิดีโอใหม่"}
                            onClick={() => redubShot(sid, where, points)}>
                            {updating ? <LoaderCircle size={14} className={f.spin} /> : <Mic size={14} aria-hidden />} {updating ? <span className={x.btnWord}>กำลังพากย์ใหม่…</span> : <span><span className={x.btnWord}>{outdated ? "อัปเดตเสียงพากย์" : "พากย์เสียงใหม่"} · </span>{points}<span className={x.unit}> แต้ม</span></span>}
                          </button>
                        );
                      })()}
                      {v?.canFinalize && !dirty ? (
                        <>
                          <button type="button" className={`${x.ghostBtn} ${x.redraftBtn}`} aria-label={`สร้าง draft ใหม่ ${shotCost(newKind, s)} แต้ม`} disabled={!!cannot || lockedByVideo || busy.includes(`video:${s.id}`)} title={cannot || `สร้าง draft ใหม่ของช็อตนี้ · ${shotCost(newKind, s)} แต้ม`} onClick={() => s.id && makeVideo(s.id, s.seconds, newKind)}>
                            <RefreshCw size={14} aria-hidden /> <span><span className={x.btnWord}>draft ใหม่ · </span>{shotCost(newKind, s)}</span>
                          </button>
                          <button type="button" className={x.primaryBtn} disabled={busy.includes(`video:${s.id}`)} title="ใช้ draft นี้ทำเป็นวิดีโอตัวเต็ม 1080p ภาพและการเคลื่อนไหวคงเดิม" onClick={() => s.id && makeVideo(s.id, s.seconds, "finalize", v.modelId || videoModel)}>
                            <Sparkles size={15} aria-hidden /> <span>ทำเป็นตัวเต็ม 1080p · {shotCost("finalize", s)}<span className={x.unit}> แต้ม</span></span>
                          </button>
                        </>
                      ) : (
                        <button type="button" className={x.primaryBtn} disabled={!!cannot || lockedByVideo || busy.includes(`video:${s.id}`)} title={cannot || undefined} onClick={() => s.id && makeVideo(s.id, s.seconds, newKind)}>
                          {lockedByVideo ? <><LoaderCircle size={15} className={f.spin} /> กำลังสร้าง {v?.progress ?? 0}%</> : <><Play size={15} aria-hidden /> <span>{newKind === "draft" ? (v?.status === "succeeded" ? "สร้าง draft ใหม่" : "สร้าง draft") : v?.status === "succeeded" ? `สร้างใหม่ ${ep.resolution}` : `สร้างวิดีโอ ${ep.resolution}`} · {shotCost(newKind, s)}<span className={x.unit}> แต้ม</span></span></>}
                        </button>
                      )}
                      {s.id && v && (v.canEdit || (v.mode === "edit" && active(v.status))) && (
                        <details ref={editPop} className={`${x.makeGear} ${x.editPop}`}>
                          <summary aria-label="แก้ไขคลิป" title={v.mode === "edit" && active(v.status) ? `กำลังแก้ไข: ${v.edit ?? ""}` : "แก้ไขคลิปนี้ด้วยคำสั่ง ผลลัพธ์จะแทนที่คลิปเดิม"}><Wand2 size={16} aria-hidden /></summary>
                          <div className={`${x.makeSettings} ${x.editPanel}`} role="group" aria-label="แก้ไขคลิปนี้">
                            <strong>แก้ไขคลิป ฉาก {sceneOf + 1} · ช็อต {shotInScene}</strong>
                            <span className={f.muted}>สั่งแก้เฉพาะจุด ส่วนอื่นของคลิปคงเดิม ผลลัพธ์จะแทนที่คลิปเดิม ถ้าแก้ไม่สำเร็จคลิปเดิมยังอยู่</span>
                            {v.mode === "edit" && active(v.status) ? (
                              <p className={x.editState} data-tone="work" role="status"><RefreshCw size={13} aria-hidden /> <span>กำลังแก้ {v.progress}% · “{v.edit}” · คลิปเดิมยังเล่นได้จนกว่าจะเสร็จ</span></p>
                            ) : v.editFailed ? (
                              <p className={x.editState} data-tone="error" role="status"><AlertCircle size={13} aria-hidden /> <span>แก้ไม่สำเร็จ ใช้คลิปเดิม (คืนแต้มแล้ว) · {v.editFailed}</span></p>
                            ) : v.mode === "edit" && v.status === "succeeded" ? (
                              <p className={x.editState} data-tone="ok" role="status"><Check size={13} aria-hidden /> <span>แก้สำเร็จ คลิปนี้คือผลที่แก้แล้ว{v.edit ? ` · “${v.edit}”` : ""}</span></p>
                            ) : null}
                            <MentionTextarea
                              aria-label="สิ่งที่ต้องการแก้ในคลิป"
                              rows={3}
                              maxLength={1000}
                              disabled={!v.canEdit || dirty}
                              elements={ep.elements}
                              value={editDraft.shot === s.id ? editDraft.text : ""}
                              placeholder="เช่น ให้ฝนตกหนักขึ้น, ลบคนที่ยืนด้านหลัง, เปลี่ยนชุดของ @เหมยฮวา เป็นสีแดง (พิมพ์ @ เพื่อเลือกองค์ประกอบ)"
                              onValueChange={(text) => setEditDraft({ shot: s.id ?? "", text })}
                            />
                            {editDraft.shot === s.id && MOTION_EDIT.test(editDraft.text) && (
                              <p className={x.editState} data-tone="warn" role="note">
                                <AlertCircle size={13} aria-hidden />
                                <span>
                                  โหมดแก้ไขยึดการเคลื่อนไหวของคลิปเดิม จึงแก้ท่าทางหรือการต่อสู้ได้ไม่แม่น (เช่น ให้ดาบกระทบกัน) ลองเขียนการกระทำของช็อตใหม่แล้วสร้างวิดีโอใหม่จะได้ผลกว่า{" "}
                                  <button type="button" className={x.link} onClick={() => { if (editPop.current) editPop.current.open = false; openToType("shot"); }}>แก้การกระทำของช็อต</button>
                                </span>
                              </p>
                            )}
                            <div className={x.editActions}>
                              <span className={f.muted}>{dirty ? "บันทึกช็อตก่อนแก้ไขคลิป" : `${v.editPoints ?? "-"} แต้ม${v.draft ? " · แก้เป็น draft 480p" : ""}`}</span>
                              <button type="button" className={x.primaryBtn} disabled={!v.canEdit || dirty || busy.includes(`video:${s.id}`) || !(editDraft.shot === s.id && editDraft.text.trim())} onClick={() => s.id && editShot(s.id, editDraft.text.trim(), v.editPoints ?? 0)}>
                                <Wand2 size={14} aria-hidden /> แก้ไข · {v.editPoints ?? "-"}
                              </button>
                            </div>
                          </div>
                        </details>
                      )}
                      <details className={x.makeGear}>
                        <summary aria-label="ตั้งค่าการสร้าง" title={`ตั้งค่าการสร้าง · ตอนนี้ ${newKind === "draft" ? "Draft 480p" : `ตัวเต็ม ${ep.resolution}`}`}><Settings2 size={16} aria-hidden /></summary>
                  <div className={x.makeSettings} role="group" aria-label="ตั้งค่าการสร้างวิดีโอ">
                      <label className={x.model}>
                        <Film size={14} aria-hidden />
                        <select value={videoModel} onChange={(e) => setModel(e.target.value)} aria-label="โมเดลวิดีโอ">
                          {ep.videoModels.map((m) => <option key={m.id} value={m.id}>{m.label} · {m.minSeconds}–{m.maxSeconds} วิ{m.audio ? " · มีเสียง" : ""}</option>)}
                        </select>
                      </label>
                      <div className={x.quality} role="radiogroup" aria-label="คุณภาพตอนสร้าง">
                        <button type="button" role="radio" aria-checked={newKind === "draft"} disabled={!draftOn} title={draftOn ? `ดูตัวอย่าง 480p ก่อน ${ep.draftPointsPer5s} แต้ม / 5 วิ ชอบแล้วค่อยทำตัวเต็ม 1080p` : ep.resolution !== "1080p" ? "draft ใช้ได้เฉพาะเรื่อง 1080p (เปลี่ยนในตั้งค่าเรื่อง)" : "โมเดลนี้ไม่มีโหมด draft"} onClick={() => setQuality("draft")}>Draft 480p</button>
                        <button type="button" role="radio" aria-checked={newKind === "full"} title={`${ep.videoPointsPer5s} แต้ม / 5 วิ`} onClick={() => setQuality("full")}>ตัวเต็ม {ep.resolution}</button>
                      </div>
                      <div className={x.quality} role="radiogroup" aria-label="เสียงพูดในช็อต">
                        <button type="button" role="radio" aria-checked={speech === "native"} title="โมเดลวิดีโอพูดเองจากตัวอย่างเสียง ปากตรงกว่า แต่เสียงอาจไม่เหมือนตัวละคร ไทยอาจเพี้ยน และแก้เสียงต้องสร้างวิดีโอใหม่" onClick={() => setSpeech("native")}>เสียงพากย์ในวิดีโอ</button>
                        <button type="button" role="radio" aria-checked={speech === "dub"} title="ใช้เสียงที่ผูกกับตัวละครพูดบทไทยตรงตัว ภาพทำปากตามเสียง เสียงแยกเป็นอีกแทร็ก ขยับตำแหน่งหรือเปลี่ยนเสียงได้โดยไม่ต้องสร้างวิดีโอใหม่" onClick={() => setSpeech("dub")}>เสียงพากย์แยก</button>
                      </div>
                      <span className={f.muted}>{rate(newKind)} แต้ม / 5 วิ · คงเหลือ {ep.balance}</span>
                      {ep.resolution !== "1080p" && <span className={f.muted}>เรื่องนี้ตั้งไว้ {ep.resolution} จึงสร้างตัวเต็มตรงๆ · draft ใช้ได้เฉพาะเรื่อง 1080p</span>}
                  </div>
                      </details>
                    </div>
                  </div>
                  </div>
                </div>

                

                <div className={x.timelineDock}>
                  <input ref={musicInput} type="file" accept="audio/mpeg,audio/mp3,audio/wav,audio/x-wav,audio/mp4,audio/x-m4a,.mp3,.wav,.m4a" hidden onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) uploadMusic(file); }} />
                  <FilmTimeline
                    lines={shots.flatMap((sh, k) => {
                      const sv = videoOf(sh);
                      // Generated lines, or (before a dubbed clip exists) the planned ones, dashed. Lines the
                      // model speaks inside the video are only marked where they are said.
                      const fixed = sv?.speech === "native" && sv.status === "succeeded";
                      const ls = linesOf(sh);
                      const real = ls.some((l) => l.real);
                      return ls.map((l, j) => ({
                        key: `${sh.id ?? k}-${j}${real ? "" : "-plan"}`, shot: k, line: real ? j : l.idx, at: l.at, clipStart: starts[k] - (sh.trimIn ?? 0), seconds: l.seconds,
                        max: Math.max(0, Math.round((sh.seconds - l.seconds) * 10) / 10), speaker: l.speaker, text: l.text,
                        planned: !real, auto: l.auto, fixed,
                      }));
                    })}
                    onMoveLine={(k, j, at, planned) => {
                      setPlaying(false);
                      const sh = shots[k];
                      if (planned) {
                        // A planned line: its start is part of the shot (the next video is made to it).
                        edit(k, { dialogue: sh.dialogue.map((o, m) => (m === j ? { ...o, at } : o)) });
                        return;
                      }
                      const sv = videoOf(sh);
                      if (!sv?.lines.length) return;
                      const cur = sh.lineAt?.length === sv.lines.length ? sh.lineAt : sv.lines.map((l) => l.at);
                      edit(k, { lineAt: cur.map((a, m) => (m === j ? at : a)) });
                    }}
                    shots={shots.map((sh, k) => {
                      const sc = scenes.findIndex((g) => g.includes(k));
                      return {
                        key: sh.id ?? `new-${k}`, start: starts[k], seconds: shotLength(sh), full: sh.seconds, trimIn: sh.trimIn ?? 0, trimOut: sh.trimOut ?? 0, scene: sc, no: scenes[sc].indexOf(k) + 1, continues: sh.transition === "continue", blend: blends[k] ? `${filmBlendLabel(blends[k]!.name)} ${blends[k]!.seconds} วิ` : undefined,
                        state: stateOf(sh), label: `ฉาก ${sc + 1} · ช็อต ${scenes[sc].indexOf(k) + 1} · ${sh.seconds} วินาที · ${STATE_LABEL[stateOf(sh)]}`, thumb: thumbOf(sh),
                        cuts: filmHardCuts(sh.cuts), cutAt: filmCutTimes(sh.cuts, sh.seconds), targeted: !!sendTarget && scope === "shot" && sh.id === sendTarget,
                      };
                    })}
                    scenes={scenes.map((g) => ({ start: starts[g[0]], seconds: starts[g[g.length - 1]] + shotLength(shots[g[g.length - 1]]) - starts[g[0]], title: shots[g[0]].locationId ? `#${elName(shots[g[0]].locationId) ?? ""}` : "", first: g[0], targeted: !!sendTarget && scope === "scene" && g.some((k) => shots[k].id === sendTarget) }))}
                    total={total} sel={i} playhead={playhead} zoom={zoom} playing={playing} canAdd={shots.length < 40 && !saving} saving={saving} addingSoundAt={addingSoundAt} musicRemoving={removing === "music"} onPlayFrom={playFrom}
                    onSelect={(k) => { setPlaying(false); seekTo(starts[k]); pick(k, "shot"); showDetails(true); }}
                    onSelectLine={(k) => { setPlaying(false); seekTo(starts[k]); pick(k, "shot"); setInspTab("cast"); showDetails(true); }}
                    onSelectScene={(n) => { setPlaying(false); seekTo(starts[scenes[n][0]]); pick(scenes[n][0], "scene"); }}
                    onSeek={seekTo}
                    sounds={ep.sounds.map((o) => ({ id: o.id, busy: busy.includes(`sound:${o.id}`), removing: removing === o.id, name: o.name, seconds: o.seconds, volume: o.volume, start: o.start, trimIn: o.trimIn, length: o.length, fadeIn: o.fadeIn, fadeOut: o.fadeOut }))}
                    canAddSound={ep.sounds.length < FILM_SOUNDS_MAX && total > 0 && !busy.includes("sound:new")}
                    onAddSound={() => { setPlaying(false); setSoundDialog({ at: Math.round(Math.min(playhead.get(), Math.max(0, total - 1)) * 10) / 10 }); }}
                    onOpenSound={(id) => { setPlaying(false); setSoundDialog({ id }); }}
                    onSoundEdit={(id, patch) => changeSound(id, patch)}
                    onToggleContinue={(k) => {
                      setPlaying(false);
                      const sh = shots[k], key = sh.id ?? `new-${k}`;
                      // Turning it off goes back to how the shot opened before (a new scene or a new angle).
                      if (sh.transition === "continue") { edit(k, { transition: openedAs.current.get(key) ?? "angle" }); return; }
                      openedAs.current.set(key, sh.transition);
                      edit(k, { transition: "continue" });
                    }}
                    onInsertShot={(at) => { setPlaying(false); insertShot(at); }}
                    onInsertScene={(at) => { setPlaying(false); insertScene(at); }}
                    onAddMusic={() => musicInput.current?.click()}
                    musicBusy={busy.includes("music")}
                    music={ep.music ? { name: ep.music.name, seconds: ep.music.seconds, volume: musicVolume ?? ep.music.volume, start: ep.music.start, trimIn: ep.music.trimIn, length: ep.music.length, fadeIn: ep.music.fadeIn, fadeOut: ep.music.fadeOut } : null}
                    musicMovable={!busy.includes("music")}
                    onTrim={(k, trimIn, trimOut) => { setPlaying(false); edit(k, { trimIn, trimOut }); }}
                    onMoveShot={moveShot}
                    onMoveScene={moveScene}
                    onRemoveShot={saving ? undefined : (k) => { const sv = shots[k]?.id ? ep.shots.find((o) => o.id === shots[k].id) : undefined; if (!active(sv?.video?.status)) removeShot(k); }}
                    onMusic={patchMusic}
                    onZoom={setZoom}
                    musicTools={ep.music ? (
                      <details className={x.musicPop}>
                        <summary className={x.tlTool} aria-label="ตั้งค่าเพลง" title={`เพลงประกอบ: ${ep.music.name} · กดเพื่อตั้งเสียง จุดเริ่ม ความยาว และ fade`}>
                          <Settings2 size={12} aria-hidden /><small>{Math.round((musicVolume ?? ep.music.volume) * 100)}%</small>
                        </summary>
                        <MusicBar music={ep.music} volume={musicVolume ?? ep.music.volume} total={total} busy={busy.includes("music")}
                          onVolume={setMusicVolume} onVolumeDone={saveMusicVolume} onPatch={patchMusic}
                          onReplace={() => musicInput.current?.click()} onRemove={removeMusic} />
                      </details>
                    ) : null}
                    help={<span className={x.helpTip} tabIndex={0} role="note" aria-label="วิธีใช้ timeline" title="คลิกหรือลากไม้บรรทัดเพื่อเลื่อนตำแหน่ง
ลากช็อต/ฉากเพื่อสลับลำดับ
ลากขอบช็อตเพื่อตัดหัว-ท้าย
ปุ่ม + ระหว่างช็อต/ฉากเพื่อแทรก
ปุ่ม + ที่แถวเสียงจากคลังเพื่อเพิ่มเสียงตรงตำแหน่งเล่น ใส่กี่เสียงก็ได้ ลาก ตัด และปรับ fade ได้เหมือนเพลง กดที่เสียงเพื่อตั้งค่าหรือลบ
ลากเพลงเพื่อย้าย ลากขอบเพลงเพื่อตัด ลากจุดกลมบนเพลงเพื่อปรับ fade in/out
Ctrl/⌘ + ล้อเมาส์เพื่อซูม
Space เล่น/หยุด"><HelpCircle size={16} aria-hidden /></span>}
                  />
                </div>

                {soundDialog && (() => {
                  const open = "id" in soundDialog ? ep.sounds.find((o) => o.id === soundDialog.id) : undefined;
                  if ("id" in soundDialog && !open) return null;
                  const at = "at" in soundDialog ? soundDialog.at : 0;
                  const heading = open ? "ตั้งค่าเสียงประกอบ" : `เพิ่มเสียงที่ ${at.toFixed(1)} วิ`;
                  return (
                    <CreateModal portal onClose={() => setSoundDialog(null)}>
                      <div className={`${f.tokens} ${x.modal}`} role="dialog" aria-modal="true" aria-label={heading}>
                        <header className={x.modalHead}>
                          <h2>{heading}</h2>
                          <button type="button" className={x.icon} aria-label="ปิด" onClick={() => setSoundDialog(null)}><X size={16} /></button>
                        </header>
                        {open ? (
                          <SoundEditor key={open.id} sound={open} total={total} busy={busy.includes(`sound:${open.id}`)}
                            onPatch={(patch) => changeSound(open.id, patch)}
                            onReplace={(soundId, name) => changeSound(open.id, { soundId }, `เปลี่ยนเป็นเสียง “${name}” แล้ว`)}
                            onRemove={() => { setSoundDialog(null); changeSound(open.id, { remove: true }, `ลบเสียง “${open.name}” แล้ว`); }} />
                        ) : (
                          <SoundPicker chosen={null} onPick={(p) => { setSoundDialog(null); void addSound(p.id, p.prompt || "เสียงจากคลัง", at); }} />
                        )}
                      </div>
                    </CreateModal>
                  );
                })()}

                {exportOpen && (
                  <CreateModal portal onClose={() => setExportOpen(false)}>
                    <div className={x.modal} role="dialog" aria-modal="true" aria-label="รวมเป็นภาพยนตร์">
                      <header className={x.modalHead}>
                        <h2>Export ภาพยนตร์</h2>
                        <button type="button" className={x.icon} aria-label="ปิด" onClick={() => setExportOpen(false)}><X size={16} /></button>
                      </header>
                      <FilmExportPanel ep={ep} dirty={dirty} sending={busy.includes("export")} subtitles={subtitles} onSubtitles={setSubtitles} onExport={exportFilm} />
                    </div>
                  </CreateModal>
                )}
              </div>
            );
          })()}
        </div>

      </section>

      {editor && <ElementEditor seriesId={seriesId} editor={editor} onClose={() => setEditor(null)} onSaved={(el, created, voiceChanged) => {
        setEditor(null);
        note(created ? `เพิ่ม${KIND_LABEL[el.kind]} ${el.name} แล้ว` : `แก้ ${el.name} แล้ว`);
        // A new voice belongs in every clip where the character speaks: offer to update them now.
        if (!created && voiceChanged) {
          void filmApi.episode(ep.projectId).then((next) => {
            setEp(next);
            if (next.redubShots > 0 && next.redubAvailable) redubAll(next, `เปลี่ยนเสียงของ ${el.name} ในทุกคลิป?`);
          }, () => setReload((n) => n + 1));
        } else setReload((n) => n + 1);
      }} />}
    </div>
  );
}
