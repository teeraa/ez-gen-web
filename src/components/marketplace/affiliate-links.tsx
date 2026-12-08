"use client";
import { useState } from "react";
import { Check, Copy, ExternalLink, Loader2, Plus, Trash2 } from "lucide-react";
import w from "@/components/workbench/workbench.module.css";
import s from "./mp.module.css";
import { AFFILIATE_SOURCES, PLATFORMS, PLATFORM_LABEL, failText, marketplaceApi, safeLink, thaiDate, type AffiliateLink, type Platform } from "@/lib/marketplace-api";

const MAX_LINKS = 20;

/** Copies text and shows a check on the button for a moment. */
export function CopyButton({ text, label, className, notify }: { text: string; label: string; className?: string; notify: (t: string) => void }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    } catch {
      notify("คัดลอกไม่สำเร็จ กรุณาเลือกข้อความแล้วคัดลอกเอง");
    }
  };
  return (
    <button type="button" className={className ?? `${s.btn} ${s.sm}`} onClick={() => void copy()} aria-label={label} title={label}>
      {done ? <Check aria-hidden /> : <Copy aria-hidden />}{className?.includes(s.iconBtn) ? null : done ? "คัดลอกแล้ว" : "คัดลอก"}
    </button>
  );
}

/**
 * A creator's affiliate links for one product. Links are kept exactly as the program gave them;
 * several are allowed (per platform or campaign) and posts record which one they used.
 */
export function AffiliateLinks({ productId, platform, links, onChange, notify }: {
  productId: string; platform: Platform | ""; links: AffiliateLink[]; onChange: (next: AffiliateLink[]) => void; notify: (t: string) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ platform: (platform || "tiktok_shop") as Platform, url: "", label: "" });
  const [busy, setBusy] = useState(false);
  const valid = /^(https?:\/\/)?[^\s/]+\.[^\s]+$/i.test(draft.url.trim());

  const add = async () => {
    setBusy(true);
    try {
      const link = await marketplaceApi.createLink(productId, { platform: draft.platform, url: draft.url.trim(), label: draft.label.trim() });
      onChange([...links, link]);
      setDraft({ ...draft, url: "", label: "" });
      setAdding(false);
      notify("เพิ่มลิงก์ affiliate แล้ว");
    } catch (e) {
      notify(failText(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = async (link: AffiliateLink) => {
    if (!window.confirm("ลบลิงก์นี้? โพสต์ที่บันทึกไว้จะไม่ผูกกับลิงก์นี้อีก")) return;
    try {
      await marketplaceApi.removeLink(link.id);
      onChange(links.filter((l) => l.id !== link.id));
    } catch (e) {
      notify(failText(e));
    }
  };

  return (
    <section className={s.panel} aria-label="ลิงก์ affiliate">
      <div className={s.sectionHead}>
        <div><h2 className={s.h2}>ลิงก์ affiliate</h2><p className={s.note}>ลิงก์ที่ได้จากโปรแกรม affiliate ใช้แยกตามแพลตฟอร์มหรือแคมเปญได้ ระบบเก็บตามที่วางไว้ ไม่แก้ไขลิงก์</p></div>
        {!adding && links.length < MAX_LINKS && <button type="button" className={s.btn} onClick={() => setAdding(true)}><Plus aria-hidden />เพิ่มลิงก์</button>}
      </div>
      {links.length === 0 && !adding && <p className={s.note}>ยังไม่มีลิงก์ เพิ่มลิงก์ affiliate ของคุณเพื่อใช้ตอนโพสต์</p>}
      {links.map((l) => {
        const href = safeLink(l.url);
        return (
          <div key={l.id} className={s.row}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <h4>{PLATFORM_LABEL[l.platform]}{l.label ? ` · ${l.label}` : ""}</h4>
              <p className={s.note} style={{ overflowWrap: "anywhere" }}>{l.url} · เพิ่มเมื่อ {thaiDate(l.createdAt)}</p>
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <CopyButton text={l.url} label="คัดลอกลิงก์" notify={notify} />
              {href && <a className={s.iconBtn} href={href} target="_blank" rel="noopener noreferrer" aria-label="เปิดลิงก์" title="เปิดลิงก์"><ExternalLink aria-hidden /></a>}
              <button type="button" className={s.iconBtn} aria-label="ลบลิงก์" title="ลบลิงก์" onClick={() => void remove(l)}><Trash2 aria-hidden /></button>
            </div>
          </div>
        );
      })}
      {adding && (
        <form className={s.row} style={{ flexDirection: "column", alignItems: "stretch" }} onSubmit={(e) => { e.preventDefault(); if (valid && !busy) void add(); }}>
          <div className={w.chips} role="group" aria-label="แพลตฟอร์ม">
            {PLATFORMS.map((p) => <button key={p} type="button" aria-pressed={draft.platform === p} onClick={() => setDraft({ ...draft, platform: p })}>{PLATFORM_LABEL[p]}</button>)}
          </div>
          <label className={w.field}>ลิงก์ affiliate *
            <input value={draft.url} maxLength={500} placeholder="ลิงก์จากโปรแกรม affiliate" onChange={(e) => setDraft({ ...draft, url: e.target.value })} autoFocus />
            <small>
              {AFFILIATE_SOURCES[draft.platform].how}
              {AFFILIATE_SOURCES[draft.platform].url && <> · <a href={AFFILIATE_SOURCES[draft.platform].url} target="_blank" rel="noopener noreferrer">เปิด {PLATFORM_LABEL[draft.platform]} Affiliate</a></>}
            </small>
          </label>
          <label className={w.field}>ชื่อเรียก (ไม่บังคับ)
            <input value={draft.label} maxLength={60} placeholder="เช่น แคมเปญ 12.12" onChange={(e) => setDraft({ ...draft, label: e.target.value })} />
          </label>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button type="button" className={s.btnGhost} onClick={() => setAdding(false)}>ยกเลิก</button>
            <button className={s.btnPrimary} disabled={!valid || busy}>{busy ? <Loader2 className={s.spin} aria-hidden /> : <Plus aria-hidden />}เพิ่มลิงก์</button>
          </div>
        </form>
      )}
    </section>
  );
}
