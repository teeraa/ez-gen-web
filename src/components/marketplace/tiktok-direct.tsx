"use client";
import { useEffect, useState } from "react";
import { Loader2, Send } from "lucide-react";
import w from "@/components/workbench/workbench.module.css";
import m from "./marketplace.module.css";
import { TIKTOK_PRIVACY_LABEL, failText, marketplaceApi, type Content, type TikTokCreator, type TikTokPost, type TikTokPrivacy } from "@/lib/marketplace-api";

const TITLE_MAX = 2200;
const utf16 = (s: string) => s.length; // JS strings are UTF-16 already

/**
 * Post to TikTok screen for Direct Post, built to TikTok's Content Sharing Guidelines: fresh
 * creator_info, the account's nickname, a privacy choice with no default, interactions off until
 * the user turns them on, commercial-content disclosure off by default, a preview and the consent line.
 */
export function TikTokDirect({ content, defaultTitle, affiliate, busy, onPost, notify }: {
  content: Content; defaultTitle: string; affiliate: boolean; busy: boolean;
  onPost: (post: TikTokPost) => void; notify: (text: string) => void;
}) {
  const [creator, setCreator] = useState<TikTokCreator | null>(null);
  const [creatorError, setCreatorError] = useState("");
  const [title, setTitle] = useState(defaultTitle.slice(0, TITLE_MAX));
  const [privacy, setPrivacy] = useState<TikTokPrivacy | "">("");
  const [allow, setAllow] = useState({ comment: false, duet: false, stitch: false });
  const [disclose, setDisclose] = useState(false);
  const [brandOrganic, setBrandOrganic] = useState(false);
  const [brandContent, setBrandContent] = useState(false);
  const [posting, setPosting] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    marketplaceApi.tiktokCreator(ctrl.signal).then(setCreator, (e) => { if (!ctrl.signal.aborted) setCreatorError(failText(e)); });
    return () => ctrl.abort();
  }, []);

  if (creatorError) return <p className={m.tiktokLine} role="alert">{creatorError}</p>;
  if (!creator) return <p className={m.tiktokLine}><Loader2 className={m.spin} aria-hidden />กำลังโหลดข้อมูลบัญชี TikTok…</p>;

  const seconds = content.clip?.durationSeconds ?? 0;
  const tooLong = creator.maxVideoSeconds > 0 && seconds > creator.maxVideoSeconds;
  const disclosureIncomplete = disclose && !brandOrganic && !brandContent;
  const brandedPrivate = disclose && brandContent && privacy === "SELF_ONLY";
  const canPost = !busy && !posting && privacy !== "" && !tooLong && !disclosureIncomplete && !brandedPrivate && utf16(title) <= TITLE_MAX;
  const label = disclose && brandContent ? "Paid partnership (ร่วมโปรโมทแบบมีค่าตอบแทน)" : disclose && brandOrganic ? "Promotional content (เนื้อหาโปรโมท)" : "";
  const consent = disclose && brandContent
    ? "เมื่อโพสต์ ถือว่าคุณยอมรับนโยบายเนื้อหาแบรนด์ (Branded Content Policy) และการยืนยันการใช้เพลง (Music Usage Confirmation) ของ TikTok"
    : "เมื่อโพสต์ ถือว่าคุณยอมรับการยืนยันการใช้เพลง (Music Usage Confirmation) ของ TikTok";

  const post = async () => {
    if (!canPost) return;
    setPosting(true);
    try {
      onPost(await marketplaceApi.tiktokPostDirect(content.id, {
        mode: "direct", title: title.trim(), privacyLevel: privacy,
        allowComment: allow.comment && !creator.commentDisabled, allowDuet: allow.duet && !creator.duetDisabled, allowStitch: allow.stitch && !creator.stitchDisabled,
        brandOrganic: disclose && brandOrganic, brandContent: disclose && brandContent,
      }));
    } catch (e) {
      notify(failText(e));
    } finally {
      setPosting(false);
    }
  };

  const interaction = (key: keyof typeof allow, text: string, disabled: boolean) => (
    <label className={m.tiktokCheck} aria-disabled={disabled}>
      <input type="checkbox" checked={allow[key] && !disabled} disabled={disabled} onChange={(e) => setAllow((a) => ({ ...a, [key]: e.target.checked }))} />
      {text}{disabled && <small>ปิดไว้ในการตั้งค่า TikTok</small>}
    </label>
  );

  return (
    <div className={m.tiktokForm}>
      <div className={m.tiktokPreview}>
        {content.clip?.videoUrl && <video src={content.clip.videoUrl} poster={content.clip.thumbnailUrl} controls muted playsInline preload="metadata" aria-label="ตัวอย่างคลิปที่จะโพสต์" />}
        <div>
          <p className={m.tiktokHint}>โพสต์ไปที่บัญชี</p>
          <b>{creator.nickname}</b>{creator.username && <small> @{creator.username}</small>}
          {tooLong && <p className={m.down} style={{ margin: "6px 0 0", fontSize: 12 }}>คลิปยาว {seconds} วินาที บัญชีนี้โพสต์ได้ไม่เกิน {creator.maxVideoSeconds} วินาที</p>}
        </div>
      </div>

      <label className={w.field}><span className={w.fieldRow}>แคปชันบน TikTok<span className={w.counter}>{utf16(title)}/{TITLE_MAX}</span></span>
        <textarea value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} placeholder="แคปชันและแฮชแท็ก แก้ได้ก่อนโพสต์" />
      </label>

      <label className={w.field}>ใครดูโพสต์นี้ได้
        <select value={privacy} required onChange={(e) => setPrivacy(e.target.value as TikTokPrivacy)}>
          <option value="" disabled>เลือกผู้ที่ดูได้</option>
          {creator.privacyLevelOptions.map((o) => (
            <option key={o} value={o} disabled={o === "SELF_ONLY" && disclose && brandContent} title={o === "SELF_ONLY" && disclose && brandContent ? "เนื้อหาแบรนด์ตั้งเป็นเฉพาะฉันไม่ได้" : undefined}>
              {TIKTOK_PRIVACY_LABEL[o] ?? o}
            </option>
          ))}
        </select>
        {creator.privacyLevelOptions.length === 1 && creator.privacyLevelOptions[0] === "SELF_ONLY" && <small>ระหว่างที่แอปยังไม่ผ่านการตรวจของ TikTok โพสต์ได้เฉพาะแบบ “เฉพาะฉัน”</small>}
      </label>

      <fieldset className={m.tiktokGroup}>
        <legend>อนุญาตให้ผู้ชม</legend>
        {interaction("comment", "แสดงความคิดเห็น", creator.commentDisabled)}
        {interaction("duet", "Duet", creator.duetDisabled)}
        {interaction("stitch", "Stitch", creator.stitchDisabled)}
      </fieldset>

      <fieldset className={m.tiktokGroup}>
        <legend>เปิดเผยเนื้อหาเชิงพาณิชย์</legend>
        <label className={m.tiktokCheck}>
          <input type="checkbox" role="switch" checked={disclose} onChange={(e) => setDisclose(e.target.checked)} />
          โพสต์นี้โปรโมทตัวเอง แบรนด์ สินค้า หรือบริการ
        </label>
        {!disclose && affiliate && <small className={m.tiktokHint}>คลิปนี้มีลิงก์ affiliate ควรเปิดและเลือก “เนื้อหาแบรนด์”</small>}
        {disclose && (
          <>
            <label className={m.tiktokCheck}>
              <input type="checkbox" checked={brandOrganic} onChange={(e) => setBrandOrganic(e.target.checked)} />
              แบรนด์ของคุณ<small>โปรโมทตัวเองหรือธุรกิจของคุณ</small>
            </label>
            <label className={m.tiktokCheck} aria-disabled={privacy === "SELF_ONLY"}>
              <input type="checkbox" checked={brandContent} disabled={privacy === "SELF_ONLY"} onChange={(e) => setBrandContent(e.target.checked)} />
              เนื้อหาแบรนด์<small>{privacy === "SELF_ONLY" ? "ตั้งเป็นเฉพาะฉันไม่ได้ เปลี่ยนผู้ที่ดูได้ก่อน" : "โปรโมทแบรนด์หรือสินค้าของคนอื่น"}</small>
            </label>
            {disclosureIncomplete && <small className={m.down}>เลือกว่าโพสต์นี้โปรโมทตัวเอง แบรนด์อื่น หรือทั้งสองอย่าง</small>}
            {label && <small className={m.tiktokHint}>วิดีโอจะติดป้าย “{label}”</small>}
          </>
        )}
      </fieldset>

      <p className={m.tiktokHint}>ระบบติดป้าย “สร้างด้วย AI” ให้ทุกโพสต์ หลังโพสต์อาจใช้เวลาสักครู่กว่าวิดีโอจะขึ้นในโปรไฟล์</p>
      <p className={m.tiktokHint}>{consent}</p>
      <button type="button" className={w.primary} disabled={!canPost} title={disclosureIncomplete ? "เลือกว่าโพสต์นี้โปรโมทตัวเอง แบรนด์อื่น หรือทั้งสองอย่าง" : undefined} onClick={() => void post()}>
        {posting ? <Loader2 className={m.spin} aria-hidden /> : <Send aria-hidden />}โพสต์ลง TikTok
      </button>
    </div>
  );
}
