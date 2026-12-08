"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ChevronRight, ExternalLink, ImagePlus, Link2, Loader2, Save, Store, Trash2, X } from "lucide-react";
import { Dialog } from "@/components/ui";
import w from "@/components/workbench/workbench.module.css";
import m from "./marketplace.module.css";
import s from "./mp.module.css";
import {
  AFFILIATE_SOURCES, PLATFORMS, PLATFORM_LABEL, PRODUCT_STATUS_LABEL, baht, commission, failText, marketplaceApi, safeLink,
  type Platform, type Product, type ProductBody, type ProductImage, type ProductStatus, type Shop, type ShopBody, type ShopKind,
} from "@/lib/marketplace-api";

/** Words that change with the shop kind: a seller has a store, an affiliate has a channel. */
export const KIND_TEXT: Record<ShopKind, { label: string; place: string; hint: string }> = {
  seller: { label: "ร้านของฉัน", place: "ร้าน", hint: "ขายสินค้าของตัวเอง มีสต็อกและ SKU" },
  affiliate: { label: "ช่อง affiliate", place: "ช่อง", hint: "โปรโมทสินค้าร้านอื่นด้วยลิงก์ affiliate รับค่าคอมมิชชั่น" },
};

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const IMAGE_TYPES = "image/jpeg,image/png,image/webp";

export function Crumbs({ trail }: { trail: { label: string; href?: string }[] }) {
  return (
    <nav className={s.crumbs} aria-label="เส้นทาง">
      {trail.map((step, i) => (
        <span key={`${step.label}-${i}`} className={s.crumbs}>
          {i > 0 && <ChevronRight aria-hidden />}
          {step.href ? <Link href={step.href}>{step.label}</Link> : <span aria-current="page">{step.label}</span>}
        </span>
      ))}
    </nav>
  );
}

const CHANNEL_KEY: Record<Platform, "tiktokShopUrl" | "shopeeUrl" | "lazadaUrl"> = { tiktok_shop: "tiktokShopUrl", shopee: "shopeeUrl", lazada: "lazadaUrl" };
export const channelUrl = (source: Pick<Shop, "tiktokShopUrl" | "shopeeUrl" | "lazadaUrl">, platform: Platform) => safeLink(source[CHANNEL_KEY[platform]]);

/** Storefront/listing links the user typed in. A dashed chip means no link was given. */
export function Channels({ source, showMissing = false }: { source: Pick<Shop, "tiktokShopUrl" | "shopeeUrl" | "lazadaUrl">; showMissing?: boolean }) {
  const chips = PLATFORMS.map((platform) => ({ platform, href: channelUrl(source, platform) })).filter((c) => c.href || showMissing);
  if (chips.length === 0) return null;
  return (
    <div className={m.channels}>
      {chips.map(({ platform, href }) => href
        ? <a key={platform} className={m.channel} href={href} target="_blank" rel="noopener noreferrer">{PLATFORM_LABEL[platform]}<ExternalLink aria-hidden /></a>
        : <span key={platform} className={`${m.channel} ${m.channelOff}`}>{PLATFORM_LABEL[platform]} · ยังไม่ใส่ลิงก์</span>)}
    </div>
  );
}

/** Uploads pictures and reports the ordered list of upload ids; previews use the server URL or a local object URL. */
export function ImagePicker({ images, max, onChange, onError, label }: { images: ProductImage[]; max: number; onChange: (next: ProductImage[]) => void; onError: (text: string) => void; label: string }) {
  const [uploading, setUploading] = useState(false);
  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    let next = images;
    try {
      for (const file of Array.from(files).slice(0, max - images.length)) {
        if (!IMAGE_TYPES.split(",").includes(file.type)) { onError("รองรับเฉพาะไฟล์ JPG, PNG หรือ WebP"); continue; }
        if (file.size > MAX_IMAGE_BYTES) { onError("ไฟล์รูปต้องไม่เกิน 10 MB"); continue; }
        const uploadId = await marketplaceApi.uploadImage(file);
        next = [...next, { id: uploadId, url: URL.createObjectURL(file) }];
        onChange(next);
      }
    } catch (e) {
      onError(failText(e));
    } finally {
      setUploading(false);
    }
  };
  return (
    <div className={m.shots}>
      {images.map((img) => (
        <div key={img.id} className={m.shot}>
          {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL or local preview; next/image would cache it past expiry */}
          <img src={img.url} alt="" />
          <button type="button" aria-label="ลบรูปนี้" onClick={() => onChange(images.filter((x) => x.id !== img.id))}><X aria-hidden /></button>
        </div>
      ))}
      {images.length < max && (
        <label className={m.shotAdd} aria-busy={uploading}>
          {uploading ? <Loader2 className={m.spin} aria-hidden /> : <ImagePlus aria-hidden />}
          <input type="file" accept={IMAGE_TYPES} multiple={max > 1} disabled={uploading} aria-label={label}
            onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
        </label>
      )}
    </div>
  );
}

