"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { AlertTriangle, Copy, Download, ExternalLink, Film, Loader2, Plus, RefreshCw, Send, Trash2, Wand2, X } from "lucide-react";
import w from "@/components/workbench/workbench.module.css";
import s from "./mp.module.css";
import { directorApi } from "@/lib/director-api";
import { characterVoiceLabel } from "@/lib/voice-api";
import { CONTENT_KIND_LABEL, baht, clipActive, failText, marketplaceApi, thaiDate, type AdAngle, type Clip, type Content, type ContentKind, type Product, type PromoOptions } from "@/lib/marketplace-api";
import { PromoClipForm } from "./promo-clip-form";

const CLIP_POLL_MS = 6000;
const BRIEF_MAX = 4000;

export interface ContentDraft { kind: ContentKind; title: string; brief: string }

/** Where each kind of brief is made, and which series list a finished work can be linked from. */
const STUDIO: Record<ContentKind, { href: string; label: string; mode: "director" | "film"; refType: "director_series" | "film_series"; workHref: (id: string) => string }> = {
  promo_video: { href: "/studio/director", label: "เปิดหน้าผู้กำกับ", mode: "director", refType: "director_series", workHref: (id) => `/studio/director/series/${id}` },
  short_film: { href: "/studio/film", label: "เปิดหน้าภาพยนตร์", mode: "film", refType: "film_series", workHref: (id) => `/studio/film/${id}` },
};

/** Text the user pastes into the Director or film page; built only from what they entered (and an AI angle, if picked). */
export function briefFor(p: Product, kind: ContentKind, angle?: AdAngle): string {
  const lines = [
    `${CONTENT_KIND_LABEL[kind]}สำหรับสินค้า “${p.name}”`,
    p.category && `หมวด: ${p.category}`,
    p.price > 0 && `ราคา: ${baht(p.price)}`,
    p.description && `รายละเอียด: ${p.description}`,
    p.sellingPoints && `จุดขาย: ${p.sellingPoints}`,
    angle && `แนวทาง: ${angle.format} — ${angle.title}`,
    angle?.hook && `ประโยคเปิด: ${angle.hook}`,
    angle && angle.outline.length > 0 && `ลำดับ:\n${angle.outline.map((step, i) => `${i + 1}. ${step}`).join("\n")}`,
    kind === "short_film"
      ? "รูปแบบ: หนังสั้น 30-60 วินาที เล่าเป็นเรื่อง มีตัวละครและจุดพลิกก่อนเผยสินค้า ปิดด้วยสินค้าชัด ๆ"
      : "รูปแบบ: คลิปแนวตั้ง 9:16 ยาว 15-30 วินาที เปิดด้วยฮุกใน 3 วินาทีแรก โชว์สินค้าชัด ปิดด้วยคำชวนซื้อ",
  ];
  return lines.filter(Boolean).join("\n").slice(0, BRIEF_MAX);
}

/** A side drawer over a dimmed page; Escape or the scrim closes it. */
export function Drawer({ title, subtitle, onClose, children }: { title: string; subtitle?: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <>
      <div className={s.scrim} onClick={onClose} aria-hidden />
      <aside className={s.drawer} role="dialog" aria-modal="true" aria-label={title}>
        <div className={s.drawerHead}>
          <div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
          <button type="button" className={s.iconBtn} onClick={onClose} aria-label="ปิด"><X aria-hidden /></button>
        </div>
        <div className={s.drawerBody}>{children}</div>
      </aside>
    </>
  );
}

/**
 * The product's clips. Finished and in-progress promo clips play in a dark "screening room"; new
 * clips are made in a side drawer so the results stay in view. Film briefs are listed below.
 */
