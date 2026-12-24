"use client";

import { useEffect, useRef, useState } from "react";
import type { ShowcaseItem } from "@/lib/showcase";
import { pickReel } from "./showcase-pick";
import { Figure, Scene, type SceneKey } from "./scenes";
import s from "./landing.module.css";

type Fallback = { scene: SceneKey; title: string; subtitle: string; duration: string; figure: boolean; tall: boolean };

const FALLBACK: Fallback[] = [
  { scene: "sunset", title: "ทางกลับบ้าน", subtitle: "Seedance", duration: "8 วิ", figure: true, tall: false },
  { scene: "neon", title: "คืนที่เมืองไม่หลับ", subtitle: "Seedance", duration: "5 วิ", figure: true, tall: true },
  { scene: "studio", title: "น้ำหอม Lumière", subtitle: "ภาพสินค้า", duration: "ภาพ", figure: false, tall: false },
  { scene: "ocean", title: "ทะเลเดือนเมษา", subtitle: "แบบร่าง 480p", duration: "5 วิ", figure: true, tall: false },
  { scene: "anime", title: "ฤดูร้อนของมายา", subtitle: "Seedance", duration: "10 วิ", figure: true, tall: true },
  { scene: "forest", title: "ป่าแห่งแสง", subtitle: "Seedance", duration: "8 วิ", figure: false, tall: false },
];

const TALL = new Set(["9:16", "3:4", "4:5"]);

/** Repeat a short list until one copy is wider than the viewport, then duplicate it for a seamless loop. */
function loop<T>(list: T[], min = 6): T[] {
  if (!list.length) return [];
  let base = list;
  while (base.length < min) base = base.concat(list);
  return base.concat(base);
}

function VideoCard({ item }: { item: ShowcaseItem }) {
  const card = useRef<HTMLDivElement>(null);
  const [onScreen, setOnScreen] = useState(false);

  // The reel repeats every clip several times; only cards on screen get a real <video>,
  // the rest show the poster, so the page never opens dozens of video streams at once.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !card.current) return;
    const io = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { threshold: 0.25 });
    io.observe(card.current);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={card} className={`${s.card} ${TALL.has(item.aspectRatio) ? s.cardTall : ""} ${item.thumbnailUrl ? "" : s.cardLoading}`}>
      {item.thumbnailUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL; next/image would cache it past expiry
        <img className={s.cardVideo} src={item.thumbnailUrl} alt={onScreen ? "" : item.title} loading="lazy" />
      )}
      {onScreen && (
        <video className={s.cardVideo} src={item.mediaUrl} muted loop playsInline autoPlay aria-label={item.title} onLoadedData={(e) => { e.currentTarget.dataset.ready = ""; }} />
      )}
      <div className={s.meta}>
        <span>
          <b>{item.title}</b>
          {item.subtitle}
        </span>
        <i>{item.duration} วิ</i>
      </div>
    </div>
  );
}

function FallbackCard({ item, delay }: { item: Fallback; delay: number }) {
  return (
    <div className={`${s.card} ${item.tall ? s.cardTall : ""}`} aria-hidden>
      <Scene kind={item.scene} style={{ animationDelay: `-${delay * 2}s` }} />
      {item.figure && <Figure />}
      <div className={s.meta}>
        <span>
          <b>{item.title}</b>
          {item.subtitle}
        </span>
        <i>{item.duration}</i>
      </div>
    </div>
  );
}

const REEL_MIN = 3;
const RETRY_MS = 3000;

/**
 * The page is prerendered; when the API gave no clips at that moment, the browser asks for them again,
 * so visitors see a loading strip for a moment instead of drawings that later turn into clips. The
 * drawings are for a site that really has no clips.
 */
function useReel(initial: ShowcaseItem[]): { items: ShowcaseItem[]; waiting: boolean } {
  const [late, setLate] = useState<{ items: ShowcaseItem[]; waiting: boolean }>({ items: [], waiting: true });
  const enough = initial.length >= REEL_MIN;
  useEffect(() => {
    if (enough) return;
    const controller = new AbortController();
    let timer: number | undefined;
    const ask = async (again: boolean) => {
      let items: ShowcaseItem[] = [];
      try {
        const res = await fetch("/api/showcase", { signal: controller.signal });
        if (res.ok) items = pickReel(((await res.json()) as { items: ShowcaseItem[] }).items);
      } catch {
        if (controller.signal.aborted) return;
      }
      if (items.length < REEL_MIN && again) timer = window.setTimeout(() => void ask(false), RETRY_MS);
      else setLate({ items, waiting: false });
    };
    void ask(true);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [enough]);
  return enough ? { items: initial, waiting: false } : late;
}

export function ShowcaseReel({ items: initial }: { items: ShowcaseItem[] }) {
  const { items, waiting } = useReel(initial);

  if (waiting) {
    return (
      <div className={s.reel} role="status" aria-label="กำลังโหลดตัวอย่างผลงาน">
        {[0, 1].map((row) => (
          <div key={row} className={`${s.track} ${row ? s.trackRev : ""}`}>
            {loop(FALLBACK, 6).map((item, i) => (
              <div key={i} className={`${s.card} ${s.cardLoading} ${s.cardGhost} ${(item.tall ? i : i + row) % 3 === 1 ? s.cardTall : ""}`} aria-hidden />
            ))}
          </div>
        ))}
      </div>
    );
  }
  if (items.length >= REEL_MIN) {
    const half = Math.ceil(items.length / 2);
    const first = items.slice(0, half).concat(items.slice(half));
    const second = items.slice(half).concat(items.slice(0, half)).reverse();
    return (
      <div className={s.reel} aria-label="ตัวอย่างผลงาน">
        <div className={s.track}>
          {loop(first).map((item, i) => (
            <VideoCard key={`a${i}`} item={item} />
          ))}
        </div>
        <div className={`${s.track} ${s.trackRev}`}>
          {loop(second).map((item, i) => (
            <VideoCard key={`b${i}`} item={item} />
          ))}
        </div>
      </div>
    );
  }

  const reversed = [...FALLBACK].reverse().map((item, i) => ({ ...item, figure: item.scene !== "studio" && i % 2 === 1, tall: i % 3 === 1 }));
  return (
    <div className={s.reel} aria-label="ตัวอย่างผลงาน">
      <div className={s.track}>
        {loop(FALLBACK, 6).map((item, i) => (
          <FallbackCard key={`a${i}`} item={item} delay={i} />
        ))}
      </div>
      <div className={`${s.track} ${s.trackRev}`}>
        {loop(reversed, 6).map((item, i) => (
          <FallbackCard key={`b${i}`} item={item} delay={i} />
        ))}
      </div>
    </div>
  );
}
