// Client for the ภาพยนตร์ API (/api/v1/film). Mirrors the backend film DTOs.

import { parseEnvelope } from "./api-envelope.ts";
import { notifyJobsChanged } from "./jobs-events.ts";
import type { CharacterVoice, CharacterVoiceInput } from "./voice-api.ts";
/** "cut" opens a new scene; "angle" is a new camera angle in the same scene (its own clip from the
 * references); "continue" starts on the previous clip's last frame. */
export type FilmTransition = "cut" | "angle" | "continue";

export type ElementKind = "character" | "location" | "prop";
export type WorkStatus = "idle" | "queued" | "processing" | "succeeded" | "failed";

export interface FilmFailure { failureCode: string | null; failureMessage: string | null; canRetry: boolean }

/** What a character is. "" (requests only) lets the server detect it from the spec. */
export type CharacterSubject = "human" | "animal" | "creature";
export const SUBJECT_LABEL: Record<CharacterSubject, string> = { human: "คน", animal: "สัตว์", creature: "สิ่งมีชีวิตอื่น" };

export interface FilmElement extends FilmFailure {
  id: string; seriesId: string; kind: ElementKind; name: string; spec: string; revision: number;
  /** Characters only ("" for locations and props). subjectAuto: detected from the spec, not chosen. */
  subject?: CharacterSubject | ""; subjectAuto?: boolean;
  imageStatus: WorkStatus; imageUrl: string | null; imageExpiresAt: string | null; syntheticUrl: string | null; prepared: boolean; updatedAt: string;
  /** Characters only; null when no voice is bound. */
  voice?: CharacterVoice | null;
}

/** emotion: a Voice-menu emotion for this line; "" uses the speaker's voice setting. */
/** at: planned start in seconds from the clip start (0 or missing = placed automatically). */
export interface FilmLine { speakerId: string; line: string; delivery: string; emotion?: string; at?: number }

/** Emotions a line can be spoken with (same list as the Voice menu). */
export const LINE_EMOTIONS = ["ปกติ", "ตื่นเต้น", "อบอุ่น", "จริงจัง", "เศร้า", "กระซิบ", "ตะโกน", "โกรธ", "หวาดกลัว"] as const;

export interface FilmShotVideo extends FilmFailure {
  status: "queued" | "processing" | "succeeded" | "failed"; progress: number; url: string | null; expiresAt: string | null;
  stale: boolean; modelId: string; seconds: number; mode: "reference" | "continue" | "finalize" | "edit"; pointsCharged: number; pointsRefunded: number;
  /** On a continued shot: "frame" started exactly on the previous clip's last frame; "loose" used it
   *  only as a reference image (shots with voice audio); "reference" had no continuity (frame refused). */
  start?: "frame" | "loose" | "reference";
  /** "native": the video model spoke the lines; "dub": generated lines mixed over the clip. */
  speech?: "native" | "dub" | "";
  /** A 480p preview; canFinalize means it can still be refined into the full clip. */
  draft: boolean; canFinalize: boolean;
  /** Dubbed dialogue: "legacy" clips were made before voices were kept apart and need a new video to change voice. */
  voice: VoiceState; voiceMessage: string | null;
  /** The clip without dialogue, and the generated dialogue lines (at = seconds from the clip start). */
  rawUrl: string | null; lines: FilmDubLine[];
  /** The raw clip's audio is scene ambience to play under the lines (its speech already turned down). */
  ambience?: boolean;
  /** Edit mode: the latest edit's instruction, why the last edit failed (the clip was kept), whether
   *  the clip can be edited now and what one edit costs. The edited clip replaces the shot's clip. */
  edit?: string; editFailed?: string | null; canEdit?: boolean; editPoints?: number;
}

export interface FilmDubLine { speakerId: string; text: string; url: string; seconds: number; at: number }

/** "overlap": dubbed over the model's own speech (made before dialogue shots were silent); the clip is stale. */
export type VoiceState = "" | "current" | "outdated" | "updating" | "failed" | "legacy" | "overlap";

/** One shot inside a multi-shot clip: the video model cuts between them inside the one clip. */
/**
 * One segment of a shot's timeline: a hard cut to a new angle inside one clip, or (same) a timed
 * beat of the previous segment's camera. from/to are seconds into the clip; both 0 = untimed.
 */
export interface FilmCut { camera: string; action: string; from?: number; to?: number; same?: boolean }

/** Camera setups in a shot's timeline: the first segment and every hard cut. */
export function filmHardCuts(cuts?: FilmCut[]): number {
  return (cuts ?? []).filter((c, k) => k === 0 || !c.same).length;
}

/** Each segment's [start, end] in the clip: its own times when they form a gapless timeline, otherwise an even split. */
export function filmCutSpans(cuts: FilmCut[], seconds: number): { spans: [number, number][]; timed: boolean } {
  let at = 0;
  const timed = cuts.length > 0 && cuts.every((c) => {
    const ok = Math.abs((c.from ?? 0) - at) < 0.01 && (c.to ?? 0) - (c.from ?? 0) >= 0.5;
    at = c.to ?? 0;
    return ok;
  });
  if (timed) return { spans: cuts.map((c) => [c.from ?? 0, c.to ?? 0]), timed };
  return { spans: cuts.map((_, k) => [(k * seconds) / cuts.length, ((k + 1) * seconds) / cuts.length]), timed };
}