export function ProductContents({ product, contents, setContents, draft, clearDraft, onShare, notify }: {
  product: Product; contents: Content[]; setContents: Dispatch<SetStateAction<Content[]>>;
  /** Pre-filled form coming from an AI angle. */
  draft: ContentDraft | null; clearDraft: () => void;
  onShare: (contentId: string) => void; notify: (text: string) => void;
}) {
  const [options, setOptions] = useState<PromoOptions | null>(null);
  const [promo, setPromo] = useState<{ scene?: string; from?: Content } | null>(draft && draft.kind === "promo_video" ? { scene: draft.brief } : null);
  const [brief, setBrief] = useState<(ContentDraft & { refId: string }) | null>(draft && draft.kind === "short_film" ? { ...draft, refId: "" } : null);
  const [finalizing, setFinalizing] = useState("");
  const finalizeKeys = useRef(new Map<string, string>());

  const clips = contents.filter((c) => c.clip);
  const briefs = contents.filter((c) => !c.clip);
  const ready = clips.filter((c) => c.clip?.status === "succeeded").length;
  const rendering = clips.some((c) => c.clip && clipActive(c.clip));

  useEffect(() => {
    const ctl = new AbortController();
    marketplaceApi.promoOptions(ctl.signal).then(setOptions).catch(() => undefined);
    return () => ctl.abort();
  }, []);

  // Clips render in the background; refresh while any is still being made.
  useEffect(() => {
    if (!rendering) return;
    const ctl = new AbortController();
    const timer = window.setInterval(() => { marketplaceApi.contents(product.id, ctl.signal).then(setContents).catch(() => undefined); }, CLIP_POLL_MS);
    return () => { window.clearInterval(timer); ctl.abort(); };
  }, [rendering, product.id, setContents]);

  const closeAll = () => { setPromo(null); setBrief(null); clearDraft(); };
  const openPromo = () => { setBrief(null); clearDraft(); setPromo({}); };
  const openAgain = (from: Content) => { setBrief(null); clearDraft(); setPromo({ from }); };
  const openBrief = (kind: ContentKind) => { setPromo(null); setBrief({ kind, title: `${CONTENT_KIND_LABEL[kind]} ${product.name}`.slice(0, 120), brief: briefFor(product, kind), refId: "" }); };

  const finalize = async (content: Content) => {
    const keys = finalizeKeys.current;
    const key = keys.get(content.id) ?? crypto.randomUUID();
    keys.set(content.id, key);
    setFinalizing(content.id);
    try {
      const updated = await marketplaceApi.finalizeClip(content.id, key);
      keys.delete(content.id);
      setContents((items) => items.map((c) => (c.id === updated.id ? updated : c)));
      notify("กำลังทำเป็นวิดีโอจริง 1080p");
    } catch (e) {
      notify(failText(e));
    } finally {
      setFinalizing("");
    }
  };
  const remove = async (content: Content) => {
    if (!window.confirm(`ลบ “${content.title}”?`)) return;
    try {
      await marketplaceApi.removeContent(content.id);
      setContents((items) => items.filter((c) => c.id !== content.id));
      notify("ลบแล้ว");
    } catch (e) {
      notify(failText(e));
    }
  };

  return (
    <div className={s.main}>
      <section className={s.stage} aria-label="คลิปของสินค้านี้">
        <div className={s.stageHead}>
          <div>
            <h3>คลิปของสินค้านี้</h3>
            <p>{clips.length === 0 ? "ยังไม่มีคลิป" : `${ready} คลิปพร้อมโพสต์${rendering ? " · กำลังสร้างอยู่" : ""}${clips.length > ready ? ` · ทั้งหมด ${clips.length}` : ""}`}</p>
          </div>
          <div className={s.actions}>
            <button type="button" className={s.btnDark} onClick={() => openBrief("short_film")}><Film aria-hidden />บรีฟหนังสั้น</button>
            {options?.available && <button type="button" className={s.btnPrimary} onClick={openPromo}><Wand2 aria-hidden />สร้างคลิปใหม่</button>}
          </div>
        </div>

        {clips.length === 0 ? (
          <div className={s.stageEmpty}>
            <div className={s.previewRow} aria-hidden><span className={s.ghostFrame} /><span className={s.ghostFrame} /><span className={s.ghostFrame} /></div>
            <h3>สร้างคลิปแรกจากรูปสินค้า</h3>
            <p>{product.images.length ? `ใช้รูปสินค้า ${product.images.length} รูปที่มีอยู่ AI ทำคลิปแนวตั้งพร้อมคนใช้สินค้าจริงและเสียงพากย์ไทย ใช้เวลาราว 1-3 นาที` : "เพิ่มรูปสินค้าในขั้น “ข้อมูลสินค้า” ก่อน หรือแนบรูประหว่างสร้างคลิปก็ได้"}</p>
            {options?.available
              ? <button type="button" className={s.btnPrimary} onClick={openPromo}><Wand2 aria-hidden />สร้างคลิปโปรโมท</button>
              : <p>ระบบสร้างวิดีโอยังไม่พร้อมใช้งาน</p>}
          </div>
        ) : (
          <div className={s.reel}>
            {clips.map((c) => c.clip && (
              <ClipTile key={c.id} content={c} clip={c.clip} options={options} finalizing={finalizing === c.id}
                onFinalize={() => void finalize(c)} onAgain={() => openAgain(c)} onShare={() => onShare(c.id)} onRemove={() => void remove(c)} />
            ))}
          </div>
        )}
      </section>

      {briefs.length > 0 && (
        <section className={s.panel} aria-label="บรีฟที่ส่งไปทำต่อ">
          <div><h2 className={s.h2}>บรีฟที่ส่งไปทำต่อ</h2><p className={s.note}>บรีฟหนังสั้นที่นำไปสร้างในหน้าภาพยนตร์</p></div>
          {briefs.map((c) => <BriefRow key={c.id} content={c} notify={notify} onShare={() => onShare(c.id)} onRemove={() => void remove(c)} />)}
        </section>
      )}

      {promo && options && (
        <Drawer title={promo.from ? "เจนคลิปใหม่" : "สร้างคลิปโปรโมท"} subtitle={product.name} onClose={closeAll}>
          <PromoClipForm key={promo.from?.id ?? promo.scene ?? ""} product={product} options={options} initialScene={promo.scene} from={promo.from?.clip} notify={notify} onClose={closeAll}
            onCreated={(created) => { setContents((items) => [created, ...items]); closeAll(); notify("เริ่มสร้างคลิปแล้ว ใช้เวลาประมาณ 1-3 นาที"); }} />
        </Drawer>
      )}
      {brief && (
        <Drawer title={CONTENT_KIND_LABEL[brief.kind]} subtitle="เตรียมบรีฟไปสร้างต่อ แล้วกลับมาผูกงาน" onClose={closeAll}>
          <BriefForm product={product} initial={brief} notify={notify} onClose={closeAll} onSaved={(created) => { setContents((items) => [created, ...items]); closeAll(); notify("บันทึกบรีฟแล้ว"); }} />
        </Drawer>
      )}
    </div>
  );
}

