"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowDown, ArrowUp, Check, Clapperboard, ExternalLink, Eye, EyeOff, Film, ImageIcon, LayoutTemplate, Loader2, Pencil, Plus, Search, ShieldCheck, Trash2, Upload, X } from "lucide-react";
import w from "@/components/workbench/workbench.module.css";
import { WorkbenchHead, useToast } from "@/components/workbench/workbench-ui";
import { refreshLandingShowcase } from "@/app/studio/admin/content/actions";
import {
  SHOWCASE_SLOTS, SLOT_INFO, SOURCE_LABEL, SUBTITLE_MAX, TITLE_MAX, UPLOAD_MAX_BYTES, ShowcaseApiError, nearestRatio, showcaseAdminApi,
  type ShowcaseItem, type ShowcaseSlot, type ShowcaseSource, type ShowcaseSourceKind,
} from "@/lib/showcase-admin-api";
import s from "./home-content.module.css";
import { StyleSamples } from "./style-samples";

type Load = { kind: "loading" } | { kind: "forbidden" } | { kind: "error"; message: string } | { kind: "ready" };

const errorText = (e: unknown) => (e instanceof ShowcaseApiError ? e.message : "ทำรายการไม่สำเร็จ กรุณาลองใหม่");

/** Thumbnail of a clip or a still, sized by its own ratio. */
function Media({ type, url, poster, ratio, label }: { type: "video" | "image"; url: string | null; poster?: string | null; ratio: string; label: string }) {
  const [rw, rh] = ratio.split(":").map(Number);
  const style = rw && rh ? { aspectRatio: `${rw} / ${rh}` } : undefined;
  if (!url) return <div className={`${s.media} ${s.mediaEmpty}`} style={style}><AlertTriangle aria-hidden /></div>;
  return (
    <div className={s.media} style={style}>
      {type === "image"
        // eslint-disable-next-line @next/next/no-img-element -- signed storage URLs, not optimizable
        ? <img src={url} alt={label} loading="lazy" />
        : <video src={url} poster={poster ?? undefined} muted playsInline preload="metadata" aria-label={label}
          onMouseEnter={(e) => void e.currentTarget.play().catch(() => {})} onMouseLeave={(e) => { e.currentTarget.pause(); }} />}
    </div>
  );
}

/**
 * Admin menu for the public landing page: which clips and stills each section shows, in what
 * order, picked from the admin's own work or uploaded. Every change also marks the landing page's
 * cached showcase stale, so it shows on the next visit.
 */