const half = (v: number) => Math.round(v * 2) / 2;

/** Gives every segment its own times (from its even split when it had none), on half seconds. */
function filmTimedCuts(cuts: FilmCut[], seconds: number): FilmCut[] {
  const { spans, timed } = filmCutSpans(cuts, seconds);
  if (timed) return cuts;
  return cuts.map((c, k) => ({ ...c, from: k === 0 ? 0 : half(spans[k][0]), to: k === cuts.length - 1 ? seconds : half(spans[k][1]) }));
}

/** Splits a whole shot into two segments at its middle; the second cuts to a new angle. */
export function filmSplitShot(seconds: number, camera: string, action: string): FilmCut[] | null {
  if (seconds < 1) return null;
  const mid = Math.max(0.5, Math.min(seconds - 0.5, half(seconds / 2)));
  return [
    { camera, action, from: 0, to: mid },
    { camera: "", action: "", from: mid, to: seconds, same: false },
  ];
}

/** Adds a segment by halving the longest one; the new segment cuts to a new angle. Null when none is 1 s long. */
export function filmAddCut(cuts: FilmCut[], seconds: number): FilmCut[] | null {
  const timed = filmTimedCuts(cuts, seconds);
  let k = -1;
  timed.forEach((c, j) => { if ((c.to ?? 0) - (c.from ?? 0) >= 1 && (k < 0 || (c.to ?? 0) - (c.from ?? 0) > (timed[k].to ?? 0) - (timed[k].from ?? 0))) k = j; });
  if (k < 0) return null;
  const from = timed[k].from ?? 0, to = timed[k].to ?? 0;
  const mid = Math.max(from + 0.5, Math.min(to - 0.5, half((from + to) / 2)));
  return [...timed.slice(0, k), { ...timed[k], to: mid }, { camera: "", action: "", from: mid, to, same: false }, ...timed.slice(k + 1)];
}

/** Removes segment k, giving its time to the segment before (or after, for the first). Fewer than two left → no timeline. */
export function filmRemoveCut(cuts: FilmCut[], seconds: number, k: number): FilmCut[] | undefined {
  const timed = filmTimedCuts(cuts, seconds);
  if (timed.length <= 2) return undefined;
  const gone = timed[k];
  const rest = timed.filter((_, j) => j !== k);
  if (k === 0) rest[0] = { ...rest[0], from: 0, same: false };
  else rest[k - 1] = { ...rest[k - 1], to: gone.to };
  return rest;
}

/** Seconds into the clip where the picture hard-cuts to a new angle. */
export function filmCutTimes(cuts: FilmCut[] | undefined, seconds: number): number[] {
  if (!cuts?.length) return [];
  const { spans } = filmCutSpans(cuts, seconds);
  return cuts.flatMap((c, k) => (k > 0 && !c.same ? [spans[k][0]] : []));
}

export interface FilmShot {
  id: string; index: number; seconds: number; start: number; transition: FilmTransition;
  characterIds: string[]; locationId: string; propIds: string[]; action: string; camera: string;
  dialogue: FilmLine[]; audio: string; video: FilmShotVideo | null;
  /** Frame side, posture and facing of every visible character; kept across cuts in the video prompt. */
  blocking: string;
  /** 2-8 shots rendered with hard cuts inside this clip (trailers, fights, montages); empty = one continuous shot. */
  cuts: FilmCut[];
  /** Seconds cut from the clip's start/end in the studio and the export. */
  trimIn: number; trimOut: number;
  /** Moved places of video.lines (same order); empty when none were moved. */
  lineAt: number[];
  /** Transition into this shot from the previous clip: "" follows the episode default, "none" is a hard cut. */
  blend: string; blendSeconds: number;
}

/** A transition between two shots: an FFmpeg xfade name and how long the clips overlap. */
export interface FilmBlend { name: string; seconds: number }

/** Transitions the export (FFmpeg xfade) and the studio preview both play. */
export const FILM_BLENDS: { id: string; label: string }[] = [
  { id: "fade", label: "ละลายภาพ (Dissolve)" },
  { id: "fadeblack", label: "เฟดดำ" },
  { id: "fadewhite", label: "เฟดขาว" },
  { id: "fadegrays", label: "เฟดผ่านขาวดำ" },
  { id: "wipeleft", label: "เช็ดไปซ้าย" },
  { id: "wiperight", label: "เช็ดไปขวา" },
  { id: "slideleft", label: "สไลด์ไปซ้าย" },
  { id: "slideright", label: "สไลด์ไปขวา" },
  { id: "slideup", label: "สไลด์ขึ้น" },
  { id: "slidedown", label: "สไลด์ลง" },
  { id: "smoothleft", label: "เลื่อนนุ่มไปซ้าย" },
  { id: "smoothright", label: "เลื่อนนุ่มไปขวา" },
  { id: "circleopen", label: "วงกลมเปิด" },
  { id: "zoomin", label: "ซูมเข้า" },
  { id: "hblur", label: "เบลอแนวนอน" },
  { id: "pixelize", label: "พิกเซล" },
  { id: "radial", label: "กวาดวงกลม" },
];
export const FILM_BLEND_DEFAULT_SECONDS = 0.5;
export const FILM_BLEND_MIN_SECONDS = 0.2;
export const FILM_BLEND_MAX_SECONDS = 2;
export const filmBlendLabel = (name: string) => FILM_BLENDS.find((b) => b.id === name)?.label ?? name;