const CLIP_STATUS: Record<Clip["status"], string> = {
  queued: "รอคิว", submitted: "กำลังสร้าง", processing: "กำลังสร้าง", succeeded: "พร้อมโพสต์", failed: "สร้างไม่สำเร็จ", cancelled: "ยกเลิกแล้ว", unknown: "ไม่ทราบสถานะ",
};

function ClipTile({ content, clip, options, finalizing, onFinalize, onAgain, onShare, onRemove }: {
  content: Content; clip: Clip; options: PromoOptions | null; finalizing: boolean;
  onFinalize: () => void; onAgain: () => void; onShare: () => void; onRemove: () => void;
}) {
  const active = clipActive(clip);
  const done = clip.status === "succeeded" && !!clip.videoUrl;
  const who = clip.actor ? `${clip.actor === "animal" ? "สัตว์" : "คน"}ใช้จริง` : "โชว์สินค้า";
  const voice = clip.voice ? `${clip.speaker === "actor" ? "คนในคลิปพูด" : "ผู้บรรยาย"} · ${characterVoiceLabel(clip.voice)}` : "เพลงอย่างเดียว";
  return (
    <article className={s.clip}>
      <div className={s.frame} data-ratio={clip.aspectRatio}>
        {done ? <video src={clip.videoUrl} poster={clip.thumbnailUrl} controls playsInline preload="metadata" aria-label={content.title} />
          : active ? (
            <div className={s.frameState}>
              {/* The video provider reports no percentage (the API sends 0 until done), so show a busy ring, not a fake %. */}
              <span className={`${s.ring} ${s.ringBusy}`} aria-hidden />
              <span>{clip.status === "queued" ? "รอคิว" : "กำลังสร้างคลิป"}</span>
              <span style={{ fontSize: 12, opacity: 0.7 }}>{clip.estimatedSecondsRemaining ? `อีกราว ${Math.ceil(clip.estimatedSecondsRemaining / 60)} นาที` : "ใช้เวลาสักครู่ · ออกจากหน้านี้ได้"}</span>
            </div>
          ) : <div className={s.frameState}><AlertTriangle aria-hidden /><span>{CLIP_STATUS[clip.status]}</span>{clip.errorMessage && <span style={{ fontSize: 12 }}>{clip.errorMessage}</span>}</div>}
        <div className={s.badges}>
          {clip.isDraft ? <span className={`${s.badge} ${s.badgeDraft}`}>ร่าง 480p</span> : clip.finalized ? <span className={s.badge}>1080p</span> : null}
        </div>
        <button type="button" className={`${s.iconBtn} ${s.clipDelete}`} onClick={onRemove} aria-label={`ลบ ${content.title}`} title="ลบคลิป"><Trash2 aria-hidden /></button>
      </div>
      <div className={s.clipInfo}>
        <h4 className={s.clipTitle}>{clip.styleLabel} · {clip.durationSeconds} วิ</h4>
        <p className={s.clipMeta}>{who}{clip.actorDescription ? ` (${clip.actorDescription})` : ""} · {voice} · {thaiDate(content.createdAt)}</p>
        <details className={s.details}>
          <summary>ดูบทและเช็กลิสต์ก่อนโพสต์</summary>
          <p>{clip.scene}</p>
          {clip.voiceover && <p className={s.quote}>“{clip.voiceover}”</p>}
          {done && <p className={s.postHint}>ก่อนโพสต์: ดูว่าสินค้าตรงกับของจริง (สี ทรง 1 ชิ้น) · TikTok เปิดป้าย AI-generated และ Commercial content แล้วใส่ตะกร้าเอง · Shopee Video เปิด AI-generated</p>}
        </details>
      </div>
      <div className={s.clipActions}>
        {done && clip.isDraft && !clip.finalized && (
          <button type="button" className={`${s.btnPrimary} ${s.sm} ${s.wide}`} disabled={finalizing} onClick={onFinalize}>
            {finalizing ? <Loader2 className={s.spin} aria-hidden /> : <Wand2 aria-hidden />}ทำเป็น 1080p{options?.videoPoints ? ` · ${options.videoPoints} พอยต์` : ""}
          </button>
        )}
        {done && <a className={`${s.btnDark} ${s.sm}`} href={clip.videoUrl} target="_blank" rel="noopener noreferrer" download><Download aria-hidden /><span className={s.btnText}>ดาวน์โหลด</span></a>}
        {done && <button type="button" className={`${s.btnDark} ${s.sm}`} onClick={onShare}><Send aria-hidden /><span className={s.btnText}>โพสต์</span></button>}
        {!active && options?.available && <button type="button" className={`${s.btnDark} ${s.sm} ${s.wide}`} onClick={onAgain}><RefreshCw aria-hidden /><span className={s.btnText}>เจนใหม่</span></button>}
      </div>
    </article>
  );
}

