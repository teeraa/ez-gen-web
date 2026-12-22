"use client";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ImageIcon, Loader2, RotateCcw, Sparkles, Upload } from "lucide-react";
import w from "@/components/workbench/workbench.module.css";
import { styleSampleUrl } from "@/lib/director-api";
import { STYLE_SCENE_MAX, STYLE_UPLOAD_MAX_BYTES, ShowcaseApiError, styleSampleApi, type StyleSample, type StyleSampleList } from "@/lib/showcase-admin-api";
import s from "./home-content.module.css";

const errorText = (e: unknown) => (e instanceof ShowcaseApiError ? e.message : "ทำรายการไม่สำเร็จ กรุณาลองใหม่");

/**
 * The pictures of the art styles shown when a film series is created (ภาพยนตร์ → สร้างเรื่องใหม่).
 * Each style can be drawn by the image model from one shared scene, so the styles compare like
 * for like, or replaced with an uploaded picture.
 */
export function StyleSamples({ notify }: { notify: (text: string) => void }) {
  const [data, setData] = useState<StyleSampleList | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    styleSampleApi.list(controller.signal).then(setData).catch((e) => {
      if (!(e instanceof DOMException && e.name === "AbortError")) setError(errorText(e));
    });
    return () => controller.abort();
  }, []);

  if (error) return <div className={w.empty} style={{ padding: "32px 0" }}><AlertTriangle aria-hidden /><p>{error}</p></div>;
  if (!data) return <div className={w.empty} style={{ padding: "32px 0" }}><Loader2 className={w.spin} aria-hidden /></div>;

  const replace = (next: StyleSample) => setData((d) => d && { ...d, items: d.items.map((i) => (i.style === next.style ? next : i)) });
  return (
    <div className={s.styleGrid}>
      {data.items.map((item) => (
        <StyleCard key={item.style} item={item} defaultScene={data.defaultScene} canGenerate={data.canGenerate} onChange={replace} notify={notify} />
      ))}
    </div>
  );
}

function StyleCard({ item, defaultScene, canGenerate, onChange, notify }: {
  item: StyleSample; defaultScene: string; canGenerate: boolean; onChange: (next: StyleSample) => void; notify: (text: string) => void;
}) {
  const [busy, setBusy] = useState<"" | "generate" | "upload" | "reset">("");
  const [editing, setEditing] = useState(false);
  const [scene, setScene] = useState(item.prompt || defaultScene);
  const [failed, setFailed] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const url = item.imageUrl ?? styleSampleUrl({ value: item.style }) ?? null;

  const act = async (kind: "generate" | "upload" | "reset", action: () => Promise<void>, done: string) => {
    setBusy(kind);
    try {
      await action();
      notify(done);
    } catch (e) {
      notify(errorText(e));
    } finally {
      setBusy("");
    }
  };

  const generate = () => act("generate", async () => {
    const next = await styleSampleApi.generate(item.style, scene.trim() === defaultScene ? "" : scene);
    onChange(next);
    setEditing(false);
  }, `สร้างภาพสไตล์${item.label}แล้ว`);

  const upload = (file: File | undefined) => {
    if (!file) return;
    if (file.size > STYLE_UPLOAD_MAX_BYTES) { notify("ไฟล์ใหญ่เกิน 15 MB"); return; }
    void act("upload", async () => { onChange(await styleSampleApi.upload(item.style, file)); }, `เปลี่ยนภาพสไตล์${item.label}แล้ว`);
  };

  const reset = () => act("reset", async () => {
    await styleSampleApi.reset(item.style);
    onChange({ ...item, custom: false, imageUrl: null, prompt: "", updatedAt: null });
  }, `ใช้ภาพเริ่มต้นของสไตล์${item.label}แล้ว`);

  return (
    <article className={s.styleCard}>
      <div className={s.styleArt}>
        {url && failed !== url
          // eslint-disable-next-line @next/next/no-img-element -- signed storage URLs, not optimizable
          ? <img src={url} alt={`ตัวอย่างสไตล์ ${item.label}`} onError={() => setFailed(url)} />
          : <span className={s.styleEmpty}><ImageIcon aria-hidden />ยังไม่มีภาพ</span>}
        {busy === "generate" && <span className={s.styleBusy}><Loader2 className={w.spin} aria-hidden />AI กำลังวาด… อาจใช้เวลาราว 1 นาที</span>}
      </div>
      <div className={s.styleInfo}>
        <strong>{item.label}</strong>
        <span className={`${w.tag} ${item.custom ? s.good : ""}`}>{item.custom ? "ตั้งค่าแล้ว" : "ภาพเริ่มต้น"}</span>
      </div>

      {editing && (
        <label className={w.field}>
          <span className={w.fieldRow}>ฉากที่ให้ AI วาด<span className={w.counter}>{scene.length}/{STYLE_SCENE_MAX}</span></span>
          <textarea value={scene} maxLength={STYLE_SCENE_MAX} style={{ minHeight: 110 }} onChange={(e) => setScene(e.target.value)} disabled={busy !== ""} />
          <small>ทุกสไตล์ควรใช้ฉากเดียวกันเพื่อให้เทียบกันได้ ระบบใส่คำอธิบายสไตล์ให้เอง</small>
        </label>
      )}

      <input ref={fileRef} type="file" hidden accept="image/png,image/jpeg" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
      <div className={w.cardActions}>
        {editing ? (
          <>
            <button type="button" className={w.primary} disabled={busy !== "" || !scene.trim()} onClick={() => void generate()}>
              {busy === "generate" ? <Loader2 className={w.spin} aria-hidden /> : <Sparkles aria-hidden />}สร้างภาพ
            </button>
            <button type="button" className={w.secondary} disabled={busy !== ""} onClick={() => setScene(defaultScene)}>ใช้ฉากเริ่มต้น</button>
            <button type="button" className={w.ghost} disabled={busy !== ""} onClick={() => { setEditing(false); setScene(item.prompt || defaultScene); }}>ยกเลิก</button>
          </>
        ) : (
          <>
            <button type="button" className={w.primary} disabled={busy !== "" || !canGenerate} title={canGenerate ? undefined : "ยังไม่ได้ตั้งค่าโมเดลสร้างภาพ"} onClick={() => setEditing(true)}>
              <Sparkles aria-hidden />AI สร้างภาพ
            </button>
            <button type="button" className={w.secondary} disabled={busy !== ""} onClick={() => fileRef.current?.click()}>
              {busy === "upload" ? <Loader2 className={w.spin} aria-hidden /> : <Upload aria-hidden />}อัปโหลด
            </button>
            {item.custom && (
              <button type="button" className={w.ghost} disabled={busy !== ""} onClick={() => void reset()} title="กลับไปใช้ภาพเริ่มต้น">
                {busy === "reset" ? <Loader2 className={w.spin} aria-hidden /> : <RotateCcw aria-hidden />}คืนค่า
              </button>
            )}
          </>
        )}
      </div>
    </article>
  );
}