/** start places the song on the film; trimIn skips its first seconds; length cuts how long it plays (0 = to the song's end). */
export interface FilmMusic { name: string; seconds: number; volume: number; start: number; trimIn: number; length: number; /** Seconds, 0 = none; null = automatic (see musicFades). */ fadeIn?: number | null; fadeOut?: number | null; url: string | null; expiresAt: string | null }

/** A sound-library file (sound effect or music) on the film, placed, cut and faded like the music. `id` is
 * this placement; the same library sound (`soundId`) can be used many times. */
export interface FilmSound extends FilmMusic { id: string; soundId: string; kind: "sfx" | "music" | string }
export const FILM_SOUNDS_MAX = 100;

export interface FilmVideoModel { id: string; label: string; minSeconds: number; maxSeconds: number; audio: boolean; default: boolean; draft: boolean }

export interface FilmEpisode {
  projectId: string; seriesId: string; episodeNumber: number | null; episodeTitle: string | null; revision: number;
  style: string; aspectRatio: string; resolution: string; filmed: boolean; totalSeconds: number;
  shots: FilmShot[]; elements: FilmElement[]; videoModels: FilmVideoModel[];
  imagePoints: number; videoPointsPer5s: number; draftPointsPer5s: number; balance: number;
  planPoints: number; planAvailable: boolean; targetSeconds: number;
  story: FilmStory | null; messages: FilmMessage[]; plan: FilmPlan | null;
  export: FilmExport | null; exportAvailable: boolean;
  /** Clips that can take their characters' current voices without a new video, and the price. */
  redubShots: number; redubPoints: number; redubAvailable: boolean;
  music: FilmMusic | null;
  /** Library sounds on the film, in the order they were added. */
  sounds: FilmSound[];
  /** Default transition between shots; null = hard cuts. */
  blend: FilmBlend | null;
  /** An assistant edit that deletes a paid clip or changes a voice, waiting for confirmation. */
  pending: FilmPending | null;
  /** Film skills (Skills menu) chosen for this episode; the assistant applies them to every plan and edit. */
  skills: FilmSkill[]; skillsAvailable: boolean;
}

export interface FilmSkill { id: string; name: string; icon: string; description: string }
/** Film skills an episode can choose at most. */
export const FILM_SKILLS_MAX = 3;

/** Positions are named "ฉาก N · ช็อต M" everywhere; deletes lists the positions whose paid clip would be lost. */
export interface FilmPending {
  id: string; reply: string; summary: string; deletes: string[]; outdated: string[];
  voices: { name: string; voice: string; redubClips: number; remakeClips: number }[];
  redubPoints: number; videoPoints: number; stale: number; createdAt: string;
}

/** The merged film of an episode. `stale` means a clip changed after it was made. */
export interface FilmExport {
  status: "queued" | "processing" | "succeeded" | "failed"; progress: number; url: string | null; expiresAt: string | null;
  stale: boolean; clipCount: number; skipped: number; subtitles: boolean; failureMessage: string | null;
  /** Dialogue subtitles of the film (null when it has no dialogue or was exported before subtitle files). */
  srtUrl?: string | null; vttUrl?: string | null;
}

/** The whole series as one video, and what each episode would bring to it (`ready` 0 = left out). */
export interface FilmSeriesExport {
  available: boolean; export: FilmExport | null; exportEpisodes: number;
  episodes: { projectId: string; episodeNumber: number | null; episodeTitle: string | null; shots: number; ready: number; drafts: number }[];
}

export interface FilmStory { title: string; logline: string; synopsis: string; theme: string; /** Story engine; empty on older plans. */ want?: string; obstacle?: string; stakes?: string; turn?: string; ending?: string }
export interface FilmMessage { role: "user" | "assistant"; text: string; shotId: string; target: string; at: string; /** A story outline of an empty episode, to approve before shots. */ outline?: boolean; outlineCard?: FilmOutlineCard }
/** A story outline: who, where, how it looks, and the scenes in order. */
export interface FilmOutlineCard {
  title: string; logline: string; world: string; look: string;
  characters: { name: string; look: string }[];
  scenes: { title: string; seconds: number; beat: string }[];
  keyImages: string[];
  /** Story engine: what drives the film and what the ending pays off (newer outlines only). */
  want?: string; obstacle?: string; stakes?: string; turn?: string; ending?: string;
  openingImage?: string; closingImage?: string;
  setups?: { plant: string; payoff: string }[];
  /** Story map: the whole story from this episode on; this episode tells the first `to` beats, the rest wait for later episodes. */
  beats?: string[]; to?: number; single?: boolean;
}
export interface FilmPlan { status: "queued" | "processing" | "failed"; shotId: string; target: string; failureMessage: string | null; /** The director's current stage while it plans a whole episode. */ phase?: string }
/** What a chat edit is about: one shot, or that shot's whole scene. */
export type PlanScope = "shot" | "scene";

