"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ExternalLink, Loader2, Package, Pencil, Sparkles } from "lucide-react";
import w from "@/components/workbench/workbench.module.css";
import s from "./mp.module.css";
import { useToast } from "@/components/workbench/workbench-ui";
import { PLATFORM_LABEL, PRODUCT_STATUS_LABEL, baht, commission, failText, marketplaceApi, safeLink, thaiDate, type Content, type Product, type Publish } from "@/lib/marketplace-api";
import { KIND_TEXT, ProductForm } from "./marketplace-ui";
import { PageCrumbs } from "@/components/shell/page-crumbs";
import { AffiliateLinks, CopyButton } from "./affiliate-links";
import { ChannelPills } from "./shop-list";
import { ProductContents, type ContentDraft } from "./product-contents";
import { ProductShare } from "./product-share";
import { ProductSales } from "./product-sales";
import { ProductAdvice } from "./product-advice";

type Step = "info" | "clips" | "post" | "sales";

/**
 * One product as a studio: the product on the left, and on the right the four stages of selling it
 * (details → clips → posts → sales), each showing where it stands.
 */
export function ProductManage({ shopId, productId }: { shopId: string; productId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [product, setProduct] = useState<Product | null>(null);
  const [contents, setContents] = useState<Content[]>([]);
  const [publishes, setPublishes] = useState<Publish[]>([]);
  const [error, setError] = useState("");
  const [step, setStep] = useState<Step | null>(null);
  const [ideas, setIdeas] = useState(false);
  const [draft, setDraft] = useState<ContentDraft | null>(null);
  const [shareContentId, setShareContentId] = useState("");
  const [cover, setCover] = useState(0);
  // The studio fills the rest of the window: the product stays put and only the work pane scrolls.
  const studioRef = useRef<HTMLDivElement>(null);
  const paneRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  const ready = !!product && !!step;
  useLayoutEffect(() => {
    if (!ready) return;
    const fit = () => {
      const el = studioRef.current;
      if (!el) return;
      const wide = window.matchMedia("(min-width: 1081px)").matches;
      setHeight(wide ? Math.max(520, Math.floor(window.innerHeight - el.getBoundingClientRect().top - window.scrollY - 20)) : null);
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [ready]);
  useEffect(() => { paneRef.current?.scrollTo({ top: 0 }); }, [step]);

  useEffect(() => {
    const ctl = new AbortController();
    Promise.all([marketplaceApi.product(productId, ctl.signal), marketplaceApi.contents(productId, ctl.signal), marketplaceApi.publishes(productId, ctl.signal)])
      .then(([p, c, pub]) => { setProduct(p); setContents(c); setPublishes(pub); setStep((now) => now ?? (p.images.length ? "clips" : "info")); })
      .catch((e: unknown) => { if (!ctl.signal.aborted) setError(failText(e)); });
    return () => ctl.abort();
  }, [productId]);

  const shopHref = `/studio/marketplace/${shopId}`;
  if (error) {
    return (
      <div className={w.page}><div className={s.shell}>
        <PageCrumbs trail={[{ label: "Marketplace", href: "/studio/marketplace" }, { label: "ร้านค้า", href: shopHref }, { label: "ไม่พบสินค้า" }]} />
        <div className={s.empty}><Package aria-hidden /><h3>เปิดสินค้านี้ไม่ได้</h3><p>{error}</p><Link href={shopHref} className={s.btn}>กลับไปหน้าร้านค้า</Link></div>
      </div></div>
    );
  }
  if (!product || !step) return <div className={w.page}><div className={s.shell}><div className={s.empty}><Loader2 className={s.spin} aria-hidden /><p role="status">กำลังเปิดสินค้า…</p></div></div></div>;

  const clipCount = contents.filter((c) => c.clip).length;
  const readyClips = contents.filter((c) => c.clip?.status === "succeeded").length;
  const infoDone = product.images.length > 0 && !!product.sellingPoints.trim();
  const steps: { id: Step; title: string; status: string; done: boolean }[] = [
    { id: "info", title: "ข้อมูลสินค้า", status: infoDone ? `รูป ${product.images.length} · จุดขายครบ` : product.images.length ? "ใส่จุดขายให้ AI" : "ยังไม่มีรูปสินค้า", done: infoDone },
    { id: "clips", title: "สร้างคลิป", status: clipCount ? `${readyClips}/${clipCount} คลิปพร้อม` : "ยังไม่มีคลิป", done: readyClips > 0 },
    { id: "post", title: "โพสต์", status: publishes.length ? `${publishes.length} โพสต์` : "ยังไม่โพสต์", done: publishes.length > 0 },
    { id: "sales", title: "ยอดขาย", status: `30 วัน ${product.recentUnits.toLocaleString("th-TH")} ชิ้น`, done: product.recentUnits > 0 },
  ];
  const image = product.images[Math.min(cover, product.images.length - 1)];
  const affiliate = product.shopKind === "affiliate";
  const place = KIND_TEXT[product.shopKind ?? "seller"].place;
  const links = product.links ?? [];
  const rate = product.commissionRate;
  const productPage = safeLink(product.productUrl);
  if (affiliate) steps[3].status = `30 วัน ${product.recentUnits.toLocaleString("th-TH")} ชิ้น${rate != null ? ` · ค่าคอม ≈ ${baht(commission(product.recentRevenue, rate))}` : ""}`;

  return (
    <div className={w.page}>
      <div className={s.shell}>
        <PageCrumbs trail={[{ label: "Marketplace", href: "/studio/marketplace" }, { label: product.shopName || "ร้านค้า", href: shopHref }, { label: product.name }]} />
        <div ref={studioRef} className={s.studio} style={height ? { height } : undefined}>
          <aside className={s.rail} aria-label="สินค้า">
            <div className={s.railTop}>
              <Link href={shopHref} className={s.iconBtn} aria-label={`กลับไป${place} ${product.shopName || ""}`.trim()} title={`กลับไปหน้า${place}`}><ChevronLeft aria-hidden /></Link>
              <div className={s.railShop}>
                <span>{affiliate ? "ช่อง affiliate" : "ร้าน"}</span>
                <b>{product.shopName || "ร้านค้า"}</b>
              </div>
            </div>
            <div className={s.railImg}>
              {image ? (
                <>
                  {/* A blurred copy fills the frame so photos of any shape sit without grey bands. */}
                  <span className={s.railBlur} style={{ backgroundImage: `url("${image.url}")` }} aria-hidden />
                  {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL; next/image would cache it past expiry */}
                  <img src={image.url} alt={product.name} />
                </>
              ) : <Package aria-hidden />}
              <span className={`${s.chip} ${s.overChip}`}>{PRODUCT_STATUS_LABEL[product.status]}</span>
            </div>
            {product.images.length > 1 && (
              <div className={s.thumbs} role="group" aria-label="รูปสินค้า">
                {product.images.map((img, i) => (
                  <button key={img.id} type="button" aria-pressed={i === cover} aria-label={`รูปที่ ${i + 1}`} onClick={() => setCover(i)}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
                    <img src={img.url} alt="" />
                  </button>
                ))}
              </div>
            )}
            <div className={s.railHead}>
              {product.price > 0
                ? <span className={s.railPrice}>{baht(product.price)}</span>
                : <button type="button" className={s.railPriceEmpty} onClick={() => setStep("info")}>ยังไม่ใส่ราคา · ใส่ราคา</button>}
              <h1 className={s.railTitle}>{product.name}</h1>
              {affiliate ? (
                <p className={`${s.muted} ${s.small}`}>
                  {[product.sourceShop && `ร้าน ${product.sourceShop}`, product.affiliatePlatform && PLATFORM_LABEL[product.affiliatePlatform]].filter(Boolean).join(" · ") || "ยังไม่ระบุร้านเจ้าของสินค้า"}
                  {product.priceCheckedAt && <><br />ตรวจราคาเมื่อ {thaiDate(product.priceCheckedAt)} · ข้อมูลที่กรอกเอง</>}
                </p>
              ) : (product.category || product.sku) && <p className={`${s.muted} ${s.small}`}>{[product.category, product.sku && `SKU ${product.sku}`].filter(Boolean).join(" · ")}</p>}
            </div>
            {affiliate ? (
              <div>
                <dl className={s.stats}>
                  <div><dt>ค่าคอม</dt><dd>{rate != null ? `${rate}%` : "—"}</dd></div>
                  <div><dt>ต่อชิ้น ≈</dt><dd>{rate != null && product.price > 0 ? baht(commission(product.price, rate)) : "—"}</dd></div>
                  <div><dt>30 วัน ≈</dt><dd>{rate != null ? baht(commission(product.recentRevenue, rate)) : "—"}</dd></div>
                </dl>
                <p className={s.note} style={{ marginTop: 6 }}>ค่าคอมประมาณจากเปอร์เซ็นต์ที่คุณกรอก ค่าคอมจริงตามรายงานของแพลตฟอร์ม</p>
              </div>
            ) : (
            <div>
              <dl className={s.stats}>
                <div><dt>สต็อก</dt><dd>{product.stock.toLocaleString("th-TH")}</dd></div>
                <div><dt>ขายได้</dt><dd>{product.recentUnits.toLocaleString("th-TH")} ชิ้น</dd></div>
                <div><dt>รายได้</dt><dd>{baht(product.recentRevenue)}</dd></div>
              </dl>
              <p className={s.note} style={{ marginTop: 6 }}>ขายได้และรายได้ นับ 30 วันล่าสุด</p>
            </div>
            )}
            {affiliate ? (
              <div className={s.railSection}>
                <span className={s.railLabel}>ลิงก์ affiliate ({links.length})</span>
                {links[0] ? (
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <CopyButton text={links[0].url} label="คัดลอกลิงก์ affiliate" notify={toast.show} />
                    {productPage && <a className={`${s.btn} ${s.sm}`} href={productPage} target="_blank" rel="noopener noreferrer"><ExternalLink aria-hidden />หน้าสินค้า</a>}
                  </div>
                ) : <button type="button" className={s.railLink} onClick={() => setStep("info")}>ยังไม่มีลิงก์ · เพิ่มลิงก์</button>}
              </div>
            ) : (
            <div className={s.railSection}>
              <span className={s.railLabel}>ช่องทางขาย</span>
              {product.tiktokShopUrl || product.shopeeUrl || product.lazadaUrl
                ? <ChannelPills source={product} />
                : <button type="button" className={s.railLink} onClick={() => setStep("info")}>ยังไม่ใส่ลิงก์สินค้า · เพิ่มลิงก์</button>}
            </div>
            )}
            <button type="button" className={`${s.btnTint} ${s.block}`} onClick={() => setStep("info")}><Pencil aria-hidden />แก้ไขข้อมูลสินค้า</button>
          </aside>

          <div ref={paneRef} className={s.pane}>
            <nav className={s.steps} role="tablist" aria-label="ขั้นตอนของสินค้า">
              {steps.map((st, i) => (
                <button key={st.id} type="button" role="tab" className={s.step} aria-selected={step === st.id} onClick={() => setStep(st.id)}>
                  <span className={s.stepTop}><span className={s.stepNum} data-done={st.done && step !== st.id}>{st.done && step !== st.id ? <Check aria-hidden /> : i + 1}</span>{st.title}</span>
                  <small>{st.status}</small>
                </button>
              ))}
            </nav>

            {step === "info" && (
              <section className={s.panel} aria-label="ข้อมูลสินค้า">
                <div className={s.sectionHead}>
                  <div><h2 className={s.h2}>ข้อมูลสินค้า</h2><p className={s.note}>รูปจริงและจุดขายคือวัตถุดิบของคลิป AI ใช้รูปเป็นต้นแบบหน้าตาสินค้า และใช้จุดขายเขียนบท</p></div>
                  {infoDone && <button type="button" className={s.btnPrimary} onClick={() => setStep("clips")}>ไปสร้างคลิป</button>}
                </div>
                <ProductForm key={product.updatedAt} shopId={shopId} kind={product.shopKind} initial={product} notify={toast.show}
                  onSaved={(saved) => setProduct({ ...saved, shopName: saved.shopName ?? product.shopName, shopKind: saved.shopKind ?? product.shopKind, links: saved.links ?? product.links })}
                  onDeleted={() => router.push(shopHref)} />
              </section>
            )}
            {step === "info" && affiliate && (
              <AffiliateLinks productId={product.id} platform={product.affiliatePlatform} links={links} notify={toast.show}
                onChange={(next) => setProduct({ ...product, links: next })} />
            )}
            {step === "clips" && (
              <>
                <ProductContents key={draft ? `${draft.kind}-${draft.title}` : "contents"} product={product} contents={contents} setContents={setContents}
                  draft={draft} clearDraft={() => setDraft(null)} notify={toast.show}
                  onShare={(contentId) => { setShareContentId(contentId); setStep("post"); }} />
                <section className={s.panel} aria-label="ไอเดียจาก AI">
                  <div className={s.sectionHead}>
                    <div><h2 className={s.h2}>ไอเดียแนวโฆษณาจาก AI</h2><p className={s.note}>ดูว่าสินค้าคล้ายกันมักโปรโมทแบบไหน แล้วกดใช้ไอเดียเพื่อเปิดหน้าสร้างคลิปพร้อมบท</p></div>
                    <button type="button" className={s.btn} aria-expanded={ideas} onClick={() => setIdeas((v) => !v)}><Sparkles aria-hidden />{ideas ? "ซ่อนไอเดีย" : "ดูไอเดีย"}</button>
                  </div>
                  {ideas && (
                    <ProductAdvice product={product} notify={toast.show}
                      onSuggestion={(suggestion) => setProduct({ ...product, suggestion })}
                      onUse={(next) => { setDraft(next); paneRef.current?.scrollTo({ top: 0, behavior: "smooth" }); }} />
                  )}
                </section>
              </>
            )}
            {step === "post" && (
              <ProductShare key={shareContentId} product={product} contents={contents} publishes={publishes} setPublishes={setPublishes}
                initialContentId={shareContentId} notify={toast.show} onAskAdvice={() => { setIdeas(true); setStep("clips"); }} />
            )}
            {step === "sales" && <ProductSales productId={product.id} publishes={publishes} commissionRate={affiliate ? rate : undefined} notify={toast.show} />}
          </div>
        </div>
      </div>
      {toast.node}
    </div>
  );
}
