"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Clapperboard, Flame, Link2, Loader2, Package, Pencil, Plus, RotateCw, Search, Sparkles, Trash2 } from "lucide-react";
import w from "@/components/workbench/workbench.module.css";
import s from "./mp.module.css";
import { useToast } from "@/components/workbench/workbench-ui";
import { useLibraryList } from "@/components/workbench/use-library-list";
import { PLATFORM_LABEL, PRODUCT_STATUS_LABEL, baht, commission, failText, marketplaceApi, thaiDate, type Product, type ProductStatus, type Shop, type Trends } from "@/lib/marketplace-api";
import { AffiliateSources, KIND_TEXT, ProductForm, ShopForm } from "./marketplace-ui";
import { PageCrumbs } from "@/components/shell/page-crumbs";
import { ChannelPills, ShopLogo } from "./shop-list";

const STATUS_TABS: { id: ProductStatus | ""; label: string }[] = [
  { id: "", label: "ทั้งหมด" },
  { id: "active", label: PRODUCT_STATUS_LABEL.active },
  { id: "draft", label: PRODUCT_STATUS_LABEL.draft },
  { id: "archived", label: PRODUCT_STATUS_LABEL.archived },
];

export const TRENDS_NOTICE = "AI ประเมินจากฤดูกาลและพฤติกรรมผู้ซื้อทั่วไป ไม่ใช่ยอดขายสดจากแพลตฟอร์ม ควรเทียบกับหน้าเทรนด์ของแต่ละแพลตฟอร์มก่อนตัดสินใจ";

function TrendsAside({ shopId, initial, notify }: { shopId: string; initial: Trends | null; notify: (text: string) => void }) {
  const [trends, setTrends] = useState(initial);
  const [busy, setBusy] = useState(false);
  const load = async () => {
    setBusy(true);
    try { setTrends(await marketplaceApi.suggestTrends(shopId)); }
    catch (e) { notify(failText(e)); }
    finally { setBusy(false); }
  };
  return (
    <aside className={s.aside} aria-label="สินค้าที่น่าจะมาแรง">
      <div>
        <h2 className={s.h2}><Flame aria-hidden style={{ width: 16, height: 16, verticalAlign: -2, marginRight: 6, color: "var(--wb-primary)" }} />น่าจะมาแรงช่วงนี้</h2>
        <p className={s.note} style={{ marginTop: 6 }}>ไอเดียสินค้าที่เข้ากับร้านและช่วงเวลานี้ ใช้เลือกสินค้ามาทำคลิปต่อ</p>
      </div>
      {trends?.items.map((item, i) => (
        <div key={`${item.name}-${i}`} className={s.trend}>
          <b>{item.name}</b>
          <p>{item.why}</p>
          {item.contentIdea && <p>ไอเดียคลิป: {item.contentIdea}</p>}
        </div>
      ))}
      <button type="button" className={`${s.btn} ${s.block}`} disabled={busy} onClick={() => void load()}>
        {busy ? <Loader2 className={s.spin} aria-hidden /> : <Sparkles aria-hidden />}{busy ? "กำลังวิเคราะห์…" : trends ? "วิเคราะห์ใหม่" : "ให้ AI วิเคราะห์เทรนด์"}
      </button>
      <p className={s.note}>{trends ? `วิเคราะห์เมื่อ ${thaiDate(trends.generatedAt)} · ` : ""}{TRENDS_NOTICE}</p>
    </aside>
  );
}