/** Add/edit form: a modal when `onClose` is given, otherwise a bare inline form (product page step). */
function FormFrame({ title, onClose, onSubmit, children }: { title: string; onClose?: () => void; onSubmit: () => void; children: ReactNode }) {
  const submit = (e: React.FormEvent) => { e.preventDefault(); onSubmit(); };
  // Inline (product page): the surrounding section already carries the title and the card.
  if (!onClose) return <form className={m.modalForm} aria-label={title} onSubmit={submit}>{children}</form>;
  return (
    <Dialog open onClose={onClose} title={title} size="lg">
      <form className={m.modalForm} onSubmit={submit}>{children}</form>
    </Dialog>
  );
}

function Text({ label, value, onChange, max, placeholder, type = "text", wide, hint }: { label: string; value: string; onChange: (v: string) => void; max: number; placeholder?: string; type?: string; wide?: boolean; hint?: ReactNode }) {
  return (
    <label className={`${w.field} ${wide ? m.wide : ""}`}>{label}
      <input type={type} value={value} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      {hint && <small>{hint}</small>}
    </label>
  );
}

function Area({ label, value, onChange, max, placeholder, hint }: { label: string; value: string; onChange: (v: string) => void; max: number; placeholder?: string; hint?: ReactNode }) {
  return (
    <label className={`${w.field} ${m.wide} ${m.short}`}><span className={w.fieldRow}>{label}<span className={w.counter}>{value.length}/{max}</span></span>
      <textarea value={value} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      {hint && <small>{hint}</small>}
    </label>
  );
}

function DeleteButton({ busy, label, onConfirm }: { busy: boolean; label: string; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false);
  return (
    <button type="button" className={`${w.ghost} ${w.danger}`} disabled={busy} onBlur={() => setArmed(false)}
      onClick={() => { if (armed) onConfirm(); else setArmed(true); }}>
      <Trash2 aria-hidden />{armed ? "กดอีกครั้งเพื่อยืนยันการลบ" : label}
    </button>
  );
}

/**
 * Where to find products to promote: opens each platform's own affiliate center in a new tab.
 * Products and links are copied back by hand; this app does not read those sites.
 */