/** Scenes as shot indexes: a scene starts at the first shot and at every cut. */
/** Spoken characters of dialogue lines: letters, marks and digits (spaces and punctuation are not spoken).
 * Must count like filmDialogueChars in ez-gen-api (film_dialogue.go). */
export function dialogueChars(lines: { line: string }[]): number {
  return lines.reduce((n, l) => n + (l.line.match(/[\p{L}\p{M}\p{N}]/gu)?.length ?? 0), 0);
}

/** How many spoken characters a shot can hold: the model speaks about 8 Thai characters a second
 * after the first second; more makes it rush and slur (film_dialogue.go, filmDialogueBudget). */
export function dialogueBudget(seconds: number): number {
  return Math.max(1, seconds - 1) * 8;
}

/** Why a shot's dialogue cannot be made into a clip, or "" when it can. */
export function dialogueProblem(sh: { seconds: number; transition: string; dialogue: { line: string }[] }): string {
  if (sh.dialogue.length === 0) return "";
  const n = dialogueChars(sh.dialogue), max = dialogueBudget(sh.seconds);
  return n > max ? `บทพูดยาว ${n}/${max} ตัวอักษร เกินที่ช็อต ${sh.seconds} วิพูดได้ ย่อบท แบ่งช็อต หรือเพิ่มความยาวช็อต` : "";
}

export function sceneGroups(shots: { transition: string }[]): number[][] {
  const out: number[][] = [];
  shots.forEach((s, k) => { if (k === 0 || s.transition === "cut") out.push([k]); else out[out.length - 1].push(k); });
  return out;
}

/** Whether a chat message names a position ("ฉาก 2", "ฉาก 2 · ช็อต 1", "scene 2 shot 1"); mirrors the API check. */
export const POSITION_PATTERN = /(ฉาก|ซีน|scene|ช็อต|ช็อท|ชอต|shot)\s*(ที่)?\s*[0-9๐-๙]+/i;
/** The episode length a message asks for ("10วิ", "1 นาที", "45 seconds", "๓๐ วินาที"), 5–300 s, or null. */
export function promptSeconds(text: string): number | null {
  const m = text.replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50)).match(/(\d+(?:\.\d+)?)\s*(วินาที|วิ(?!ดีโอ|ว)|นาที|seconds?|secs?|minutes?|mins?)(?![a-z])/i);
  if (!m) return null;
  const n = Number(m[1]) * (/^(นาที|min)/i.test(m[2]) ? 60 : 1);
  return Number.isFinite(n) && n >= 5 && n <= 300 ? Math.round(n) : null;
}

/** A message about a character, location or prop rather than a position (mirrors filmElementWords). */
export const ELEMENT_EDIT_PATTERN = /ตัวละคร|สถานที่|ของสำคัญ|องค์ประกอบ|พร็อพ|\b(characters?|locations?|props?|elements?)\b/i;
/**
 * With a shot or scene selected, only a change to an element itself ("แก้ตัวละคร…", "เปลี่ยนชุด…")
 * leaves the selection: a shot request that merely mentions characters ("โคลสอัพแต่ละตัวละคร")
 * is still about the selected shot.
 */
export const ELEMENT_CHANGE_PATTERN = /(แก้|เปลี่ยน|ปรับ|เพิ่ม|ลบ|สร้าง|ตั้ง)\s*(ชื่อ|หน้าตา|ภาพ|เสียง|คำอธิบาย)?\s*(ตัวละคร|สถานที่|ของสำคัญ|องค์ประกอบ|พร็อพ)|หน้าตา|ทรงผม|การแต่งกาย|เสื้อผ้า|รูปลักษณ์|คำอธิบาย|คำบรรยาย|\b(change|edit|rename|redesign)\s+(the\s+)?(characters?|locations?|props?|elements?)\b/i;
/** "ช็อตนี้", "ฉากนี้", "this shot": the message is about the selection. */
export const THIS_POSITION_PATTERN = /(ฉาก|ซีน|ช็อต|ช็อท|ชอต|ชอท)\s*นี้|\bthis\s+(scene|shot)\b/i;