function BriefRow({ content, notify, onShare, onRemove }: { content: Content; notify: (text: string) => void; onShare: () => void; onRemove: () => void }) {
  const copy = async () => {
    try { await navigator.clipboard.writeText(content.brief); notify("คัดลอกบรีฟแล้ว"); }
    catch { notify("คัดลอกไม่สำเร็จ กรุณาเลือกข้อความแล้วคัดลอกเอง"); }
  };
  return (
    <div className={s.row}>
      <div style={{ minWidth: 0, flex: 1 }}>
        <h4>{content.title}</h4>
        <span className={`${s.muted} ${s.small}`}>{CONTENT_KIND_LABEL[content.kind]} · {thaiDate(content.createdAt)} · {content.refId ? "ผูกกับงานแล้ว" : "ยังไม่ผูกกับงาน"}</span>
      </div>
      <div className={s.actions}>
        {content.refId && content.refType && content.refType !== "video_job" && <Link className={`${s.btn} ${s.sm}`} href={STUDIO[content.kind].workHref(content.refId)}><ExternalLink aria-hidden />เปิดงาน</Link>}
        {content.brief && <button type="button" className={`${s.btnGhost} ${s.sm}`} onClick={() => void copy()}><Copy aria-hidden />คัดลอกบรีฟ</button>}
        <button type="button" className={`${s.btnGhost} ${s.sm}`} onClick={onShare}><Send aria-hidden />โพสต์</button>
        <button type="button" className={`${s.btnGhost} ${s.sm}`} onClick={onRemove} aria-label={`ลบ ${content.title}`}><Trash2 aria-hidden /></button>
      </div>
    </div>
  );
}

