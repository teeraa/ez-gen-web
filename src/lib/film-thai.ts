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

/** Every non-empty direction of the shots, deduplicated. */
export function directionTexts(shots: ShotDraft[]): string[] {
  const out = new Set<string>();
  for (const s of shots) mapDirections(s, (v) => { if (v.trim()) out.add(v.trim()); return v; });
  return [...out];
}
