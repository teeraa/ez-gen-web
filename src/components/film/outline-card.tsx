"use client";
// The assistant's story outline as a card: title and logline, then who, where, how it looks,
// the scenes in order with their seconds, and the images to remember.
import { Clapperboard, Image as ImageIcon, MapPin, Palette, Users } from "lucide-react";
import type { FilmOutlineCard } from "@/lib/film-api";
import f from "./film.module.css";

export function OutlineCard({ card }: { card: FilmOutlineCard }) {
  const total = card.scenes.reduce((n, s) => n + (s.seconds || 0), 0);
  return (
    <article className={f.outline} aria-label={`โครงเรื่อง ${card.title}`}>
      <header>
        <small>โครงเรื่อง{total > 0 ? ` · ${total} วิ` : ""}</small>
        {card.title && <h4>{card.title}</h4>}
        {card.logline && <p>{card.logline}</p>}
      </header>

      {card.characters.length > 0 && (
        <section>
          <h5><Users size={13} aria-hidden /> ตัวละคร</h5>
          <ul className={f.outlineCast}>
            {card.characters.map((c, k) => <li key={k}><b>{c.name}</b><span>{c.look}</span></li>)}
          </ul>
        </section>
      )}

      {(card.world || card.look) && (
        <section className={f.outlineFacts}>
          {card.world && <p><MapPin size={13} aria-hidden /><span><b>โลกของเรื่อง</b> {card.world}</span></p>}
          {card.look && <p><Palette size={13} aria-hidden /><span><b>โทนภาพ</b> {card.look}</span></p>}
        </section>
      )}

      {card.scenes.length > 0 && (
        <section>
          <h5><Clapperboard size={13} aria-hidden /> ลำดับฉาก</h5>
          <ol className={f.outlineScenes}>
            {card.scenes.map((s, k) => (
              <li key={k}>
                <span className={f.outlineNo}>{k + 1}</span>
                <div><b>{s.title}</b>{s.seconds > 0 && <small>{s.seconds} วิ</small>}<p>{s.beat}</p></div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {card.keyImages.length > 0 && (
        <section>
          <h5><ImageIcon size={13} aria-hidden /> ภาพจำ</h5>
          <ul className={f.outlineImages}>{card.keyImages.map((k, i) => <li key={i}>{k}</li>)}</ul>
        </section>
      )}
    </article>
  );
}