export function HomeContent() {
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [items, setItems] = useState<ShowcaseItem[]>([]);
  const [slot, setSlot] = useState<ShowcaseSlot>("reel");
  // "styles" is the film menu's art-style pictures rather than a landing-page section.
  const [tab, setTab] = useState<ShowcaseSlot | "styles">("reel");
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const toast = useToast();

  const reload = useCallback(async (signal?: AbortSignal) => {
    try {
      const data = await showcaseAdminApi.list(signal);
      setItems(data.items);
      setLoad({ kind: "ready" });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      if (e instanceof ShowcaseApiError && e.status === 403) setLoad({ kind: "forbidden" });
      else setLoad({ kind: "error", message: errorText(e) });
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    // The first load sets state from a network answer; nothing renders from it synchronously.
    void reload(controller.signal);
    return () => controller.abort();
  }, [reload]);

  const changed = (message: string) => {
    toast.show(message);
    void refreshLandingShowcase().catch(() => {});
  };

  const run = async (key: string, action: () => Promise<void>, done: string) => {
    setBusy(key);
    try {
      await action();
      changed(done);
    } catch (e) {
      toast.show(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const inSlot = items.filter((i) => i.slot === slot).sort((a, b) => a.sortOrder - b.sortOrder);
  const replace = (next: ShowcaseItem) => setItems((all) => all.map((i) => (i.id === next.id ? next : i)));

  const move = (index: number, by: -1 | 1) => {
    const ids = inSlot.map((i) => i.id);
    const target = index + by;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    void run(`move:${ids[target]}`, async () => { setItems((await showcaseAdminApi.reorder(slot, ids)).items); }, "เรียงลำดับใหม่แล้ว");
  };

  if (load.kind !== "ready") {
    return (
      <div className={w.page}>
        <WorkbenchHead preview={false} icon={<LayoutTemplate aria-hidden />} title="จัดการเนื้อหา" description="หน้า Home และภาพตัวอย่างสไตล์ในเมนูภาพยนตร์" />
        <div className={w.stage}>
          <div className={w.empty}>
            {load.kind === "loading" && <><Loader2 className={w.spin} aria-hidden /><p>กำลังโหลด…</p></>}
            {load.kind === "forbidden" && <><ShieldCheck aria-hidden /><h3>สำหรับผู้ดูแลระบบเท่านั้น</h3><p>บัญชีนี้ไม่มีสิทธิ์จัดการหน้า Home</p></>}
            {load.kind === "error" && <><AlertTriangle aria-hidden /><h3>โหลดไม่สำเร็จ</h3><p>{load.message}</p>
              <button type="button" className={w.secondary} onClick={() => { setLoad({ kind: "loading" }); void reload(); }}>ลองใหม่</button></>}
          </div>
        </div>
      </div>
    );
  }

  const info = SLOT_INFO[slot];
  return (
    <div className={w.page}>
      <WorkbenchHead preview={false} icon={<LayoutTemplate aria-hidden />} title="จัดการเนื้อหา" description="เลือกคลิปและภาพบนหน้า Home และภาพตัวอย่างสไตล์ในเมนูภาพยนตร์ จากผลงานของคุณ อัปโหลด หรือให้ AI สร้าง"
        actions={<a className={w.secondary} href="/" target="_blank" rel="noreferrer"><ExternalLink aria-hidden />ดูหน้า Home</a>} />

      <div className={w.tabs} role="tablist" aria-label="ส่วนของหน้า Home">
        {SHOWCASE_SLOTS.map((key) => {
          const count = items.filter((i) => i.slot === key && i.isActive && i.servable).length;
          return (
            <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => { setTab(key); setSlot(key); }}>
              {SLOT_INFO[key].media === "video" ? <Film aria-hidden /> : <ImageIcon aria-hidden />}{SLOT_INFO[key].label}<span className={s.count}>{count}</span>
            </button>
          );
        })}
        <button type="button" role="tab" aria-selected={tab === "styles"} onClick={() => setTab("styles")}><Clapperboard aria-hidden />ภาพสไตล์ภาพยนตร์</button>
      </div>

      {tab === "styles" ? (
        <section className={w.panel} aria-label="ภาพสไตล์ภาพยนตร์">
          <div className={s.slotHead}>
            <div>
              <h2>ภาพสไตล์ภาพยนตร์</h2>
              <p className={s.hint}>ภาพที่ผู้ใช้เห็นตอนเลือกสไตล์ภาพในเมนูภาพยนตร์ → สร้างเรื่องใหม่ ให้ AI วาดฉากเดียวกันในแต่ละสไตล์ หรืออัปโหลดภาพเอง</p>
            </div>
          </div>
          <StyleSamples notify={toast.show} />
        </section>
      ) : (

      <section className={w.panel} aria-label={info.label}>
        <div className={s.slotHead}>
          <div>
            <h2>{info.label}</h2>
            <p className={s.hint}>{info.hint}</p>
          </div>
          <button type="button" className={w.primary} onClick={() => setAdding(true)}><Plus aria-hidden />เพิ่ม{info.media === "video" ? "คลิป" : "ภาพ"}</button>
        </div>

        {inSlot.length === 0 ? (
          <div className={w.empty} style={{ padding: "32px 0" }}>
            {info.media === "video" ? <Film aria-hidden /> : <ImageIcon aria-hidden />}
            <h3>ยังไม่มีรายการในส่วนนี้</h3>
            <p>หน้า Home จะแสดงภาพประกอบแทนจนกว่าจะเพิ่มรายการ</p>
          </div>
        ) : (
          <ol className={s.list}>
            {inSlot.map((item, index) => (
              <ItemRow key={item.id} item={item} index={index} last={index === inSlot.length - 1} busy={busy}
                onMove={(by) => move(index, by)}
                onToggle={() => void run(`toggle:${item.id}`, async () => { replace(await showcaseAdminApi.update(item.id, { isActive: !item.isActive })); }, item.isActive ? "ซ่อนจากหน้า Home แล้ว" : "แสดงบนหน้า Home แล้ว")}
                onSave={(title, subtitle) => run(`edit:${item.id}`, async () => { replace(await showcaseAdminApi.update(item.id, { title, subtitle })); }, "บันทึกแล้ว")}
                onRemove={() => void run(`remove:${item.id}`, async () => { await showcaseAdminApi.remove(item.id); setItems((all) => all.filter((i) => i.id !== item.id)); }, "นำออกจากหน้า Home แล้ว")} />
            ))}
          </ol>
        )}
      </section>
      )}

      {adding && (
        <AddDialog slot={slot} onClose={() => setAdding(false)} onAdded={(item) => {
          setItems((all) => [...all, item]);
          setAdding(false);
          changed("เพิ่มลงหน้า Home แล้ว");
        }} />
      )}
      {toast.node}
    </div>
  );
}

function ItemRow({ item, index, last, busy, onMove, onToggle, onSave, onRemove }: {
  item: ShowcaseItem; index: number; last: boolean; busy: string | null;
  onMove: (by: -1 | 1) => void; onToggle: () => void; onSave: (title: string, subtitle: string) => Promise<void>; onRemove: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(item.title);
  const [subtitle, setSubtitle] = useState(item.subtitle ?? "");
  const [confirm, setConfirm] = useState(false);
  const working = busy !== null;
  const status = !item.servable ? { text: "แสดงไม่ได้", cls: s.bad } : item.isActive ? { text: "แสดงอยู่", cls: s.good } : { text: "ซ่อนอยู่", cls: "" };

  return (
    <li className={`${s.row} ${item.isActive && item.servable ? "" : s.rowDim}`}>
      <span className={s.order}>{index + 1}</span>
      <Media type={item.mediaType} url={item.mediaUrl} poster={item.thumbnailUrl} ratio={item.aspectRatio || "16:9"} label={item.title} />
      <div className={s.rowBody}>
        {editing ? (
          <div className={s.editForm}>
            <label className={w.field}><span className={w.fieldRow}>ชื่อ<span className={w.counter}>{title.length}/{TITLE_MAX}</span></span>
              <input value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} /></label>
            <label className={w.field}><span className={w.fieldRow}>คำอธิบายสั้น<span className={w.counter}>{subtitle.length}/{SUBTITLE_MAX}</span></span>
              <input value={subtitle} maxLength={SUBTITLE_MAX} onChange={(e) => setSubtitle(e.target.value)} placeholder="ไม่บังคับ" /></label>
            <div className={w.cardActions}>
              <button type="button" className={w.primary} disabled={working || !title.trim()} onClick={() => void onSave(title, subtitle).then(() => setEditing(false))}><Check aria-hidden />บันทึก</button>
              <button type="button" className={w.secondary} disabled={working} onClick={() => { setEditing(false); setTitle(item.title); setSubtitle(item.subtitle ?? ""); }}>ยกเลิก</button>
            </div>
          </div>
        ) : (
          <>
            <strong className={s.rowTitle}>{item.title}</strong>
            {item.subtitle && <span className={s.rowSub}>{item.subtitle}</span>}
            <div className={w.meta}>
              <span className={`${w.tag} ${status.cls}`}>{status.text}</span>
              <span className={w.tag}>{SOURCE_LABEL[item.source]}</span>
              {item.aspectRatio && <span className={w.tag}>{item.aspectRatio}</span>}
              {item.mediaType === "video" && item.duration > 0 && <span className={w.tag}>{item.duration} วิ</span>}
            </div>
            {!item.servable && <span className={s.warn}>ต้นฉบับถูกลบ ยกเลิกการแชร์ หรือยังสร้างไม่เสร็จ รายการนี้จึงไม่ขึ้นหน้า Home</span>}
          </>
        )}
      </div>
      {!editing && (
        <div className={s.rowActions}>
          <button type="button" className={w.ghost} disabled={working || index === 0} onClick={() => onMove(-1)} aria-label="เลื่อนขึ้น" title="เลื่อนขึ้น"><ArrowUp aria-hidden /></button>
          <button type="button" className={w.ghost} disabled={working || last} onClick={() => onMove(1)} aria-label="เลื่อนลง" title="เลื่อนลง"><ArrowDown aria-hidden /></button>
          <button type="button" className={w.ghost} disabled={working} onClick={onToggle} aria-label={item.isActive ? "ซ่อน" : "แสดง"} title={item.isActive ? "ซ่อนจากหน้า Home" : "แสดงบนหน้า Home"}>
            {busy === `toggle:${item.id}` ? <Loader2 className={w.spin} aria-hidden /> : item.isActive ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
          </button>
          <button type="button" className={w.ghost} disabled={working} onClick={() => setEditing(true)} aria-label="แก้ไขชื่อ" title="แก้ไขชื่อ"><Pencil aria-hidden /></button>
          {confirm ? (
            <>
              <button type="button" className={`${w.ghost} ${w.danger}`} disabled={working} onClick={onRemove}>ยืนยันนำออก</button>
              <button type="button" className={w.ghost} disabled={working} onClick={() => setConfirm(false)} aria-label="ไม่นำออก"><X aria-hidden /></button>
            </>
          ) : (
            <button type="button" className={`${w.ghost} ${w.danger}`} disabled={working} onClick={() => setConfirm(true)} aria-label="นำออกจากหน้า Home" title="นำออกจากหน้า Home"><Trash2 aria-hidden /></button>
          )}
        </div>
      )}
    </li>
  );
}

type Picked = { kind: "source"; source: ShowcaseSource } | { kind: "file"; file: File; url: string; ratio: string; duration: number; media: "video" | "image" };

/** Picks one of the admin's works, or a file to upload, then names it and adds it to the slot. */
function AddDialog({ slot, onClose, onAdded }: { slot: ShowcaseSlot; onClose: () => void; onAdded: (item: ShowcaseItem) => void }) {
  const info = SLOT_INFO[slot];
  const kinds: { key: ShowcaseSourceKind; label: string }[] = info.media === "video"
    ? [{ key: "video", label: "วิดีโอ" }, { key: "film_clip", label: "ช็อตภาพยนตร์" }]
    : [{ key: "image", label: "ภาพ" }];
  const [tab, setTab] = useState<"works" | "upload">("works");
  const [kind, setKind] = useState<ShowcaseSourceKind>(kinds[0].key);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [list, setList] = useState<{ items: ShowcaseSource[]; total: number; loading: boolean; error: string }>({ items: [], total: 0, loading: true, error: "" });
  const [picked, setPicked] = useState<Picked | null>(null);
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const limit = 24;

  useEffect(() => {
    if (tab !== "works") return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setList((l) => ({ ...l, loading: true, error: "" }));
      showcaseAdminApi.sources({ kind, q: query, page, limit }, controller.signal)
        .then((data) => setList({ items: data.items, total: data.total, loading: false, error: "" }))
        .catch((e) => { if (!(e instanceof DOMException && e.name === "AbortError")) setList({ items: [], total: 0, loading: false, error: errorText(e) }); });
    }, query ? 300 : 0);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [tab, kind, query, page]);

  // The object URL of a picked file lives until another file is picked or the dialog closes.
  useEffect(() => () => { if (picked?.kind === "file") URL.revokeObjectURL(picked.url); }, [picked]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !saving) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  const pickSource = (source: ShowcaseSource) => {
    setPicked({ kind: "source", source });
    setTitle((source.title || "").slice(0, TITLE_MAX));
    setSubtitle((source.subtitle || "").slice(0, SUBTITLE_MAX));
    setError("");
  };

  const pickFile = (file: File | undefined) => {
    setError("");
    if (!file) return;
    if (file.size > UPLOAD_MAX_BYTES) { setError("ไฟล์ใหญ่เกิน 50 MB"); return; }
    const media = file.type.startsWith("image/") ? "image" : file.type.startsWith("video/") ? "video" : null;
    if (!media || media !== info.media) { setError(info.media === "video" ? "ส่วนนี้ใช้วิดีโอ MP4 หรือ WebM" : "ส่วนนี้ใช้ภาพ PNG, JPEG หรือ WebP"); return; }
    const url = URL.createObjectURL(file);
    const name = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().slice(0, TITLE_MAX);
    const done = (width: number, height: number, seconds: number) => {
      if (!width || !height) { URL.revokeObjectURL(url); setError("อ่านขนาดของไฟล์ไม่ได้"); return; }
      setPicked({ kind: "file", file, url, media, ratio: nearestRatio(width, height), duration: Math.max(1, Math.round(seconds)) });
      setTitle((t) => t || name);
    };
    const fail = () => { URL.revokeObjectURL(url); setError("เปิดไฟล์นี้ไม่ได้ ลองไฟล์อื่น"); };
    if (media === "image") {
      const img = new Image();
      img.onload = () => done(img.naturalWidth, img.naturalHeight, 0);
      img.onerror = fail;
      img.src = url;
    } else {
      const video = document.createElement("video");
      video.preload = "metadata";
      video.onloadedmetadata = () => {
        if (!Number.isFinite(video.duration) || video.duration > 120) { URL.revokeObjectURL(url); setError("วิดีโอต้องยาวไม่เกิน 120 วินาที"); return; }
        done(video.videoWidth, video.videoHeight, video.duration);
      };
      video.onerror = fail;
      video.src = url;
    }
  };

  const submit = async () => {
    if (!picked || !title.trim()) return;
    setSaving(true);
    setError("");
    try {
      const item = picked.kind === "source"
        ? await showcaseAdminApi.add({ slot, title, subtitle: subtitle.trim() || null, sourceKind: picked.source.kind, sourceId: picked.source.id })
        : await showcaseAdminApi.upload({ slot, title, subtitle, aspectRatio: picked.ratio, duration: picked.media === "image" ? 0 : picked.duration, file: picked.file });
      onAdded(item);
    } catch (e) {
      setError(errorText(e));
      setSaving(false);
    }
  };

  const pages = Math.max(1, Math.ceil(list.total / limit));
  return (
    <div className={s.scrim} onClick={() => { if (!saving) onClose(); }}>
      <div className={s.dialog} role="dialog" aria-modal="true" aria-labelledby="home-add-title" onClick={(e) => e.stopPropagation()}>
        <header className={s.dialogHead}>
          <div>
            <h2 id="home-add-title">เพิ่ม{info.media === "video" ? "คลิป" : "ภาพ"} · {info.label}</h2>
            <p className={s.hint}>{info.media === "video" ? "เลือกวิดีโอหรือช็อตภาพยนตร์ที่สร้างเสร็จแล้ว หรืออัปโหลดไฟล์ใหม่" : "เลือกภาพที่สร้างเสร็จแล้ว หรืออัปโหลดไฟล์ใหม่"}</p>
          </div>
          <button type="button" className={w.ghost} onClick={onClose} disabled={saving} aria-label="ปิด"><X aria-hidden /></button>
        </header>

        <div className={w.tabs} role="tablist">
          <button type="button" role="tab" aria-selected={tab === "works"} onClick={() => { setTab("works"); setPicked(null); setError(""); }}>ผลงานของฉัน</button>
          <button type="button" role="tab" aria-selected={tab === "upload"} onClick={() => { setTab("upload"); setPicked(null); setError(""); }}><Upload aria-hidden />อัปโหลดไฟล์</button>
        </div>

        <div className={s.dialogBody}>
          {tab === "works" ? (
            <>
              <div className={w.toolbar}>
                {kinds.length > 1 && (
                  <div className={w.chips}>
                    {kinds.map((k) => <button key={k.key} type="button" aria-pressed={kind === k.key} onClick={() => { setKind(k.key); setPage(1); setPicked(null); }}>{k.label}</button>)}
                  </div>
                )}
                <label className={w.search}><Search aria-hidden /><input value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} placeholder={kind === "film_clip" ? "ค้นหาชื่อเรื่อง" : "ค้นหาจาก prompt"} aria-label="ค้นหาผลงาน" /></label>
              </div>
              {list.loading ? (
                <div className={w.empty} style={{ padding: "40px 0" }}><Loader2 className={w.spin} aria-hidden /></div>
              ) : list.error ? (
                <div className={w.empty} style={{ padding: "40px 0" }}><AlertTriangle aria-hidden /><p>{list.error}</p></div>
              ) : list.items.length === 0 ? (
                <div className={w.empty} style={{ padding: "40px 0" }}><p>{query ? "ไม่พบผลงานที่ตรงกับคำค้น" : "ยังไม่มีผลงานที่สร้างเสร็จในหมวดนี้"}</p></div>
              ) : (
                <div className={s.pickGrid}>
                  {list.items.map((src) => {
                    const on = picked?.kind === "source" && picked.source.id === src.id;
                    return (
                      <button key={src.id} type="button" className={`${s.pick} ${on ? s.pickOn : ""}`} disabled={src.showcased} onClick={() => pickSource(src)} aria-pressed={on}>
                        <Media type={src.mediaType} url={src.mediaUrl} poster={src.thumbnailUrl} ratio={src.aspectRatio || "16:9"} label={src.title} />
                        <span className={s.pickTitle}>{src.title || "ไม่มีชื่อ"}</span>
                        <span className={s.pickMeta}>{src.showcased ? "อยู่บนหน้า Home แล้ว" : [src.subtitle, src.aspectRatio, src.mediaType === "video" && src.duration ? `${src.duration} วิ` : ""].filter(Boolean).join(" · ")}</span>
                      </button>
                    );
                  })}
                </div>
              )}
              {pages > 1 && (
                <div className={s.pager}>
                  <button type="button" className={w.secondary} disabled={page <= 1 || list.loading} onClick={() => setPage((p) => p - 1)}>ก่อนหน้า</button>
                  <span>{page} / {pages}</span>
                  <button type="button" className={w.secondary} disabled={page >= pages || list.loading} onClick={() => setPage((p) => p + 1)}>ถัดไป</button>
                </div>
              )}
            </>
          ) : (
            <div className={s.upload}>
              <input ref={fileRef} type="file" hidden accept={info.media === "video" ? "video/mp4,video/webm" : "image/png,image/jpeg,image/webp"}
                onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = ""; }} />
              {picked?.kind === "file" ? (
                <div className={s.uploadPreview}>
                  <Media type={picked.media} url={picked.url} ratio={picked.ratio} label={picked.file.name} />
                  <div className={w.meta}>
                    <span className={w.tag}>{picked.file.name}</span>
                    <span className={w.tag}>{picked.ratio}</span>
                    {picked.media === "video" && <span className={w.tag}>{picked.duration} วิ</span>}
                    <span className={w.tag}>{(picked.file.size / 1024 / 1024).toFixed(1)} MB</span>
                  </div>
                  <button type="button" className={w.secondary} onClick={() => fileRef.current?.click()}>เปลี่ยนไฟล์</button>
                </div>
              ) : (
                <button type="button" className={s.drop} onClick={() => fileRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pickFile(e.dataTransfer.files?.[0]); }}>
                  <Upload aria-hidden />
                  <strong>เลือกหรือลากไฟล์มาวาง</strong>
                  <span>{info.media === "video" ? "MP4 หรือ WebM ยาวไม่เกิน 120 วินาที" : "PNG, JPEG หรือ WebP"} · ไม่เกิน 50 MB</span>
                </button>
              )}
            </div>
          )}
        </div>

        <footer className={s.dialogFoot}>
          {picked ? (
            <div className={s.nameRow}>
              <label className={w.field}><span className={w.fieldRow}>ชื่อที่แสดง<span className={w.counter}>{title.length}/{TITLE_MAX}</span></span>
                <input value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} /></label>
              <label className={w.field}><span className={w.fieldRow}>คำอธิบายสั้น<span className={w.counter}>{subtitle.length}/{SUBTITLE_MAX}</span></span>
                <input value={subtitle} maxLength={SUBTITLE_MAX} onChange={(e) => setSubtitle(e.target.value)} placeholder="ไม่บังคับ" /></label>
            </div>
          ) : <p className={s.hint}>เลือกผลงานหรือไฟล์ก่อน แล้วตั้งชื่อที่จะแสดงบนหน้า Home</p>}
          {error && <p className={s.error} role="alert">{error}</p>}
          <div className={s.footActions}>
            <button type="button" className={w.secondary} onClick={onClose} disabled={saving}>ยกเลิก</button>
            <button type="button" className={w.primary} onClick={() => void submit()} disabled={!picked || !title.trim() || saving}>
              {saving ? <Loader2 className={w.spin} aria-hidden /> : <Plus aria-hidden />}{picked?.kind === "file" ? "อัปโหลดและเพิ่ม" : "เพิ่มลงหน้า Home"}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