function BriefForm({ product, initial, onSaved, onClose, notify }: {
  product: Product; initial: ContentDraft & { refId: string }; onSaved: (content: Content) => void; onClose: () => void; notify: (text: string) => void;
}) {
  const [form, setForm] = useState(initial);
  const [series, setSeries] = useState<{ id: string; name: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const studio = STUDIO[form.kind];

  useEffect(() => {
    const ctl = new AbortController();
    directorApi.listSeries(1, ctl.signal, studio.mode).then((list) => setSeries(list.items.map(({ id, name }) => ({ id, name })))).catch(() => undefined);
    return () => ctl.abort();
  }, [studio.mode]);

  const copy = async () => {
    try { await navigator.clipboard.writeText(form.brief); notify("คัดลอกบรีฟแล้ว"); }
    catch { notify("คัดลอกไม่สำเร็จ กรุณาเลือกข้อความแล้วคัดลอกเอง"); }
  };
  const save = async () => {
    setBusy(true);
    try {
      onSaved(await marketplaceApi.createContent(product.id, {
        kind: form.kind, title: form.title.trim(), brief: form.brief.trim(),
        ...(form.refId ? { refType: studio.refType, refId: form.refId } : {}),
      }));
    } catch (e) {
      notify(failText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className={s.main} style={{ gap: 14 }} onSubmit={(e) => { e.preventDefault(); if (form.title.trim() && !busy) void save(); }}>
      <ol className={s.note} style={{ paddingLeft: 18, margin: 0, fontSize: 13 }}>
        <li>ตรวจบรีฟ แล้วกด “คัดลอกบรีฟ”</li>
        <li>{studio.label} วางบรีฟ และใช้รูปสินค้าเป็นภาพอ้างอิง</li>
        <li>กลับมาเลือกงานใน “ผูกกับงาน” แล้วบันทึก</li>
      </ol>
      <label className={w.field}>ชื่อ
        <input value={form.title} maxLength={120} onChange={(e) => setForm({ ...form, title: e.target.value })} />
      </label>
      <label className={w.field}><span className={w.fieldRow}>บรีฟ<span className={w.counter}>{form.brief.length}/{BRIEF_MAX}</span></span>
        <textarea value={form.brief} maxLength={BRIEF_MAX} style={{ minHeight: 220 }} onChange={(e) => setForm({ ...form, brief: e.target.value })} />
      </label>
      <div className={s.actions}>
        <button type="button" className={s.btn} onClick={() => void copy()}><Copy aria-hidden />คัดลอกบรีฟ</button>
        <Link className={s.btn} href={studio.href} target="_blank" rel="noopener noreferrer"><ExternalLink aria-hidden />{studio.label}</Link>
      </div>
      <label className={w.field}>ผูกกับงาน (ไม่บังคับ)
        <select value={form.refId} onChange={(e) => setForm({ ...form, refId: e.target.value })}>
          <option value="">ยังไม่ผูก</option>
          {series.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </label>
      <button className={`${s.btnPrimary} ${s.block}`} disabled={!form.title.trim() || busy}>
        {busy ? <Loader2 className={s.spin} aria-hidden /> : <Plus aria-hidden />}บันทึกบรีฟ
      </button>
      <button type="button" className={`${s.btnGhost} ${s.block}`} onClick={onClose}>ยกเลิก</button>
    </form>
  );
}