/** One shop: its header, the product grid, and trend ideas on the side. */
export function ShopProducts({ id }: { id: string }) {
  const router = useRouter();
  const toast = useToast();
  const [shop, setShop] = useState<Shop | null>(null);
  const [shopError, setShopError] = useState("");
  const [panel, setPanel] = useState<"shop" | "product" | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<ProductStatus | "">("");
  const list = useLibraryList<Product>(`${id}|${status}|${query.trim()}`, (page, signal) => marketplaceApi.products(id, { q: query, status, page }, signal));

  useEffect(() => {
    const ctl = new AbortController();
    marketplaceApi.shop(id, ctl.signal).then(setShop).catch((e: unknown) => { if (!ctl.signal.aborted) setShopError(failText(e)); });
    return () => ctl.abort();
  }, [id]);

  const removeProduct = async (p: Product) => {
    if (!window.confirm(`ลบสินค้า “${p.name}” ออกจากร้าน?`)) return;
    try {
      await marketplaceApi.removeProduct(p.id);
      list.setItems((items) => items.filter((x) => x.id !== p.id));
      list.setTotal((n) => Math.max(0, n - 1));
      toast.show("ลบสินค้าแล้ว");
    } catch (e) {
      toast.show(failText(e));
    }
  };

  if (shopError) {
    return (
      <div className={w.page}><div className={s.shell}>
        <PageCrumbs trail={[{ label: "Marketplace", href: "/studio/marketplace" }, { label: "ไม่พบร้านค้า" }]} />
        <div className={s.empty}><Package aria-hidden /><h3>เปิดร้านค้านี้ไม่ได้</h3><p>{shopError}</p>
          <Link href="/studio/marketplace" className={s.btn}>กลับไปหน้ารวมร้านค้า</Link></div>
      </div></div>
    );
  }
  if (!shop) return <div className={w.page}><div className={s.shell}><div className={s.empty}><Loader2 className={s.spin} aria-hidden /><p role="status">กำลังเปิดร้านค้า…</p></div></div></div>;

  const filtering = !!query.trim() || !!status;
  const affiliate = shop.kind === "affiliate";
  const place = KIND_TEXT[shop.kind ?? "seller"].place;

  return (
    <div className={w.page}>
      <div className={s.shell}>
        <PageCrumbs trail={[{ label: "Marketplace", href: "/studio/marketplace" }, { label: shop.name }]} />
        <header className={s.shopHero}>
          <ShopLogo shop={shop} large />
          <div className={s.heroText}>
            <h1 className={s.title}>{shop.name}</h1>
            <p className={s.lede}>{shop.description || [shop.category, shop.status === "inactive" ? (affiliate ? "พักไว้" : "ปิดชั่วคราว") : ""].filter(Boolean).join(" · ") || `ยังไม่มีคำอธิบาย${place}`}</p>
            {affiliate && <span className={`${s.chip} ${s.chipOn}`} style={{ alignSelf: "flex-start" }}><Link2 aria-hidden />{KIND_TEXT.affiliate.label} · โปรโมทสินค้าร้านอื่น</span>}
            <ChannelPills source={shop} showMissing />
          </div>
          <div className={s.actions}>
            <button type="button" className={s.btn} onClick={() => setPanel("shop")}><Pencil aria-hidden />แก้ไข{place}</button>
            <button type="button" className={s.btnPrimary} onClick={() => setPanel("product")}><Plus aria-hidden />เพิ่มสินค้า</button>
          </div>
        </header>

        <div className={s.withAside}>
          <section className={s.main} aria-label={`สินค้าใน${place}`}>
            <div className={s.bar}>
              <div className={s.segment} role="tablist" aria-label="สถานะสินค้า">
                {STATUS_TABS.map((t) => <button key={t.id || "all"} type="button" role="tab" aria-selected={status === t.id} onClick={() => setStatus(t.id)}>{t.label}</button>)}
              </div>
              <label className={s.search}><Search aria-hidden /><input value={query} maxLength={100} onChange={(e) => setQuery(e.target.value)} placeholder={affiliate ? "ค้นหาชื่อสินค้า" : "ค้นหาชื่อสินค้าหรือ SKU"} aria-label="ค้นหาสินค้า" /></label>
            </div>

            {list.loading ? (
              <div className={s.empty}><Loader2 className={s.spin} aria-hidden /><p>กำลังโหลดสินค้า…</p></div>
            ) : list.error ? (
              <div className={s.empty}><Package aria-hidden /><h3>โหลดสินค้าไม่สำเร็จ</h3><p>{list.error}</p>
                <button type="button" className={s.btn} onClick={list.reload}><RotateCw aria-hidden />ลองใหม่</button></div>
            ) : list.items.length === 0 ? (
              <div className={s.empty}><Package aria-hidden />
                <h3>{filtering ? "ไม่พบสินค้าที่ตรงกับตัวกรอง" : affiliate ? "เพิ่มสินค้าที่คุณรับโปรโมท" : "เพิ่มสินค้าชิ้นแรกของร้าน"}</h3>
                <p>{filtering ? "ลองเปลี่ยนคำค้นหรือสถานะ" : affiliate ? "วางลิงก์ affiliate ใส่รายละเอียดจากหน้าสินค้า แนบรูป 1-6 รูป แล้วสร้างคลิปโปรโมทได้ทันที" : "ใส่รูปสินค้าจริง 1-6 รูปและจุดขาย แล้วสร้างคลิปโปรโมทได้ทันที"}</p>
                {!filtering && <button type="button" className={s.btnPrimary} onClick={() => setPanel("product")}><Plus aria-hidden />เพิ่มสินค้า</button>}
                {!filtering && affiliate && <div style={{ width: "min(560px, 100%)", textAlign: "left", marginTop: 8 }}><AffiliateSources /></div>}
              </div>
            ) : (
              <div className={s.productGrid}>
                {list.items.map((p) => (
                  <article key={p.id} className={s.productTile}>
                    <Link href={`/studio/marketplace/${id}/products/${p.id}`} className={s.cardLink} aria-label={`เปิดสินค้า ${p.name}`} />
                    <span className={s.productImg}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL; next/image would cache it past expiry */}
                      {p.images[0] ? <img src={p.images[0].url} alt="" loading="lazy" /> : <Package aria-hidden />}
                      <span className={`${s.chip} ${s.overChip}`}>{PRODUCT_STATUS_LABEL[p.status]}</span>
                    </span>
                    <button type="button" className={`${s.iconBtn} ${s.tileDelete}`} aria-label={`ลบสินค้า ${p.name}`} title="ลบสินค้า" onClick={() => void removeProduct(p)}><Trash2 aria-hidden /></button>
                    <div className={s.priceRow}>
                      {p.price > 0 ? <span className={s.price}>{baht(p.price)}</span> : <span className={s.priceMuted}>ยังไม่ใส่ราคา</span>}
                      <span className={`${s.chip} ${p.contentCount ? s.chipOn : ""}`}><Clapperboard aria-hidden />{p.contentCount} คอนเทนต์</span>
                    </div>
                    <h3>{p.name}</h3>
                    {affiliate ? (
                      <span className={`${s.muted} ${s.small}`}>
                        {[p.affiliatePlatform && PLATFORM_LABEL[p.affiliatePlatform], p.commissionRate != null ? `ค่าคอม ${p.commissionRate}%${p.price > 0 ? ` ≈ ${baht(commission(p.price, p.commissionRate))}/ชิ้น` : ""}` : "ยังไม่ใส่ค่าคอม"].filter(Boolean).join(" · ")}
                      </span>
                    ) : (
                      <span className={`${s.muted} ${s.small}`}>ขาย 30 วัน {p.recentUnits.toLocaleString("th-TH")} ชิ้น · {baht(p.recentRevenue)}</span>
                    )}
                  </article>
                ))}
              </div>
            )}
            {!list.loading && list.hasMore && (
              <button type="button" className={s.btn} style={{ alignSelf: "center" }} disabled={list.loadingMore} onClick={() => void list.loadMore()}>
                {list.loadingMore ? "กำลังโหลด…" : `แสดงเพิ่ม (${list.items.length}/${list.total})`}
              </button>
            )}
          </section>
          <TrendsAside shopId={id} initial={shop.trends} notify={toast.show} />
        </div>
      </div>

      {panel === "shop" && (
        <ShopForm key={shop.updatedAt} initial={shop} notify={toast.show} onClose={() => setPanel(null)}
          onSaved={(next) => { setShop({ ...next, trends: next.trends ?? shop.trends }); setPanel(null); }}
          onDeleted={() => router.push("/studio/marketplace")} />
      )}
      {panel === "product" && (
        <ProductForm shopId={id} kind={shop.kind} notify={toast.show} onClose={() => setPanel(null)}
          onSaved={(product) => router.push(`/studio/marketplace/${id}/products/${product.id}`)} />
      )}
      {toast.node}
    </div>
  );
}