/** A message that edits the whole episode (mirrors filmWholePattern on the server). */
export const WHOLE_EPISODE_PATTERN = /ทุก\s*(ฉาก|ซีน|ช็อต|ช็อท|ชอต|ชอท)|ทั้ง\s*(เรื่อง|ตอน|หมด|คลิป|วิดีโอ|หนัง)|\b(all|every|each)\s+(the\s+)?(scenes?|shots?)\b|\b(whole|entire)\s+(film|episode|video|movie|story|trailer)\b|(ความยาว|ยาว|length|long).{0,30}?[0-9๐-๙]+\s*(นาที|วินาที|minutes?|mins?|seconds?|secs?)|(เหลือ|รวม|เป็น|ลด|เพิ่ม|แบ่ง|แตก|ตัด|จำนวน)\S{0,6}\s*([0-9๐-๙]+|หนึ่ง|สอง|สาม|สี่|ห้า)\s*(ฉาก|ซีน|ช็อต|ช็อท|ชอต|ชอท)|(ฉาก|ซีน|ช็อต|ช็อท|ชอต|ชอท)ละ\s*([0-9๐-๙]+|หนึ่ง|สอง|สาม|ฉาก|ซีน|ช็อต|ช็อท|ชอต|ชอท)|\b(into|to|only|just)\s+[0-9]+\s+(scenes?|shots?)\b|\b(per|each)\s+(scene|shot)\b/i;

/** "ฉาก N · ช็อต M" (or "ฉาก N" for a whole scene) of the shot at an index. */
export function positionLabel(shots: { transition: string }[], index: number, scope: PlanScope = "shot"): string {
  const scenes = sceneGroups(shots);
  const n = scenes.findIndex((sc) => sc.includes(index));
  if (n < 0) return "";
  return scope === "scene" ? `ฉาก ${n + 1}` : `ฉาก ${n + 1} · ช็อต ${scenes[n].indexOf(index) + 1}`;
}

/** A shot as sent to PUT /shots; a new shot has no id. */
export interface ShotDraft {
  id?: string; seconds: number; transition: FilmTransition; characterIds: string[]; locationId: string; propIds: string[];
  action: string; camera: string; dialogue: FilmLine[]; audio: string; trimIn?: number; trimOut?: number; lineAt?: number[];
  /** Where each visible character is and how (frame side, sitting/standing, facing), English. */
  blocking?: string;
  cuts?: FilmCut[];
  blend?: string; blendSeconds?: number;
}

export interface LibraryAsset { id: string; name: string; description: string; mediaUrl: string }

