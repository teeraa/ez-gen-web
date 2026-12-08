"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ExternalLink, Link2, Loader2, Pencil, Plus, RotateCw, Search, Store } from "lucide-react";
import w from "@/components/workbench/workbench.module.css";
import s from "./mp.module.css";
import { useToast } from "@/components/workbench/workbench-ui";
import { useLibraryList } from "@/components/workbench/use-library-list";
import { PLATFORMS, PLATFORM_LABEL, marketplaceApi, type Shop } from "@/lib/marketplace-api";
import { KIND_TEXT, ShopForm, channelUrl } from "./marketplace-ui";

export function ShopLogo({ shop, large }: { shop: Pick<Shop, "name" | "logoUrl">; large?: boolean }) {
  return (
    <span className={`${s.logo} ${large ? s.logoLg : ""}`} aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL; next/image would cache it past expiry */}
      {shop.logoUrl ? <img src={shop.logoUrl} alt="" /> : shop.name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

/** Storefront links the seller entered; with `showMissing`, a dashed pill marks a platform without one. */
export function ChannelPills({ source, showMissing = false }: { source: Pick<Shop, "tiktokShopUrl" | "shopeeUrl" | "lazadaUrl">; showMissing?: boolean }) {
  const pills = PLATFORMS.map((platform) => ({ platform, href: channelUrl(source, platform) })).filter((c) => c.href || showMissing);
  if (pills.length === 0) return null;
  return (
    <div className={s.channels}>
      {pills.map(({ platform, href }) => href
        ? <a key={platform} className={s.channel} href={href} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>{PLATFORM_LABEL[platform]}<ExternalLink aria-hidden /></a>
        : <span key={platform} className={`${s.channel} ${s.channelOff}`}>{PLATFORM_LABEL[platform]}</span>)}
    </div>
  );
}

const JOURNEY = [
  { title: "เพิ่มร้านหรือช่อง affiliate", text: "ขายของตัวเอง หรือโปรโมทสินค้าร้านอื่นด้วยลิงก์ affiliate" },
  { title: "สร้างคลิปโปรโมท", text: "AI ทำคลิปจากรูปสินค้า พร้อมเสียงพากย์ไทย" },
  { title: "โพสต์และดูยอดขาย", text: "โพสต์บน TikTok Shop, Shopee, Lazada แล้วบันทึกผล" },
];

/** Marketplace landing page: the user's shops as tiles, with the three stages of the menu. */
export function ShopList() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<{ shop?: Shop } | null>(null);
  const toast = useToast();
  const list = useLibraryList<Shop>(query.trim(), (page, signal) => marketplaceApi.shops({ q: query, page }, signal));

  const saved = (shop: Shop, created: boolean) => {
    if (created) { router.push(`/studio/marketplace/${shop.id}`); return; }
    list.setItems((items) => items.map((x) => (x.id === shop.id ? { ...shop, productCount: x.productCount } : x)));
    setForm(null);
  };
  const searching = !!query.trim();

  return (
    <div className={w.page}>
      <div className={s.shell}>
        <header className={s.hero}>
          <span className={s.heroIcon}><Store aria-hidden /></span>
          <div className={s.heroText}>
            <h1 className={s.title}>Marketplace</h1>
            <p className={s.lede}>เปลี่ยนรูปสินค้าให้เป็นคลิปโปรโมทพร้อมโพสต์ ทั้งสินค้าในร้านของคุณและสินค้าที่คุณรับโปรโมทแบบ affiliate แล้วติดตามว่าคลิปไหนขายได้</p>
          </div>
          <button type="button" className={s.btnPrimary} onClick={() => setForm({})}><Plus aria-hidden />เพิ่มร้านหรือช่อง</button>
        </header>

        <ol className={`${s.list} ${s.journey}`} aria-label="ขั้นตอนการใช้งาน">
          {JOURNEY.map((j, i) => (
            <li key={j.title}><span className={s.journeyNum}>{i + 1}</span><div><b>{j.title}</b><span>{j.text}</span></div></li>
          ))}
        </ol>

        <div className={s.bar}>
          <h2 className={s.h2}>ร้านและช่องของคุณ{!list.loading && list.total > 0 ? <span className={s.muted}> ({list.total})</span> : null}</h2>
          <label className={s.search}><Search aria-hidden /><input value={query} maxLength={100} onChange={(e) => setQuery(e.target.value)} placeholder="ค้นหาร้านค้า" aria-label="ค้นหาร้านค้า" /></label>
        </div>

        {list.loading ? (
          <div className={s.empty}><Loader2 className={s.spin} aria-hidden /><p>กำลังโหลดร้านค้า…</p></div>
        ) : list.error ? (
          <div className={s.empty}><Store aria-hidden /><h3>โหลดร้านค้าไม่สำเร็จ</h3><p>{list.error}</p>
            <button type="button" className={s.btn} onClick={list.reload}><RotateCw aria-hidden />ลองใหม่</button></div>
        ) : list.items.length === 0 ? (
          <div className={s.empty}><Store aria-hidden />
            <h3>{searching ? "ไม่พบร้านหรือช่องที่ค้นหา" : "เริ่มจากเพิ่มร้านหรือช่อง affiliate"}</h3>
            <p>{searching ? "ลองค้นหาด้วยชื่ออื่น" : "เก็บโทนการพูดและกลุ่มเป้าหมาย ที่ AI ใช้เขียนบทคลิปให้ตรงกับคุณ"}</p>
            {!searching && <button type="button" className={s.btnPrimary} onClick={() => setForm({})}><Plus aria-hidden />เพิ่มร้านหรือช่อง</button>}
          </div>
        ) : (
          <div className={s.shopGrid}>
            {list.items.map((shop) => (
              <article key={shop.id} className={s.shopTile}>
                <Link href={`/studio/marketplace/${shop.id}`} className={s.cardLink} aria-label={`เปิด${KIND_TEXT[shop.kind ?? "seller"].place} ${shop.name}`} />
                <div className={s.shopTileTop}>
                  <ShopLogo shop={shop} />
                  <div>
                    <h3>{shop.name}</h3>
                    <p>{shop.status === "inactive" ? (shop.kind === "affiliate" ? "พักไว้" : "ปิดชั่วคราว") : shop.category || "ยังไม่ระบุหมวดหมู่"}</p>
                  </div>
                </div>
                <button type="button" className={`${s.iconBtn} ${s.tileEdit}`} aria-label={`แก้ไข ${shop.name}`} onClick={() => setForm({ shop })}><Pencil aria-hidden /></button>
                <div className={s.shopTileFoot}>
                  <span className={s.count}><b>{shop.productCount.toLocaleString("th-TH")}</b><span>สินค้า</span></span>
                  <span className={`${s.chip} ${shop.kind === "affiliate" ? s.chipOn : ""}`}>{shop.kind === "affiliate" ? <Link2 aria-hidden /> : <Store aria-hidden />}{KIND_TEXT[shop.kind ?? "seller"].label}</span>
                  <ChannelPills source={shop} />
                </div>
              </article>
            ))}
            {!searching && <button type="button" className={`${s.shopTile} ${s.newTile}`} onClick={() => setForm({})}><Plus aria-hidden />เพิ่มร้านหรือช่อง</button>}
          </div>
        )}
        {!list.loading && list.hasMore && (
          <button type="button" className={s.btn} style={{ alignSelf: "center" }} disabled={list.loadingMore} onClick={() => void list.loadMore()}>
            {list.loadingMore ? "กำลังโหลด…" : `แสดงเพิ่ม (${list.items.length}/${list.total})`}
          </button>
        )}
      </div>

      {form && (
        <ShopForm key={form.shop?.id ?? "new"} initial={form.shop} notify={toast.show} onClose={() => setForm(null)}
          onSaved={(shop) => saved(shop, !form.shop)}
          onDeleted={() => { const gone = form.shop?.id; list.setItems((items) => items.filter((x) => x.id !== gone)); list.setTotal((n) => Math.max(0, n - 1)); setForm(null); }} />
      )}
      {toast.node}
    </div>
  );
}
