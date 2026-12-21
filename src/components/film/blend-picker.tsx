"use client";
// Transition picker with a moving example of every effect: picture A turns into picture B the way
// the export's FFmpeg xfade does. Tiles show the effect partway and play it on hover, focus
// or when chosen.
import { FILM_BLENDS } from "@/lib/film-api";
import b from "./blend-picker.module.css";

export interface BlendOption { id: string; label: string; /** Effect the tile shows (default: id). */ preview?: string; note?: string }

export const BLEND_OPTIONS = FILM_BLENDS.map((x) => ({ id: x.id, label: x.label }));

function Frame({ url, side }: { url?: string | null; side: "a" | "b" }) {
  return (
    <span className={`${b.layer} ${side === "a" ? b.a : b.b}`} aria-hidden>
      {url ? <><img src={url} alt="" /><span className={b.tag}>{side.toUpperCase()}</span></> : <span className={b.letter}>{side.toUpperCase()}</span>}
    </span>
  );
}

export function BlendPicker({ value, options, onChange, disabled, a, b: bUrl, label }: {
  value: string; options: BlendOption[]; onChange: (id: string) => void; disabled?: boolean;
  /** Pictures of the shot before and of this one; gradients when missing. */
  a?: string | null; b?: string | null; label: string;
}) {
  return (
    <div className={b.grid} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.id || "default"} type="button" role="radio" aria-checked={value === o.id} className={b.tile} disabled={disabled}
          title={o.note ? `${o.label} · ${o.note}` : o.label} onClick={() => onChange(o.id)}>
          <span className={b.stage} data-blend={o.preview ?? o.id} data-same={a && a === bUrl ? true : undefined}>
            <Frame url={a} side="a" />
            <Frame url={bUrl} side="b" />
          </span>
          <span className={b.name}>{o.label}</span>
          {o.note && <small className={b.note}>{o.note}</small>}
        </button>
      ))}
    </div>
  );
}