export class FilmError extends Error {
  constructor(message: string, public status: number, public code: string, public details?: unknown) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/proxy/${path}`, { ...init, cache: "no-store", headers: { "Content-Type": "application/json", ...init.headers } });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    throw new FilmError("เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่", 0, "NETWORK_ERROR");
  }
  // Any change may have started or replaced a job: the navbar's list looks again.
  if (response.ok && init.method && init.method !== "GET") notifyJobsChanged();
  if (response.status === 204) return undefined as T;
  let body: ReturnType<typeof parseEnvelope>;
  try { body = parseEnvelope(await response.json()); } catch { throw new FilmError("ได้รับข้อมูลไม่สมบูรณ์ กรุณาลองใหม่", response.status, "INVALID_RESPONSE"); }
  if (!response.ok) {
    throw new FilmError(body.message ?? "ดำเนินการไม่สำเร็จ กรุณาลองใหม่", response.status, body.errorCode ?? "UNKNOWN", body.details);
  }
  if (!body.hasPayload) throw new FilmError("ข้อมูลตอบกลับไม่สมบูรณ์", response.status, "INVALID_RESPONSE");
  return body.data as T;
}

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

/** Fills fields an older API build does not send, so the page never reads undefined arrays. */
export type VideoKind = "draft" | "full" | "finalize";
/** How dubbed dialogue is made: "native" (spoken by the video model, lips match) or "dub" (mixed over the clip). */
export type SpeechMode = "native" | "dub";
/** Where the studio remembers the chosen speech mode. */
export const SPEECH_MODE_KEY = "film.speechMode";

function normalize(e: FilmEpisode): FilmEpisode {
  return { ...e, draftPointsPer5s: e.draftPointsPer5s ?? 0, messages: (e.messages ?? []).map((m) => ({ ...m, target: m.target ?? "" })), story: e.story ?? null, plan: e.plan ? { ...e.plan, target: e.plan.target ?? "" } : null, pending: e.pending ? { ...e.pending, deletes: e.pending.deletes ?? [], outdated: e.pending.outdated ?? [], voices: e.pending.voices ?? [] } : null, planAvailable: e.planAvailable ?? false, export: e.export ?? null, exportAvailable: e.exportAvailable ?? false, redubShots: e.redubShots ?? 0, redubPoints: e.redubPoints ?? 0, redubAvailable: e.redubAvailable ?? false, music: e.music ? { ...e.music, start: e.music.start ?? 0, trimIn: e.music.trimIn ?? 0, length: e.music.length ?? 0 } : null, sounds: e.sounds ?? [], shots: (e.shots ?? []).map((sh) => ({ ...sh, blocking: sh.blocking ?? "", cuts: sh.cuts ?? [], trimIn: sh.trimIn ?? 0, trimOut: sh.trimOut ?? 0, lineAt: sh.lineAt ?? [], blend: sh.blend ?? "", blendSeconds: sh.blendSeconds ?? 0, video: sh.video ? { ...sh.video, voice: sh.video.voice ?? "", voiceMessage: sh.video.voiceMessage ?? null, rawUrl: sh.video.rawUrl ?? null, lines: sh.video.lines ?? [] } : null })), blend: e.blend ?? null, skills: e.skills ?? [], skillsAvailable: e.skillsAvailable ?? false, planPoints: e.planPoints ?? 0, targetSeconds: e.targetSeconds ?? 0, elements: (e.elements ?? []).map((el) => ({ ...el, syntheticUrl: el.syntheticUrl ?? null })) };
}
const id = encodeURIComponent;

export const filmApi = {
  seriesExport: (seriesId: string, signal?: AbortSignal) => request<FilmSeriesExport>(`film/series/${id(seriesId)}/export`, { signal }),
  requestSeriesExport: (seriesId: string, subtitles: boolean, idempotencyKey: string) =>
    request<FilmSeriesExport>(`film/series/${id(seriesId)}/export`, json("POST", { idempotencyKey, ...(subtitles ? { subtitles } : {}) })),
  episode: async (projectId: string, signal?: AbortSignal) => normalize(await request<FilmEpisode>(`film/episodes/${id(projectId)}`, { signal })),
  saveShots: async (projectId: string, revision: number, shots: ShotDraft[]) => normalize(await request<FilmEpisode>(`film/episodes/${id(projectId)}/shots`, json("PUT", { revision, shots }))),
  /** kind "draft" renders a 480p preview, "finalize" refines the shot's draft into the full clip. */
  /** speech "native": the video model speaks the lines itself (lips match); "dub" mixes the generated lines over it. A finalize keeps its draft's speech. */
  /** Edits the shot's finished clip with an instruction (Seedance video edit); the result replaces it. */
  editVideo: (projectId: string, shotId: string, instruction: string, idempotencyKey: string) =>
    request<FilmEpisode>(`film/episodes/${id(projectId)}/shots/${id(shotId)}/video`, json("POST", { idempotencyKey, edit: instruction })).then(normalize),
  requestVideo: (projectId: string, shotId: string, modelId: string, kind: VideoKind, idempotencyKey: string, speech: SpeechMode = "native") =>
    request<FilmEpisode>(`film/episodes/${id(projectId)}/shots/${id(shotId)}/video`, json("POST", { modelId, idempotencyKey, ...(kind === "draft" ? { draft: true } : kind === "finalize" ? { finalize: true } : {}), ...(kind === "finalize" ? {} : { speech }) })).then(normalize),
  createElement: (seriesId: string, body: { kind: ElementKind; name: string; spec: string; subject?: CharacterSubject | ""; assetId?: string; voice?: CharacterVoiceInput; idempotencyKey: string }) =>
    request<FilmElement>(`film/series/${id(seriesId)}/elements`, json("POST", body)),
  updateElement: (elementId: string, body: { revision: number; name?: string; spec?: string; subject?: CharacterSubject | ""; voice?: CharacterVoiceInput }) => request<FilmElement>(`film/elements/${id(elementId)}`, json("PATCH", body)),
  removeElement: (elementId: string) => request<void>(`film/elements/${id(elementId)}`, { method: "DELETE" }),
  requestImage: (elementId: string, mode: "generate" | "prepare", idempotencyKey: string) =>
    request<FilmElement>(`film/elements/${id(elementId)}/image`, json("POST", { mode, idempotencyKey })),
  plan: (projectId: string, body: { prompt: string; targetSeconds?: number; shotId?: string; scope?: PlanScope; useOutline?: boolean; idempotencyKey: string }) =>
    request<FilmEpisode>(`film/episodes/${id(projectId)}/plan`, json("POST", body)).then(normalize),
  /** Accepts or drops the episode's pending assistant edit. */
  confirmPlan: (projectId: string, body: { pendingId: string; accept: boolean; idempotencyKey: string }) =>
    request<FilmEpisode>(`film/episodes/${id(projectId)}/plan/confirm`, json("POST", body)).then(normalize),
  /**
   * Sets the episode's music track from an audio file (MP3, WAV, M4A). Files over MUSIC_CHUNK go in
   * pieces: the web host refuses request bodies over ~4.5 MB before they reach the proxy.
   */
  uploadMusic: async (projectId: string, file: File, idempotencyKey: string) => {
    if (file.size > MUSIC_CHUNK) {
      const uploadId = crypto.randomUUID();
      const total = Math.ceil(file.size / MUSIC_CHUNK);
      for (let i = 0; i < total; i++) {
        const part = file.slice(i * MUSIC_CHUNK, Math.min(file.size, (i + 1) * MUSIC_CHUNK));
        let sent: Response | null = null;
        // One retry per piece: a dropped piece should not restart the whole song.
        for (let attempt = 0; attempt < 2 && !sent?.ok; attempt++) {
          try { sent = await fetch(`/api/proxy/film/episodes/${id(projectId)}/music/chunks/${i}?upload=${uploadId}`, { method: "PUT", body: part, headers: { "Content-Type": "application/octet-stream" }, cache: "no-store" }); } catch { sent = null; }
        }
        if (!sent?.ok) {
          let message = "อัปโหลดเพลงไม่สำเร็จ กรุณาลองใหม่";
          try { message = parseEnvelope(await sent!.json()).message ?? message; } catch { /* keep the generic message */ }
          throw new FilmError(message, sent?.status ?? 0, "UPLOAD_FAILED");
        }
      }
      return request<FilmEpisode>(`film/episodes/${id(projectId)}/music/complete`, json("POST", { idempotencyKey, uploadId, total, name: file.name })).then(normalize);
    }
    const form = new FormData();
    form.set("file", file, file.name);
    form.set("idempotencyKey", idempotencyKey);
    let response: Response;
    try { response = await fetch(`/api/proxy/film/episodes/${id(projectId)}/music`, { method: "POST", body: form, cache: "no-store" }); } catch { throw new FilmError("เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่", 0, "NETWORK_ERROR"); }
    let body: ReturnType<typeof parseEnvelope>;
    try { body = parseEnvelope(await response.json()); } catch { throw new FilmError("ได้รับข้อมูลไม่สมบูรณ์ กรุณาลองใหม่", response.status, "INVALID_RESPONSE"); }
    if (!response.ok) throw new FilmError(body.message ?? "อัปโหลดเพลงไม่สำเร็จ", response.status, body.errorCode ?? "UNKNOWN", body.details);
    return normalize(body.data as FilmEpisode);
  },
  updateMusic: (projectId: string, body: { idempotencyKey: string; volume?: number; start?: number; trimIn?: number; length?: number; fadeIn?: number; fadeOut?: number; remove?: boolean }) =>
    request<FilmEpisode>(`film/episodes/${id(projectId)}/music`, json("PATCH", body)).then(normalize),
  /** Replaces the episode's chosen film skills (at most FILM_SKILLS_MAX; [] clears them). */
  /** Shot directions in Thai for display (to "th"), or Thai edits in English before saving (to "en"). Free. */
  translate: (projectId: string, to: "th" | "en", texts: string[], max?: number[]) =>
    request<{ to: string; texts: string[] }>(`film/episodes/${id(projectId)}/translate`, json("POST", { to, texts, ...(max ? { max } : {}) })),
  /** Sets the default transition between shots (name "" removes it); resetShots also clears each shot's own choice. Free. */
  setBlend: (projectId: string, body: { name: string; seconds?: number; resetShots?: boolean; idempotencyKey: string }) =>
    request<FilmEpisode>(`film/episodes/${id(projectId)}/blend`, json("PUT", body)).then(normalize),
  /** Adds a library sound to the film (soundId, no trackId), or changes, replaces (soundId) or removes the one placed as trackId. Free. */
  setSound: (projectId: string, body: { idempotencyKey: string; trackId?: string; soundId?: string; volume?: number; start?: number; trimIn?: number; length?: number; fadeIn?: number; fadeOut?: number; remove?: boolean }) =>
    request<FilmEpisode>(`film/episodes/${id(projectId)}/sounds`, json("PUT", body)).then(normalize),
  setSkills: (projectId: string, body: { skillIds: string[]; idempotencyKey: string }) =>
    request<FilmEpisode>(`film/episodes/${id(projectId)}/skills`, json("PUT", body)).then(normalize),
  /** Dubs the current voices into every clip whose characters' voices changed. */
  /** shotId re-dubs only that clip, also as a new take of voices that are current. */
  redub: (projectId: string, idempotencyKey: string, shotId?: string) =>
    request<FilmEpisode>(`film/episodes/${id(projectId)}/redub`, json("POST", { idempotencyKey, ...(shotId ? { shotId } : {}) })).then(normalize),
  exportFilm: (projectId: string, body: { subtitles: boolean; idempotencyKey: string }) =>
    request<FilmEpisode>(`film/episodes/${id(projectId)}/export`, json("POST", body)).then(normalize),
  library: (kind: ElementKind, signal?: AbortSignal) => request<{ items: LibraryAsset[]; total: number }>(`assets?type=${kind}&page=1&limit=50`, { signal }),
};

/** Largest piece of a chunked music upload (under the web host's request limit). */
const MUSIC_CHUNK = 3 * 1024 * 1024;

export function filmErrorMessage(error: unknown): string {
  if (error instanceof FilmError) {
    if (error.code === "INSUFFICIENT_POINTS") return "พอยต์ไม่เพียงพอ กรุณาเติมพอยต์ก่อนลองใหม่";
    return error.message;
  }
  return "เกิดข้อผิดพลาด กรุณาลองใหม่";
}

export const videoCost = (pointsPer5s: number, seconds: number) => Math.ceil((pointsPer5s * seconds) / 5);
/** Dubbing price of a shot, as the API charges it: 1 point per started 10 s of speech (12 Thai characters a second). */
export function voiceCost(shot: Pick<ShotDraft, "dialogue">, elements: FilmElement[]): number {
  const chars = shot.dialogue.filter((l) => l.line.trim() && elements.some((e) => e.id === l.speakerId && e.voice)).reduce((n, l) => n + [...l.line.trim()].length, 0);
  return chars > 0 ? Math.max(1, Math.ceil(chars / 12 / 10)) : 0;
}
/** m:ss for a length in seconds; fractions (trims, transitions) are rounded to the second. */
export const clock = (sec: number) => {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
export const KIND_LABEL: Record<ElementKind, string> = { character: "ตัวละคร", location: "สถานที่", prop: "ของ" };
export const STYLE_LABEL: Record<string, string> = { cinematic: "ซีเนมาติก", realistic: "สมจริง", anime: "อนิเมะ", "3d": "3D", watercolor: "สีน้ำ", clay: "ดินปั้น" };

/** Seconds a shot plays in the film after its trims. */
export const shotLength = (s: Pick<ShotDraft, "seconds" | "trimIn" | "trimOut">) => Math.max(1, s.seconds - (s.trimIn ?? 0) - (s.trimOut ?? 0));

/**
 * The transition into each shot as the export makes it (the first has none): the shot's own choice,
 * else the episode default except on "continue" shots, at most half of either neighbouring clip.
 */
export function shotBlends(shots: Pick<ShotDraft, "seconds" | "trimIn" | "trimOut" | "transition" | "blend" | "blendSeconds">[], fallback: FilmBlend | null): (FilmBlend | null)[] {
  return shots.map((sh, k) => {
    if (k === 0 || sh.blend === "none") return null;
    const b = sh.blend ? { name: sh.blend, seconds: sh.blendSeconds || FILM_BLEND_DEFAULT_SECONDS } : fallback && sh.transition !== "continue" ? fallback : null;
    if (!b) return null;
    const seconds = Math.floor(Math.min(b.seconds, shotLength(shots[k - 1]) / 2, shotLength(sh) / 2) * 100) / 100;
    return seconds >= 0.1 ? { name: b.name, seconds } : null;
  });
}

/** Where each shot starts on the film: a transition starts its shot that much before the previous one ends. */
export function shotStarts(shots: Pick<ShotDraft, "seconds" | "trimIn" | "trimOut">[], blends: (FilmBlend | null)[]): { starts: number[]; total: number } {
  const starts: number[] = [];
  let t = 0;
  shots.forEach((sh, k) => {
    const at = Math.max(0, t - (blends[k]?.seconds ?? 0));
    starts.push(at);
    t = at + shotLength(sh);
  });
  return { starts, total: t };
}

export function toDraft(s: FilmShot): ShotDraft {
  return { id: s.id, seconds: s.seconds, transition: s.transition, characterIds: [...s.characterIds], locationId: s.locationId, propIds: [...s.propIds], action: s.action, camera: s.camera, blocking: s.blocking, cuts: (s.cuts ?? []).map((c) => ({ ...c })), dialogue: s.dialogue.map((l) => ({ ...l })), audio: s.audio, trimIn: s.trimIn, trimOut: s.trimOut, lineAt: [...s.lineAt], blend: s.blend, blendSeconds: s.blendSeconds };
}

/** Elements a shot references that cannot be used for a video yet. */
export function missingElements(d: ShotDraft, elements: FilmElement[]): FilmElement[] {
  const ids = [...d.characterIds, ...(d.locationId ? [d.locationId] : []), ...d.propIds];
  return elements.filter((e) => ids.includes(e.id) && !e.prepared);
}

/**
 * When each dialogue line will be spoken (seconds from the clip start), placed the way the server
 * places it (filmPlanLineStarts / filmVoiceLines): its planned start; else a moment into the first
 * timeline segment (after the previous line's) whose action names "@speaker"; else right after
 * the previous line at about 8 Thai characters a second. auto marks a start the line does not set.
 */
export function lineSchedule(dialogue: FilmLine[], cuts: FilmCut[] | undefined, seconds: number, nameOf: (id: string) => string | undefined): { at: number; seconds: number; auto: boolean }[] {
  const { spans, timed } = filmCutSpans(cuts ?? [], seconds);
  let end = 0, seg = 0;
  return dialogue.map((l) => {
    const length = Math.max(0.8, [...l.line.trim()].length / 8);
    let at = l.at && l.at > 0 ? l.at : 0;
    const auto = at <= 0;
    if (auto) {
      at = Math.max(0.4, end + 0.25);
      const name = nameOf(l.speakerId);
      if (timed && name) {
        for (let k = seg; k < (cuts ?? []).length; k++) {
          if (cuts![k].action.includes(`@${name}`)) { at = Math.max(spans[k][0] + 0.4, end + 0.2); seg = k + 1; break; }
        }
      }
      at = Math.round(Math.min(at, Math.max(0.1, seconds - 0.5)) * 10) / 10;
    }
    end = at + length;
    return { at, seconds: length, auto };
  });
}
