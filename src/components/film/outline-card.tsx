"use client";
// The assistant's story outline as a card: title and logline, then who, where, how it looks,
// the scenes in order with their seconds, and the images to remember.
import { Clapperboard, Compass, Image as ImageIcon, ListOrdered, MapPin, Palette, Users } from "lucide-react";
import type { FilmOutlineCard } from "@/lib/film-api";
import f from "./film.module.css";

export function OutlineCard({ card }: { card: FilmOutlineCard }) {
  const total = card.scenes.reduce((n, s) => n + (s.seconds || 0), 0);
  const engine = ([["ต้องการ", card.want], ["อุปสรรค", card.obstacle], ["เดิมพัน", card.stakes], ["จุดหักมุม", card.turn], ["ตอนจบ", card.ending]] as const).filter(([, v]) => !!v);
  const setups = card.setups?.filter(s => s.plant || s.payoff) ?? [];
  // Story map: beats this episode tells, then the beats left for later episodes.
  const beats = card.beats?.filter(b => b.trim()) ?? [];
  const told = card.single ? beats.length : Math.min(Math.max(card.to ?? beats.length, 1), beats.length);
  return (
    <article className={f.outline} aria-label={`โครงเรื่อง ${card.title}`}>
      <header>
        <small>โครงเรื่อง{total > 0 ? ` · ${total} วิ` : ""}</small>
        {card.title && <h4>{card.title}</h4>}
        {card.logline && <p>{card.logline}</p>}
      </header>

      {engine.length > 0 && (
        <section className={f.outlineFacts}>
          <h5><Compass size={13} aria-hidden /> แกนเรื่อง</h5>
          {engine.map(([k, v]) => <p key={k}><span><b>{k}</b> {v}</span></p>)}
        </section>
      )}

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

      {(card.openingImage || card.closingImage || setups.length > 0) && (
        <section className={f.outlineFacts}>
          {card.openingImage && <p><span><b>ภาพเปิด</b> {card.openingImage}</span></p>}
          {card.closingImage && <p><span><b>ภาพปิด</b> {card.closingImage}</span></p>}
          {setups.map((s, k) => <p key={k}><span><b>ปูไว้ → เก็บ</b> {s.plant} → {s.payoff}</span></p>)}
        </section>
      )}

      {beats.length > 0 && (
        <section>
          <h5><ListOrdered size={13} aria-hidden /> แผนเรื่อง{told < beats.length ? ` · ตอนนี้เล่า ${told} จาก ${beats.length} จังหวะ` : ` · ตอนนี้เล่าครบ ${beats.length} จังหวะ`}</h5>
          <ol className={f.outlineScenes}>
            {beats.map((b, k) => (
              <li key={k} className={k >= told ? f.outlineLater : undefined}>
                <span className={f.outlineNo}>{k + 1}</span>
                <div><p>{b}</p>{k === told && <small>ตอนถัดไป</small>}</div>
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
