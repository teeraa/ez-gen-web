"use client";
import { useState, type Dispatch, type SetStateAction } from "react";
import { Copy, ExternalLink, History, Loader2, Send, ShieldCheck, Sparkles, Trash2 } from "lucide-react";
import { Dialog } from "@/components/ui";
import w from "@/components/workbench/workbench.module.css";
import m from "./marketplace.module.css";
import { PLATFORMS, PLATFORM_LABEL, failText, marketplaceApi, safeLink, thaiDate, todayISO, type Content, type Platform, type PostCaption, type Product, type Publish } from "@/lib/marketplace-api";
import { channelUrl } from "./marketplace-ui";
import { TikTokSend } from "./tiktok-send";

const CAPTION_MAX = 2200;

/**
 * Manual sharing: the user posts on the platform themselves, using the caption prepared here,
 * then logs the post so it shows up next to the sales figures.
 */
export function ProductShare({ product, contents, publishes, setPublishes, initialContentId, onAskAdvice, notify }: {
  product: Product; contents: Content[]; publishes: Publish[]; setPublishes: Dispatch<SetStateAction<Publish[]>>;
  initialContentId: string; onAskAdvice: () => void; notify: (text: string) => void;
}) {
  const affiliate = product.shopKind === "affiliate";
  const links = product.links ?? [];
  const [platform, setPlatform] = useState<Platform>(product.affiliatePlatform || "tiktok_shop");
  const [linkId, setLinkId] = useState(() => (links.find((l) => l.platform === (product.affiliatePlatform || "tiktok_shop")) ?? links[0])?.id ?? "");
  const [drafting, setDrafting] = useState(false);
  const [draft, setDraft] = useState<PostCaption | null>(null);
  const [contentId, setContentId] = useState(contents.some((c) => c.id === initialContentId) ? initialContentId : "");
  const [caption, setCaption] = useState("");
  const [postUrl, setPostUrl] = useState("");
  const [postedOn, setPostedOn] = useState(todayISO);
  const [busy, setBusy] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const listing = affiliate ? safeLink(product.productUrl) : channelUrl(product, platform);
  const titleOf = (id: string | null) => contents.find((c) => c.id === id)?.title;
  const link = links.find((l) => l.id === linkId);
  const linkName = (id: string | null) => { const l = links.find((x) => x.id === id); return l ? `${PLATFORM_LABEL[l.platform]}${l.label ? ` · ${l.label}` : ""}` : ""; };
  void onAskAdvice;

  const pick = (p: Platform) => {
    setPlatform(p);
    setDraft(null);
    const match = links.find((l) => l.platform === p);
    if (match) setLinkId(match.id);
  };
  // The API writes the caption and always adds the disclosure lines (affiliate link, AI-made clip).
  const writeCaption = async () => {
    if (caption.trim() && !window.confirm("แทนที่แคปชันที่เขียนไว้?")) return;
    setDrafting(true);
    try {
      const out = await marketplaceApi.postCaption(product.id, platform, contentId || undefined);
      setDraft(out);
      setCaption(out.full.slice(0, CAPTION_MAX));
    } catch (e) {
      notify(failText(e));
    } finally {
      setDrafting(false);
    }
  };
  const disclosureMissing = affiliate && caption.trim() !== "" && !/affiliate|ค่าคอม/i.test(caption);
  const copy = async () => {
    try { await navigator.clipboard.writeText(caption); notify("คัดลอกแคปชันแล้ว"); }
    catch { notify("คัดลอกไม่สำเร็จ กรุณาเลือกข้อความแล้วคัดลอกเอง"); }
  };

  const save = async () => {
    setBusy(true);
    try {
      const created = await marketplaceApi.createPublish(product.id, { platform, caption: caption.trim(), postUrl: postUrl.trim(), postedOn, ...(contentId ? { contentId } : {}), ...(affiliate && linkId ? { linkId } : {}) });
      setPublishes((items) => [created, ...items].sort((a, b) => b.postedOn.localeCompare(a.postedOn)));
      setPostUrl("");
      notify("บันทึกการโพสต์แล้ว");
    } catch (e) {
      notify(failText(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (publish: Publish) => {
    try {
      await marketplaceApi.removePublish(publish.id);
      setPublishes((items) => items.filter((p) => p.id !== publish.id));
      notify("ลบรายการโพสต์แล้ว");
    } catch (e) {
      notify(failText(e));
    }
  };

  return (
    <>
      <form className={`${w.panel} ${m.shareForm}`} aria-label="แชร์ไปแพลตฟอร์ม" onSubmit={(e) => { e.preventDefault(); if (!busy && postedOn) void save(); }}>
        <div className={m.shareHead}>
          <h2>แชร์ไปแพลตฟอร์ม</h2>
          <button type="button" className={w.secondary} aria-haspopup="dialog" onClick={() => setHistoryOpen(true)}>
            <History aria-hidden />ประวัติการโพสต์{publishes.length > 0 && <span className={m.countBadge}>{publishes.length}</span>}
          </button>
        </div>
        <p className={m.notice}>ระบบเตรียมแคปชันให้ คุณตรวจคลิปแล้วโพสต์เองบนแพลตฟอร์ม แล้วกลับมาบันทึกไว้ที่นี่ สำหรับ TikTok ส่งคลิปเข้าแอปเป็นแบบร่างได้โดยไม่ต้องดาวน์โหลด</p>
        <fieldset className={w.field} style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ marginBottom: 6 }}>แพลตฟอร์ม</legend>
          <div className={w.chips}>
            {PLATFORMS.map((p) => <button key={p} type="button" aria-pressed={platform === p} onClick={() => pick(p)}>{PLATFORM_LABEL[p]}</button>)}
          </div>
        </fieldset>
        <label className={w.field}>คอนเทนต์ที่ใช้โพสต์
          <select value={contentId} onChange={(e) => setContentId(e.target.value)}>
            <option value="">ไม่ระบุ</option>
            {contents.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </label>
        {affiliate && (
          <label className={w.field}>ลิงก์ affiliate ที่ใช้
            {links.length === 0 ? <small>ยังไม่มีลิงก์ เพิ่มได้ที่ขั้น “ข้อมูลสินค้า”</small> : (
              <select value={linkId} onChange={(e) => setLinkId(e.target.value)}>
                {links.map((l) => <option key={l.id} value={l.id}>{PLATFORM_LABEL[l.platform]}{l.label ? ` · ${l.label}` : ""}</option>)}
              </select>
            )}
            {link && link.platform !== platform && <small>ลิงก์นี้เป็นของ {PLATFORM_LABEL[link.platform]} ไม่ใช่ {PLATFORM_LABEL[platform]}</small>}
          </label>
        )}
        <label className={w.field}><span className={w.fieldRow}>แคปชัน<span className={w.counter}>{caption.length}/{CAPTION_MAX}</span></span>
          <textarea value={caption} maxLength={CAPTION_MAX} onChange={(e) => setCaption(e.target.value)} placeholder="กด “เขียนแคปชัน” ให้ระบบร่างพร้อมป้ายเปิดเผย หรือเขียนเอง" />
          {disclosureMissing && <small className={m.down}>แคปชันยังไม่มีข้อความเปิดเผยว่าเป็นลิงก์ affiliate ควรใส่ก่อนโพสต์</small>}
        </label>
        <div className={w.toolbar}>
          <button type="button" className={w.secondary} disabled={drafting} onClick={() => void writeCaption()}>
            {drafting ? <Loader2 className={m.spin} aria-hidden /> : <Sparkles aria-hidden />}{drafting ? "กำลังเขียน…" : "เขียนแคปชัน"}
          </button>
          <button type="button" className={w.secondary} disabled={!caption} onClick={() => void copy()}><Copy aria-hidden />คัดลอกแคปชัน</button>
          {affiliate && link && <button type="button" className={w.secondary} onClick={() => void navigator.clipboard.writeText(link.url).then(() => notify("คัดลอกลิงก์ affiliate แล้ว"), () => notify("คัดลอกไม่สำเร็จ"))}><Copy aria-hidden />คัดลอกลิงก์ affiliate</button>}
          {listing && <a className={w.secondary} href={listing} target="_blank" rel="noopener noreferrer"><ExternalLink aria-hidden />เปิดหน้าสินค้า</a>}
        </div>
        {draft?.hits && draft.hits.length > 0 && (
          <ul className={m.notice} style={{ margin: 0, paddingLeft: 26 }}>
            {draft.hits.map((h, i) => <li key={`${h.ruleId}-${i}`}>“{h.match}” {h.message} · {h.suggestion}</li>)}
          </ul>
        )}
        {platform === "tiktok_shop" && <TikTokSend content={contents.find((c) => c.id === contentId)} caption={caption} affiliate={affiliate} notify={notify} />}
        <div className={m.checklist} aria-label="ก่อนโพสต์">
          <b><ShieldCheck aria-hidden />ก่อนโพสต์บน {PLATFORM_LABEL[platform]}</b>
          <ol className={m.steps}>
            <li>ดูคลิปให้จบ ตรวจว่าสินค้าตรงกับของจริง แล้วดาวน์โหลดจากขั้น “สร้างคลิป”</li>
            {(draft?.checklist ?? [affiliate ? "ใส่ลิงก์หรือผูกสินค้าด้วยบัญชี affiliate ของคุณ ระบบไม่ได้ผูกตะกร้าให้" : "ผูกสินค้าจากร้านของคุณในโพสต์", "เปิดป้ายเนื้อหาที่สร้างด้วย AI ตามที่แพลตฟอร์มมีให้"]).map((c) => <li key={c}>{c}</li>)}
            <li>โพสต์แล้ววางลิงก์โพสต์และวันที่ด้านล่าง แล้วกดบันทึก</li>
          </ol>
        </div>
        <div className={m.formGrid}>
          <label className={w.field}>ลิงก์โพสต์ (ไม่บังคับ)
            <input value={postUrl} maxLength={500} placeholder="https://" onChange={(e) => setPostUrl(e.target.value)} />
          </label>
          <label className={w.field}>วันที่โพสต์
            <input type="date" value={postedOn} max={todayISO()} required onChange={(e) => setPostedOn(e.target.value)} />
          </label>
        </div>
        <button className={`${w.primary} ${w.block}`} disabled={busy || !postedOn}>
          {busy ? <Loader2 className={m.spin} aria-hidden /> : <Send aria-hidden />}บันทึกการโพสต์
        </button>
      </form>

      <Dialog open={historyOpen} onClose={() => setHistoryOpen(false)} title="ประวัติการโพสต์" description={publishes.length ? `${publishes.length} โพสต์ที่บันทึกไว้ ใช้เทียบยอดขายก่อนและหลังโพสต์` : undefined} size="lg">
        {publishes.length === 0 ? (
          <div className={w.empty} style={{ padding: 32 }}><Send aria-hidden /><h3>ยังไม่มีการโพสต์</h3><p>เมื่อบันทึกการโพสต์แล้ว แท็บยอดขายจะเทียบยอดก่อนและหลังโพสต์ให้</p></div>
        ) : (
          <div className={w.list}>
            {publishes.map((p) => {
              const href = safeLink(p.postUrl);
              return (
                <article key={p.id} className={m.item}>
                  <div className={m.itemTop}>
                    <h3>{PLATFORM_LABEL[p.platform]} · {thaiDate(p.postedOn)}{linkName(p.linkId) ? <small style={{ fontWeight: 400, color: "var(--wb-muted)" }}> · ลิงก์ {linkName(p.linkId)}</small> : null}</h3>
                    {titleOf(p.contentId) && <span className={`${w.tag} ${w.tagAccent}`}>{titleOf(p.contentId)}</span>}
                  </div>
                  {p.caption && <p className={w.clamp} style={{ whiteSpace: "pre-line" }}>{p.caption}</p>}
                  <div className={w.cardActions}>
                    {href && <a className={w.secondary} href={href} target="_blank" rel="noopener noreferrer"><ExternalLink aria-hidden />เปิดโพสต์</a>}
                    <button type="button" className={`${w.ghost} ${w.danger}`} onClick={() => void remove(p)}><Trash2 aria-hidden />ลบ</button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </Dialog>
    </>
  );
}
