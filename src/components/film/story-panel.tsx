"use client";
// Step 1 of an episode: the story the planning assistant wrote, laid out like the outline card in
// the chat: the synopsis as the scenes in order (or as short sections), and the story engine.
import { Clapperboard, Compass, MapPin, MessagesSquare, Palette } from "lucide-react";
import { STYLE_LABEL, clock, type FilmEpisode, type FilmOutlineCard } from "@/lib/film-api";
import f from "./film.module.css";
import x from "./film-work.module.css";

type Block = { kind: "head"; text: string } | { kind: "item"; label: string; text: string } | { kind: "text"; text: string };

/**
 * A synopsis written as plain text (older plans store the outline flattened: "แกนเรื่อง" headings,
 * "• label: text" lines, "label: text" facts) as sections that keep their lines apart.
 */
function synopsisBlocks(text: string): Block[] {
  return text.split(/\n+/).map((l) => l.trim()).filter(Boolean).map((l): Block => {
    const bullet = l.match(/^[•\-*]\s*(.+)$/);
    const body = bullet ? bullet[1] : l;
    const fact = body.match(/^([^:：]{1,24})[:：]\s*(.+)$/);
    if (fact) return { kind: "item", label: fact[1].trim(), text: fact[2].trim() };
    if (bullet) return { kind: "item", label: "", text: body };
    if (l.length <= 24 && !/[.。!?]$/.test(l)) return { kind: "head", text: l };
    return { kind: "text", text: l };
  });
}

export function StoryPanel({ ep, title, total }: { ep: FilmEpisode; title: string; total: number }) {
  if (!ep.story) {
    return (
      <div className={x.center}>
        <MessagesSquare />
        <h3>ยังไม่ได้วางเรื่อง</h3>
        <p>เล่าไอเดียในแชตทางขวา เลือกความยาว แล้วกดส่ง ผู้ช่วยจะเขียนเรื่องย่อ สร้างองค์ประกอบ และแตกเป็นช็อตให้</p>
      </div>
    );
  }
  const story = ep.story;
  // The outline the shots were planned from (the latest one approved in the chat), if any.
  const card: FilmOutlineCard | undefined = [...ep.messages].reverse().find((m) => m.outlineCard)?.outlineCard;
  const own = [story.want, story.obstacle, story.stakes, story.turn, story.ending].some(Boolean);
  const src = own ? story : card;
  const engine: [string, string][] = ([["ต้องการ", src?.want], ["อุปสรรค", src?.obstacle], ["เดิมพัน", src?.stakes], ["จุดหักมุม", src?.turn], ["ตอนจบ", src?.ending]] as [string, string | undefined][])
    .flatMap(([k, v]) => (v ? [[k, v] as [string, string]] : []));
  const scenes = card?.scenes.filter((s) => s.title || s.beat) ?? [];
  const blocks = scenes.length ? [] : synopsisBlocks(story.synopsis);
  return (
    <>
      <div className={f.titleRow}><h1>{story.title || title}</h1><div className={f.pills}><span>{clock(Math.round(total))}</span><span>{ep.aspectRatio}</span><span>{STYLE_LABEL[ep.style] ?? ep.style}</span></div></div>
      {story.logline && <p className={f.logline}>{story.logline}</p>}
      <div className={f.twoCol}>
        <section className={`${f.box} ${f.storyBox}`}>
          <h3><Clapperboard size={13} aria-hidden /> เรื่องย่อ</h3>
          {scenes.length > 0 ? (
            <ol className={f.outlineScenes}>
              {scenes.map((s, k) => (
                <li key={k}>
                  <span className={f.outlineNo}>{k + 1}</span>
                  <div><b>{s.title}</b>{s.seconds > 0 && <small>{s.seconds} วิ</small>}{s.beat && <p>{s.beat}</p>}</div>
                </li>
              ))}
            </ol>
          ) : blocks.length > 0 ? (
            <div className={f.storyBlocks}>
              {blocks.map((b, k) => b.kind === "head" ? <h4 key={k}>{b.text}</h4>
                : b.kind === "item" ? <p key={k} data-item>{b.label && <b>{b.label}</b>} {b.text}</p>
                : <p key={k}>{b.text}</p>)}
            </div>
          ) : <p>—</p>}
          {card && (card.world || card.look) && (
            <div className={f.outlineFacts}>
              {card.world && <p><MapPin size={13} aria-hidden /><span><b>โลกของเรื่อง</b> {card.world}</span></p>}
              {card.look && <p><Palette size={13} aria-hidden /><span><b>โทนภาพ</b> {card.look}</span></p>}
            </div>
          )}
        </section>
        <section className={`${f.box} ${f.storyBox}`}>
          <h3><Compass size={13} aria-hidden /> แกนเรื่อง</h3>
          {engine.length > 0 ? (
            <dl className={f.storyEngine}>
              {engine.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
          ) : <p>{(!card && story.theme) || "—"}</p>}
          {!card && engine.length > 0 && story.theme && <p className={f.storyTheme}><b>แก่นเรื่อง</b> {story.theme}</p>}
        </section>
      </div>
      <p className={x.hint}>อยากเปลี่ยนเรื่อง พิมพ์บอกผู้ช่วยในแชตทางขวา หรือแก้รายละเอียดเองในขั้นองค์ประกอบและสตูดิโอ</p>
    </>
  );
}
