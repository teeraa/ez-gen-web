import type { ShotDraft } from "./film-api";

/**
 * Thai view of a shot's English directions. The video model always receives English (exact camera
 * terms, smaller prompt, and kept apart from the Thai lines it must speak); the studio shows a Thai
 * rendering, and Thai typed by the user is translated back to English when the shots are saved.
 */
export type DirectionsLang = "th" | "en";

export const DIRECTIONS_LANG_KEY = "film-directions-lang";

// @name and #name are Thai element names inside English text: they do not make a text Thai.
const MENTION = /[@#][^\s,.;:!?()"'“”[\]{}]+/g;
const THAI = /[฀-๿]/;

/** True when the text holds Thai outside @/# names, so it must become English before saving. */
export function needsEnglish(text: string): boolean {
  return THAI.test(text.replace(MENTION, ""));
}

/** Applies fn to every translatable direction of a shot (not dialogue lines, which stay Thai). */
export function mapDirections(d: ShotDraft, fn: (text: string) => string): ShotDraft {
  const t = (s: string | undefined) => (s ? fn(s) : s ?? "");
  return {
    ...d,
    action: t(d.action),
    camera: t(d.camera),
    blocking: t(d.blocking),
    audio: t(d.audio),
    cuts: (d.cuts ?? []).map((c) => ({ ...c, camera: t(c.camera), action: t(c.action) })),
    dialogue: d.dialogue.map((l) => ({ ...l, delivery: t(l.delivery) })),
  };
}

/** Field limits of the stored (English) directions, as the API checks them. */
const LIMITS = { action: 2000, camera: 300, blocking: 600, audio: 600, cutCamera: 200, cutAction: 500, delivery: 120 };

/** Each Thai direction's tightest field limit, so its English is made to fit the field. */
export function directionLimits(shots: ShotDraft[]): Map<string, number> {
  const out = new Map<string, number>();
  const put = (v: string | undefined, max: number) => {
    const t = v?.trim();
    if (t) out.set(t, Math.min(out.get(t) ?? max, max));
  };
  for (const d of shots) {
    put(d.action, LIMITS.action);
    put(d.camera, LIMITS.camera);
    put(d.blocking, LIMITS.blocking);
    put(d.audio, LIMITS.audio);
    (d.cuts ?? []).forEach((c) => { put(c.camera, LIMITS.cutCamera); put(c.action, LIMITS.cutAction); });
    d.dialogue.forEach((l) => put(l.delivery, LIMITS.delivery));
  }
  return out;
}

/** Every non-empty direction of the shots, deduplicated. */
export function directionTexts(shots: ShotDraft[]): string[] {
  const out = new Set<string>();
  for (const s of shots) mapDirections(s, (v) => { if (v.trim()) out.add(v.trim()); return v; });
  return [...out];
}