export function AffiliateSources({ platform, compact }: { platform?: Platform | ""; compact?: boolean }) {
  const list = platform ? [platform] : PLATFORMS;
  return (
    <section className={m.sources} aria-label="หาสินค้าและลิงก์ affiliate">
      {!compact && (
        <header>
          <b>หาสินค้าและลิงก์ affiliate</b>
          <span>เลือกสินค้าและสร้างลิงก์ที่ศูนย์ affiliate ของแพลตฟอร์ม แล้วคัดลอกกลับมาวางที่นี่</span>
        </header>
      )}
      <ul className={m.sourceGrid} data-count={list.length}>
        {list.map((p) => {
          const src = AFFILIATE_SOURCES[p];
          return (
            <li key={p} className={m.sourceCard}>
              <b>{PLATFORM_LABEL[p]}</b>
              <span>{src.how}</span>
              {src.url
                ? <a className={m.sourceAction} href={src.url} target="_blank" rel="noopener noreferrer">เปิดศูนย์ affiliate<ExternalLink aria-hidden /></a>
                : <span className={`${m.sourceAction} ${m.sourceApp}`}>ทำในแอป TikTok</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ── Shop form ─────────────────────────────────────────────────────────────────

const emptyShop: ShopBody = {
  name: "", description: "", category: "", logoUploadId: null, phone: "", email: "", lineId: "", website: "", address: "",
  brandTone: "", targetAudience: "", tiktokShopUrl: "", shopeeUrl: "", lazadaUrl: "", status: "active",
};

export function ShopForm({ initial, onSaved, onDeleted, onClose, notify }: { initial?: Shop; onSaved: (shop: Shop) => void; onDeleted?: () => void; onClose: () => void; notify: (text: string) => void }) {
  const [form, setForm] = useState<ShopBody>(() => initial ? {
    name: initial.name, description: initial.description, category: initial.category, logoUploadId: initial.logoUploadId,
    phone: initial.phone, email: initial.email, lineId: initial.lineId, website: initial.website, address: initial.address,
    brandTone: initial.brandTone, targetAudience: initial.targetAudience,
    tiktokShopUrl: initial.tiktokShopUrl, shopeeUrl: initial.shopeeUrl, lazadaUrl: initial.lazadaUrl, status: initial.status,
  } : emptyShop);
  const [kind, setKind] = useState<ShopKind>(initial?.kind ?? "seller");
  const affiliate = kind === "affiliate";
  const [logo, setLogo] = useState<ProductImage[]>(() => initial?.logoUploadId && initial.logoUrl ? [{ id: initial.logoUploadId, url: initial.logoUrl }] : []);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof ShopBody>(key: K) => (value: ShopBody[K]) => setForm((f) => ({ ...f, [key]: value }));
  const valid = form.name.trim().length > 0;

  const submit = async () => {
    setBusy(true);
    try {
      const body = { ...form, kind, logoUploadId: logo[0]?.id ?? null };
      const saved = initial ? await marketplaceApi.updateShop(initial.id, body) : await marketplaceApi.createShop(body);
      notify(initial ? `บันทึกข้อมูล${KIND_TEXT[kind].place}แล้ว` : `เพิ่ม${KIND_TEXT[kind].label}แล้ว`);
      onSaved(saved);
    } catch (e) {
      notify(failText(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!initial) return;
    setBusy(true);
    try {
      await marketplaceApi.removeShop(initial.id);
      notify("ลบร้านค้าแล้ว");
      onDeleted?.();
    } catch (e) {
      notify(failText(e));
      setBusy(false);
    }
  };

  return (
    <FormFrame title={initial ? `แก้ไข${KIND_TEXT[kind].label}` : "เพิ่มร้านหรือช่อง affiliate"} onClose={onClose} onSubmit={() => { if (valid && !busy) void submit(); }}>
      {initial ? (
        <p className={m.kindFixed}>{affiliate ? <Link2 aria-hidden /> : <Store aria-hidden />}<span><b>{KIND_TEXT[kind].label}</b> · {KIND_TEXT[kind].hint}</span></p>
      ) : (
        <div className={m.kindPick} role="radiogroup" aria-label="ประเภท">
          {(["seller", "affiliate"] as ShopKind[]).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} className={m.kindOption} onClick={() => setKind(k)}>
              {k === "affiliate" ? <Link2 aria-hidden /> : <Store aria-hidden />}
              <b>{KIND_TEXT[k].label}</b>
              <span>{KIND_TEXT[k].hint}</span>
            </button>
          ))}
          <small className={m.kindNote}>เลือกแล้วเปลี่ยนภายหลังไม่ได้</small>
        </div>
      )}
      <div className={m.formGrid}>
        <div className={`${w.field} ${m.wide}`}>{affiliate ? "รูปโปรไฟล์ช่อง" : "โลโก้ร้าน"}
          <ImagePicker images={logo} max={1} onChange={setLogo} onError={notify} label={affiliate ? "อัปโหลดรูปโปรไฟล์ช่อง" : "อัปโหลดโลโก้ร้าน"} />
        </div>
        <Text label={affiliate ? "ชื่อช่อง *" : "ชื่อร้าน *"} value={form.name} onChange={set("name")} max={80} placeholder={affiliate ? "เช่น ป้ายยาของดีกับมิ้นท์" : "เช่น Violet Beauty"} wide />
        <Text label={affiliate ? "หมวดที่รีวิว" : "หมวดหมู่ธุรกิจ"} value={form.category} onChange={set("category")} max={60} placeholder="เช่น ความงาม, แฟชั่น, อาหาร" />
        <label className={w.field}>สถานะ
          <select value={form.status} onChange={(e) => set("status")(e.target.value === "inactive" ? "inactive" : "active")}>
            <option value="active">{affiliate ? "ใช้งาน" : "เปิดร้าน"}</option>
            <option value="inactive">{affiliate ? "พักไว้" : "ปิดชั่วคราว"}</option>
          </select>
        </label>
        <Area label={affiliate ? "คำอธิบายช่อง" : "คำอธิบายร้าน"} value={form.description} onChange={set("description")} max={1000}
          placeholder={affiliate ? "ช่องรีวิวอะไร คนดูชอบคอนเทนต์แบบไหน" : "ร้านขายอะไร จุดเด่นของร้านคืออะไร"} />

        {!affiliate && (
          <>
            <p className={`${m.legend} ${m.wide}`}>ข้อมูลติดต่อ</p>
            <Text label="เบอร์โทร" value={form.phone} onChange={set("phone")} max={30} type="tel" />
            <Text label="อีเมล" value={form.email} onChange={set("email")} max={120} type="email" />
            <Text label="LINE ID" value={form.lineId} onChange={set("lineId")} max={60} />
            <Text label="เว็บไซต์" value={form.website} onChange={set("website")} max={500} placeholder="https://" />
            <Text label="ที่อยู่" value={form.address} onChange={set("address")} max={500} wide />
          </>
        )}

        <p className={`${m.legend} ${m.wide}`}>{affiliate ? "สไตล์ช่อง (AI ใช้เขียนบทและแคปชัน)" : "แบรนด์ (AI ใช้ประกอบคำแนะนำ)"}</p>
        <Area label={affiliate ? "โทนการพูด" : "โทนแบรนด์"} value={form.brandTone} onChange={set("brandTone")} max={300} placeholder="เช่น เป็นกันเอง สนุก พูดตรง" />
        <Area label={affiliate ? "คนดูของช่อง" : "กลุ่มเป้าหมาย"} value={form.targetAudience} onChange={set("targetAudience")} max={300} placeholder="เช่น ผู้หญิงวัยทำงาน 25-35 ปี ผิวแพ้ง่าย" />

        <p className={`${m.legend} ${m.wide}`}>{affiliate ? "ลิงก์ช่องหรือโชว์เคสของคุณ" : "ช่องทางขาย (ใส่ลิงก์หน้าร้าน ยังไม่เชื่อมบัญชี)"}</p>
        <Text label="TikTok Shop" value={form.tiktokShopUrl} onChange={set("tiktokShopUrl")} max={500} placeholder="https://" wide />
        <Text label="Shopee" value={form.shopeeUrl} onChange={set("shopeeUrl")} max={500} placeholder="https://" wide />
        <Text label="Lazada" value={form.lazadaUrl} onChange={set("lazadaUrl")} max={500} placeholder="https://" wide />
      </div>
      <button className={`${w.primary} ${w.block}`} disabled={!valid || busy}>
        {busy ? <Loader2 className={m.spin} aria-hidden /> : <Save aria-hidden />}{initial ? "บันทึกการแก้ไข" : `เพิ่ม${KIND_TEXT[kind].label}`}
      </button>
      {initial && onDeleted && <DeleteButton busy={busy} label={`ลบ${KIND_TEXT[kind].place}นี้ (สินค้าข้างในจะถูกลบด้วย)`} onConfirm={() => void remove()} />}
    </FormFrame>
  );
}

// ── Product form ──────────────────────────────────────────────────────────────

type ProductDraft = Omit<ProductBody, "price" | "stock" | "imageUploadIds" | "commissionRate"> & { price: string; stock: string; commissionRate: string };

const emptyProduct: ProductDraft = {
  name: "", description: "", sellingPoints: "", category: "", sku: "", price: "", stock: "", status: "active",
  tiktokShopUrl: "", shopeeUrl: "", lazadaUrl: "",
  affiliatePlatform: "", productUrl: "", affiliateUrl: "", commissionRate: "", sourceShop: "", termsNote: "", affiliateLinkLabel: "",
};

const isLink = (v: string) => /^(https?:\/\/)?[^\s/]+\.[^\s]+$/i.test(v.trim());

export function ProductForm({ shopId, kind = "seller", initial, onSaved, onDeleted, onClose, notify }: { shopId: string; kind?: ShopKind; initial?: Product; onSaved: (product: Product) => void; onDeleted?: () => void; onClose?: () => void; notify: (text: string) => void }) {
  const affiliate = kind === "affiliate";
  const [form, setForm] = useState<ProductDraft>(() => initial ? {
    name: initial.name, description: initial.description, sellingPoints: initial.sellingPoints, category: initial.category, sku: initial.sku,
    price: String(initial.price), stock: String(initial.stock), status: initial.status,
    tiktokShopUrl: initial.tiktokShopUrl, shopeeUrl: initial.shopeeUrl, lazadaUrl: initial.lazadaUrl,
    affiliatePlatform: initial.affiliatePlatform, productUrl: initial.productUrl, sourceShop: initial.sourceShop, termsNote: initial.termsNote,
    commissionRate: initial.commissionRate == null ? "" : String(initial.commissionRate),
  } : emptyProduct);
  const [images, setImages] = useState<ProductImage[]>(initial?.images ?? []);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof ProductDraft>(key: K) => (value: ProductDraft[K]) => setForm((f) => ({ ...f, [key]: value }));
  const price = form.price.trim() === "" ? 0 : Number(form.price);
  const stock = form.stock.trim() === "" ? 0 : Number(form.stock);
  const rate = form.commissionRate.trim() === "" ? null : Number(form.commissionRate);
  const affiliateValid = !affiliate || (!!form.affiliatePlatform && (!!initial || isLink(form.affiliateUrl ?? "")) && (!form.productUrl.trim() || isLink(form.productUrl))
    && (rate === null || (Number.isFinite(rate) && rate >= 0 && rate <= 100)));
  const valid = form.name.trim().length > 0 && Number.isFinite(price) && price >= 0 && Number.isInteger(stock) && stock >= 0 && affiliateValid;

  const submit = async () => {
    setBusy(true);
    try {
      const { affiliateUrl, affiliateLinkLabel, ...rest } = form;
      const body: ProductBody = affiliate
        ? { ...rest, price, stock: 0, sku: "", commissionRate: rate, imageUploadIds: images.map((img) => img.id), ...(initial ? {} : { affiliateUrl, affiliateLinkLabel }) }
        : { ...rest, price, stock, commissionRate: null, affiliatePlatform: "", productUrl: "", sourceShop: "", termsNote: "", imageUploadIds: images.map((img) => img.id) };
      const saved = initial ? await marketplaceApi.updateProduct(initial.id, body) : await marketplaceApi.createProduct(shopId, body);
      notify(initial ? "บันทึกข้อมูลสินค้าแล้ว" : "เพิ่มสินค้าแล้ว");
      setImages(saved.images);
      onSaved(saved);
    } catch (e) {
      notify(failText(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!initial) return;
    setBusy(true);
    try {
      await marketplaceApi.removeProduct(initial.id);
      notify("ลบสินค้าแล้ว");
      onDeleted?.();
    } catch (e) {
      notify(failText(e));
      setBusy(false);
    }
  };

  const title = initial ? "ข้อมูลสินค้า" : "เพิ่มสินค้า";
  return (
    <FormFrame title={title} onClose={onClose} onSubmit={() => { if (valid && !busy) void submit(); }}>
      <div className={m.formGrid}>
        {affiliate && (
          <>
            {!initial && <div className={m.wide}><AffiliateSources /></div>}
            <p className={`${m.notice} ${m.wide}`}>ข้อมูลสินค้า affiliate คุณกรอกเองจากหน้าสินค้าและโปรแกรม affiliate ระบบยังไม่ได้ยืนยันกับแพลตฟอร์ม ตรวจราคาและค่าคอมก่อนโพสต์ทุกครั้ง</p>
            <fieldset className={`${w.field} ${m.wide}`} style={{ border: 0, padding: 0, margin: 0 }}>
              <legend style={{ marginBottom: 6 }}>ร้านขายบนแพลตฟอร์ม *</legend>
              <div className={w.chips}>
                {PLATFORMS.map((p) => <button key={p} type="button" aria-pressed={form.affiliatePlatform === p} onClick={() => set("affiliatePlatform")(p)}>{PLATFORM_LABEL[p]}</button>)}
              </div>
            </fieldset>
            {!initial && (
              <Text label="ลิงก์ affiliate ของคุณ *" value={form.affiliateUrl ?? ""} onChange={set("affiliateUrl")} max={500} placeholder="ลิงก์ที่ได้จากโปรแกรม affiliate ของแพลตฟอร์ม" wide
                hint="ลิงก์นี้นับค่าคอมเข้าบัญชีคุณ ระบบเก็บตามที่วางไว้ ไม่แก้ไขลิงก์ เพิ่มลิงก์อื่นได้ภายหลัง" />
            )}
            <Text label="ลิงก์หน้าสินค้า" value={form.productUrl} onChange={set("productUrl")} max={500} placeholder="https://" wide />
            <Text label="ร้านเจ้าของสินค้า" value={form.sourceShop} onChange={set("sourceShop")} max={120} placeholder="ชื่อร้านที่ขายสินค้านี้" />
            <label className={w.field}>ค่าคอมมิชชั่น (%)
              <input inputMode="decimal" value={form.commissionRate} placeholder="ไม่ทราบ เว้นว่างได้" onChange={(e) => set("commissionRate")(e.target.value.replace(/[^\d.]/g, ""))} />
              <small>{price > 0 && rate ? `ประมาณ ${baht(commission(price, rate))} ต่อชิ้น (ค่าคอมจริงตามรายงานของแพลตฟอร์ม)` : "ใส่ตามที่โปรแกรม affiliate แจ้ง"}</small>
            </label>
            <Area label="เงื่อนไขการโปรโมท" value={form.termsNote} onChange={set("termsNote")} max={1000}
              placeholder="ข้อห้ามจากร้านหรือโปรแกรม affiliate เช่น ห้ามพูดว่ากันน้ำ ห้ามเทียบแบรนด์อื่น" hint="AI ทำตามเงื่อนไขนี้ตอนเขียนบทและแคปชัน" />
          </>
        )}
        <div className={`${w.field} ${m.wide}`}>{affiliate ? "รูปสินค้า (บันทึกรูปจากหน้าสินค้ามาแนบ สูงสุด 6 รูป)" : "รูปสินค้า (สูงสุด 6 รูป รูปแรกเป็นรูปปก)"}
          <ImagePicker images={images} max={6} onChange={setImages} onError={notify} label="อัปโหลดรูปสินค้า" />
        </div>
        <Text label="ชื่อสินค้า *" value={form.name} onChange={set("name")} max={120} wide />
        <Text label="หมวดหมู่" value={form.category} onChange={set("category")} max={60} placeholder="เช่น สกินแคร์" />
        {!affiliate && <Text label="รหัสสินค้า (SKU)" value={form.sku} onChange={set("sku")} max={60} />}
        <label className={w.field}>{affiliate ? "ราคาขาย (บาท)" : "ราคา (บาท)"}
          <input inputMode="decimal" value={form.price} placeholder="0" onChange={(e) => set("price")(e.target.value.replace(/[^\d.]/g, ""))} />
          {affiliate && <small>ใช้คำนวณค่าคอมโดยประมาณ</small>}
        </label>
        {!affiliate && (
          <label className={w.field}>สต็อก (ชิ้น)
            <input inputMode="numeric" value={form.stock} placeholder="0" onChange={(e) => set("stock")(e.target.value.replace(/\D/g, ""))} />
          </label>
        )}
        <label className={`${w.field} ${m.wide}`}>สถานะ
          <select value={form.status} onChange={(e) => set("status")(e.target.value as ProductStatus)}>
            {(Object.keys(PRODUCT_STATUS_LABEL) as ProductStatus[]).map((s) => <option key={s} value={s}>{PRODUCT_STATUS_LABEL[s]}</option>)}
          </select>
        </label>
        <Area label="รายละเอียดสินค้า" value={form.description} onChange={set("description")} max={2000} />
        <Area label="จุดขาย" value={form.sellingPoints} onChange={set("sellingPoints")} max={1000} placeholder="สิ่งที่ทำให้สินค้านี้ต่างจากเจ้าอื่น คั่นแต่ละข้อด้วยการขึ้นบรรทัดใหม่" hint="AI ใช้ข้อมูลนี้เขียนบรีฟ แคปชัน และแนะนำแนวโฆษณา" />

        {!affiliate && (
          <>
            <p className={`${m.legend} ${m.wide}`}>ลิงก์สินค้าบนแพลตฟอร์ม</p>
            <Text label="TikTok Shop" value={form.tiktokShopUrl} onChange={set("tiktokShopUrl")} max={500} placeholder="https://" wide />
            <Text label="Shopee" value={form.shopeeUrl} onChange={set("shopeeUrl")} max={500} placeholder="https://" wide />
            <Text label="Lazada" value={form.lazadaUrl} onChange={set("lazadaUrl")} max={500} placeholder="https://" wide />
          </>
        )}
      </div>
      <button className={`${w.primary} ${w.block}`} disabled={!valid || busy}>
        {busy ? <Loader2 className={m.spin} aria-hidden /> : <Save aria-hidden />}{initial ? "บันทึกการแก้ไข" : "เพิ่มสินค้า"}
      </button>
      {initial && onDeleted && <DeleteButton busy={busy} label="ลบสินค้านี้" onConfirm={() => void remove()} />}
    </FormFrame>
  );
}
