// Client for the Marketplace menu (/api/v1/marketplace). Posts and sales are logged by the user;
// the only platform call is sending a promo clip to the creator's TikTok inbox (tiktok* below).

import { parseEnvelope, type ParsedResponse } from "./api-envelope.ts";
import type { CharacterVoice, CharacterVoiceInput } from "./voice-api";
export type Platform = "tiktok_shop" | "shopee" | "lazada";
export type ShopStatus = "active" | "inactive";
/** seller: the user's own store. affiliate: a channel promoting other stores' products for a commission. */
export type ShopKind = "seller" | "affiliate";
export type ProductStatus = "active" | "draft" | "archived";
export type ContentKind = "promo_video" | "short_film";
export type ContentRefType = "" | "director_series" | "film_series" | "video_job";
export type PromoStyle = "showcase" | "ugc_review" | "problem_solution" | "unboxing" | "lifestyle";
export type PromoRatio = "9:16" | "1:1" | "16:9";
/** Who uses the product on camera: nobody, a person, or an animal (pet products). */
export type PromoActor = "" | "human" | "animal";
/** Who says the voice-over: an off-screen narrator or the person in the clip (talking to the camera). */
export type PromoSpeaker = "narrator" | "actor";
export interface RuleHit { ruleId: string; level: "must" | "warn"; where: "voiceover" | "scene"; match: string; message: string; suggestion: string }
export interface PromoCheck { hits: RuleHit[]; blocked: boolean; ownVoice: boolean; voiceGender: "male" | "female" | "" }

export const PLATFORMS: Platform[] = ["tiktok_shop", "shopee", "lazada"];
export const PLATFORM_LABEL: Record<Platform, string> = { tiktok_shop: "TikTok Shop", shopee: "Shopee", lazada: "Lazada" };
/**
 * Where a creator finds products and makes affiliate links (the platforms' own affiliate centers;
 * nothing here is fetched by us). TikTok Shop's affiliate tools live in the TikTok app, so it has
 * steps but no web link. Checked 2026-12-07.
 */
export const AFFILIATE_SOURCES: Record<Platform, { url?: string; how: string }> = {
  tiktok_shop: { how: "ในแอป TikTok เลือกสินค้าจาก Product Marketplace ใส่โชว์เคส แล้วคัดลอกลิงก์" },
  shopee: { url: "https://affiliate.shopee.co.th/", how: "เข้าสู่ระบบ Shopee Affiliate หาสินค้า แล้วสร้างลิงก์ของคุณ" },
  lazada: { url: "https://adsense.lazada.co.th/", how: "เข้าสู่ระบบ Lazada Affiliate หาสินค้า แล้วสร้างลิงก์ของคุณ" },
};

export const PRODUCT_STATUS_LABEL: Record<ProductStatus, string> = { active: "วางขาย", draft: "ฉบับร่าง", archived: "เลิกขาย" };
export const CONTENT_KIND_LABEL: Record<ContentKind, string> = { promo_video: "วิดีโอโปรโมท", short_film: "หนังสั้นโปรโมท" };

export interface TrendItem { name: string; category: string; why: string; contentIdea: string }
export interface Trends { items: TrendItem[]; generatedAt: string }

export interface Shop {
  id: string; name: string; description: string; category: string;
  logoUploadId: string | null; logoUrl: string | null;
  phone: string; email: string; lineId: string; website: string; address: string;
  brandTone: string; targetAudience: string;
  tiktokShopUrl: string; shopeeUrl: string; lazadaUrl: string;
  status: ShopStatus; kind: ShopKind; productCount: number; trends: Trends | null;
  createdAt: string; updatedAt: string;
}

export interface ShopBody {
  name: string; description: string; category: string; logoUploadId: string | null;
  phone: string; email: string; lineId: string; website: string; address: string;
  brandTone: string; targetAudience: string;
  tiktokShopUrl: string; shopeeUrl: string; lazadaUrl: string; status: ShopStatus;
  /** Read on create only; a shop's kind never changes. */
  kind?: ShopKind;
}

export interface ProductImage { id: string; url: string }
export interface AdAngle { format: string; fit: ContentKind; title: string; why: string; hook: string; outline: string[] }
export interface Suggestion {
  similarProducts: string[]; angles: AdAngle[];
  captions: { platform: Platform; caption: string }[]; hashtags: string[]; generatedAt: string;
}

export interface Product {
  id: string; shopId: string; shopName?: string; name: string; description: string; sellingPoints: string;
  category: string; sku: string; price: number; stock: number; status: ProductStatus; images: ProductImage[];
  tiktokShopUrl: string; shopeeUrl: string; lazadaUrl: string;
  /** manual_import: typed in by the user, not verified with the platform. */
  sourceType: "manual_import" | "official_api" | "merchant_feed";
  /** Affiliate products: where the merchant sells it, its page, the merchant, the commission the user was told
   * (%, null = unknown), when the price was last checked and the program's promotion terms. */
  affiliatePlatform: Platform | ""; productUrl: string; sourceShop: string; commissionRate: number | null;
  priceCheckedAt: string | null; termsNote: string;
  /** Kind of the product's shop and, for affiliate products, its links; on the single-product read. */
  shopKind?: ShopKind; links?: AffiliateLink[];
  recentUnits: number; recentRevenue: number; contentCount: number;
  suggestion: Suggestion | null; createdAt: string; updatedAt: string;
}

export interface ProductBody {
  name: string; description: string; sellingPoints: string; category: string; sku: string;
  price: number; stock: number; status: ProductStatus; imageUploadIds: string[];
  tiktokShopUrl: string; shopeeUrl: string; lazadaUrl: string;
  affiliatePlatform: Platform | ""; productUrl: string; sourceShop: string; commissionRate: number | null; termsNote: string;
  /** Read on create only: the first affiliate link of an affiliate product. */
  affiliateUrl?: string; affiliateLinkLabel?: string;
}

/** A creator's tracking link for a product, exactly as the affiliate program gave it. */
export interface AffiliateLink { id: string; productId: string; platform: Platform; url: string; label: string; status: "active" | "inactive"; createdAt: string }

/** Caption to paste when posting: full = caption + hashtags + disclosure lines (always added by the API). */
export interface PostCaption {
  platform: Platform; caption: string; hashtags: string[]; disclosure: string; full: string;
  checklist: string[]; hits: RuleHit[] | null; ai: boolean;
}

/** Live state of a promo clip made from product photos (its video job). */
export interface Clip {
  jobId: string; status: "queued" | "submitted" | "processing" | "succeeded" | "failed" | "cancelled" | "unknown";
  progress: number; estimatedSecondsRemaining: number | null; isDraft: boolean; finalized: boolean;
  videoUrl?: string; thumbnailUrl?: string; errorMessage?: string;
  style: PromoStyle; styleLabel: string; scene: string; voiceover: string;
  aspectRatio: PromoRatio; durationSeconds: number; imageCount: number;
  /** Product photos it was made from, in order; missing on clips made before they were recorded. */
  imageIds?: string[];
  actor: PromoActor; actorDescription: string; speaker: PromoSpeaker | ""; voice: CharacterVoice | null;
}
export const clipActive = (c: Clip) => c.status === "queued" || c.status === "submitted" || c.status === "processing";

export interface Content { id: string; productId: string; kind: ContentKind; title: string; brief: string; refType: ContentRefType; refId: string | null; createdAt: string; clip?: Clip }
export interface ContentBody { kind: ContentKind; title: string; brief: string; refType?: ContentRefType; refId?: string }

export interface PromoOptions {
  available: boolean; scriptAvailable: boolean; maxImages: number; minSeconds: number; maxSeconds: number;
  aspectRatios: PromoRatio[]; videoPoints: number; draftPoints: number; voiceAvailable: boolean; voicePoints: number;
  styles: { key: PromoStyle; label: string; description: string }[];
}
export interface PromoScript { scene: string; voiceover: string; actor: PromoActor; actorDescription: string; speaker: PromoSpeaker; hits: RuleHit[] | null; ai: boolean }
export interface PromoClipBody {
  title?: string; style: PromoStyle; scene: string; voiceover: string;
  actor: PromoActor; actorDescription: string; speaker: PromoSpeaker;
  /** Voice-menu voice that speaks the voice-over (required with one), as in สร้างวิดีโอ. */
  voice?: CharacterVoiceInput;
  /** Product photo ids in reference order, then photos attached for this clip only. 1-6 in total. */
  imageIds: string[]; uploadIds: string[];
  aspectRatio: PromoRatio; durationSeconds: number; draft: boolean; idempotencyKey: string;
}

export interface Publish { id: string; productId: string; contentId: string | null; linkId: string | null; platform: Platform; caption: string; postUrl: string; postedOn: string; createdAt: string }
export interface PublishBody { contentId?: string; linkId?: string; platform: Platform; caption: string; postUrl: string; postedOn: string }

export interface SaleRow { id: string; platform: Platform; date: string; units: number; orders: number; revenue: number }
export interface SaleInput { platform: Platform; date: string; units: number; orders: number; revenue: number }
export interface SalesTotal { platform?: Platform; units: number; orders: number; revenue: number }
export interface Sales { days: number; from: string; to: string; total: SalesTotal; byPlatform: SalesTotal[]; rows: SaleRow[] }

export interface Page<T> { items: T[]; total: number; page: number; limit: number }

/** The user's TikTok connection (TikTok for Developers: Login Kit + Content Posting API). */
export interface TikTokAccount { configured: boolean; connected: boolean; displayName?: string; avatarUrl?: string; scopes: string[]; canDraft: boolean; canDirect: boolean; needsReconnect: boolean }
export type TikTokPrivacy = "PUBLIC_TO_EVERYONE" | "MUTUAL_FOLLOW_FRIENDS" | "FOLLOWER_OF_CREATOR" | "SELF_ONLY";
export const TIKTOK_PRIVACY_LABEL: Record<TikTokPrivacy, string> = { PUBLIC_TO_EVERYONE: "ทุกคน", MUTUAL_FOLLOW_FRIENDS: "เพื่อนที่ติดตามกัน", FOLLOWER_OF_CREATOR: "ผู้ติดตาม", SELF_ONLY: "เฉพาะฉัน" };
/** creator_info, fetched fresh whenever the Post to TikTok form opens. */
export interface TikTokCreator { nickname: string; username: string; avatarUrl: string; privacyLevelOptions: TikTokPrivacy[]; commentDisabled: boolean; duetDisabled: boolean; stitchDisabled: boolean; maxVideoSeconds: number }
export interface TikTokDirectBody { mode: "direct"; title: string; privacyLevel: TikTokPrivacy; allowComment: boolean; allowDuet: boolean; allowStitch: boolean; brandOrganic: boolean; brandContent: boolean }
/** sending: on its way · inbox: waiting in the TikTok app inbox · posted · failed. */
export type TikTokPostState = "sending" | "inbox" | "posted" | "failed";
export interface TikTokPost { id: string; contentId: string; mode: "inbox" | "direct"; status: string; state: TikTokPostState; failReason?: string; createdAt: string; updatedAt: string }
/** Where to come back to after TikTok's authorization page (sessionStorage key). */
export const TIKTOK_RETURN_KEY = "storyflow-tiktok-return";

export class MarketplaceApiError extends Error {
  constructor(message: string, readonly status: number, readonly code: string) { super(message); }
}

const MESSAGES: Record<string, string> = {
  VALIDATION_ERROR: "ข้อมูลไม่ถูกต้อง กรุณาตรวจสอบแล้วลองใหม่",
  NOT_FOUND: "ไม่พบรายการนี้ อาจถูกลบไปแล้ว",
  UNAUTHORIZED: "กรุณาเข้าสู่ระบบเพื่อดำเนินการต่อ",
  INVALID_FILE_TYPE: "ไฟล์ต้องเป็นรูปภาพ (JPG, PNG หรือ WebP)",
  FILE_TOO_LARGE: "ไฟล์รูปใหญ่เกินกำหนด",
  INSUFFICIENT_POINTS: "พอยต์ไม่เพียงพอ กรุณาเติมพอยต์ก่อนลองใหม่",
  IMAGE_EXPIRED: "รูปที่แนบหมดอายุแล้ว กรุณาแนบรูปใหม่",
  RULE_MUST: "บทมีคำที่เสี่ยงผิดกฎโฆษณา กรุณาแก้ตามที่ระบบแนะนำก่อนสร้างคลิป",
  VOICE_REQUIRED: "เลือกเสียงพากย์ก่อนใส่บทพากย์ หรือเว้นบทพากย์ว่างไว้ถ้าต้องการแค่เพลง",
  PROMPT_TOO_LONG: "บทคลิปยาวเกินไป กรุณาย่อลำดับช็อตหรือบทพากย์",
};

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    const headers = init?.body instanceof FormData ? init.headers : { "Content-Type": "application/json", ...init?.headers };
    res = await fetch(`/api/proxy/${path}`, { cache: "no-store", ...init, headers });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new MarketplaceApiError("การเชื่อมต่อขาดหาย กรุณาลองใหม่", 0, "NETWORK_ERROR");
  }
  if (res.status === 204) return undefined as T;
  let body: ParsedResponse | null = null;
  try { body = parseEnvelope(await res.json()); } catch { /* handled below */ }
  if (!res.ok || !body) {
    const code = body?.errorCode ?? "REQUEST_FAILED";
    // Marketplace-specific server messages are already Thai; generic ones are English.
    const message = MESSAGES[code] ?? (body?.message && /[฀-๿]/.test(body.message) ? body.message : "ทำรายการไม่สำเร็จ กรุณาลองใหม่");
    throw new MarketplaceApiError(message, res.status, code);
  }
  return body.data as T;
}

const id = encodeURIComponent;
const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });
const listQuery = (q: { q?: string; status?: string; page?: number; limit?: number }) => {
  const p = new URLSearchParams();
  if (q.q?.trim()) p.set("q", q.q.trim());
  if (q.status) p.set("status", q.status);
  p.set("page", String(q.page ?? 1));
  p.set("limit", String(q.limit ?? 24));
  return p.toString();
};

export const marketplaceApi = {
  shops: (q: { q?: string; page?: number }, signal?: AbortSignal) => call<Page<Shop>>(`marketplace/shops?${listQuery(q)}`, { signal }),
  shop: (shopId: string, signal?: AbortSignal) => call<Shop>(`marketplace/shops/${id(shopId)}`, { signal }),
  createShop: (body: ShopBody) => call<Shop>("marketplace/shops", json("POST", body)),
  updateShop: (shopId: string, body: ShopBody) => call<Shop>(`marketplace/shops/${id(shopId)}`, json("PUT", body)),
  removeShop: (shopId: string) => call<void>(`marketplace/shops/${id(shopId)}`, { method: "DELETE" }),
  suggestTrends: (shopId: string) => call<Trends>(`marketplace/shops/${id(shopId)}/trends`, { method: "POST" }),

  products: (shopId: string, q: { q?: string; status?: ProductStatus | ""; page?: number }, signal?: AbortSignal) =>
    call<Page<Product>>(`marketplace/shops/${id(shopId)}/products?${listQuery(q)}`, { signal }),
  product: (productId: string, signal?: AbortSignal) => call<Product>(`marketplace/products/${id(productId)}`, { signal }),
  createProduct: (shopId: string, body: ProductBody) => call<Product>(`marketplace/shops/${id(shopId)}/products`, json("POST", body)),
  updateProduct: (productId: string, body: ProductBody) => call<Product>(`marketplace/products/${id(productId)}`, json("PUT", body)),
  removeProduct: (productId: string) => call<void>(`marketplace/products/${id(productId)}`, { method: "DELETE" }),
  suggest: (productId: string) => call<Suggestion>(`marketplace/products/${id(productId)}/suggestions`, { method: "POST" }),

  contents: async (productId: string, signal?: AbortSignal) => (await call<{ items: Content[] }>(`marketplace/products/${id(productId)}/contents`, { signal })).items,
  createContent: (productId: string, body: ContentBody) => call<Content>(`marketplace/products/${id(productId)}/contents`, json("POST", body)),
  removeContent: (contentId: string) => call<void>(`marketplace/contents/${id(contentId)}`, { method: "DELETE" }),
  promoOptions: (signal?: AbortSignal) => call<PromoOptions>("marketplace/promo-options", { signal }),
  promoScript: (productId: string, style: PromoStyle, durationSeconds: number) =>
    call<PromoScript>(`marketplace/products/${id(productId)}/promo-script`, json("POST", { style, durationSeconds })),
  promoCheck: (productId: string, body: { scene: string; voiceover: string; speaker?: PromoSpeaker; actor?: PromoActor; actorDescription?: string; voice?: CharacterVoiceInput }, signal?: AbortSignal) =>
    call<PromoCheck>(`marketplace/products/${id(productId)}/promo-check`, { ...json("POST", body), signal }),
  createPromoClip: (productId: string, body: PromoClipBody) => call<Content>(`marketplace/products/${id(productId)}/promo-clips`, json("POST", body)),
  finalizeClip: (contentId: string, idempotencyKey: string) => call<Content>(`marketplace/contents/${id(contentId)}/finalize`, json("POST", { idempotencyKey })),

  links: async (productId: string, signal?: AbortSignal) => (await call<{ items: AffiliateLink[] }>(`marketplace/products/${id(productId)}/links`, { signal })).items,
  createLink: (productId: string, body: { platform: Platform; url: string; label: string }) => call<AffiliateLink>(`marketplace/products/${id(productId)}/links`, json("POST", body)),
  removeLink: (linkId: string) => call<void>(`marketplace/links/${id(linkId)}`, { method: "DELETE" }),
  postCaption: (productId: string, platform: Platform, contentId?: string) =>
    call<PostCaption>(`marketplace/products/${id(productId)}/post-caption`, json("POST", { platform, ...(contentId ? { contentId } : {}) })),
  publishes: async (productId: string, signal?: AbortSignal) => (await call<{ items: Publish[] }>(`marketplace/products/${id(productId)}/publishes`, { signal })).items,
  createPublish: (productId: string, body: PublishBody) => call<Publish>(`marketplace/products/${id(productId)}/publishes`, json("POST", body)),
  removePublish: (publishId: string) => call<void>(`marketplace/publishes/${id(publishId)}`, { method: "DELETE" }),

  sales: (productId: string, days: number, signal?: AbortSignal) => call<Sales>(`marketplace/products/${id(productId)}/sales?days=${days}`, { signal }),
  saveSales: (productId: string, rows: SaleInput[]) => call<void>(`marketplace/products/${id(productId)}/sales`, json("POST", { rows })),
  removeSale: (saleId: string) => call<void>(`marketplace/sales/${id(saleId)}`, { method: "DELETE" }),

  tiktokAccount: (signal?: AbortSignal) => call<TikTokAccount>("marketplace/tiktok/account", { signal }),
  tiktokConnect: () => call<{ url: string }>("marketplace/tiktok/connect", { method: "POST" }),
  tiktokCallback: (code: string, state: string) => call<TikTokAccount>("marketplace/tiktok/callback", json("POST", { code, state })),
  tiktokDisconnect: () => call<void>("marketplace/tiktok/account", { method: "DELETE" }),
  tiktokSend: (contentId: string) => call<TikTokPost>(`marketplace/contents/${id(contentId)}/tiktok`, { method: "POST" }),
  tiktokCreator: (signal?: AbortSignal) => call<TikTokCreator>("marketplace/tiktok/creator", { signal }),
  tiktokPostDirect: (contentId: string, body: TikTokDirectBody) => call<TikTokPost>(`marketplace/contents/${id(contentId)}/tiktok`, json("POST", body)),
  tiktokPosts: (contentId: string, signal?: AbortSignal) => call<TikTokPost[]>(`marketplace/contents/${id(contentId)}/tiktok`, { signal }),
  tiktokPost: (postId: string, signal?: AbortSignal) => call<TikTokPost>(`marketplace/tiktok/posts/${id(postId)}`, { signal }),

  uploadImage: async (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return (await call<{ uploadId: string }>("uploads", { method: "POST", body: form })).uploadId;
  },
};

/** Commission on an amount of sales at a rate in percent, rounded to satang. */
export const commission = (amount: number, rate: number) => Math.round(amount * rate) / 100;

export const failText = (e: unknown) => e instanceof MarketplaceApiError ? e.message : "ทำรายการไม่สำเร็จ กรุณาลองใหม่";
export const baht = (n: number) => `฿${n.toLocaleString("th-TH", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
export const thaiDate = (iso: string) => new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "2-digit" });
/** Today's calendar date in Thailand, the zone the API uses for sales days. */
export const todayISO = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
/** Only http(s) links are ever rendered as hrefs. */
export const safeLink = (url: string) => (/^https?:\/\//i.test(url) ? url : undefined);

/**
 * Parses a sales CSV with a header row. Required columns: date (YYYY-MM-DD), platform, units;
 * optional: orders, revenue. Platform accepts tiktok_shop/shopee/lazada or their display names.
 */
export function parseSalesCsv(text: string): { rows: SaleInput[]; errors: string[] } {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const errors: string[] = [];
  if (lines.length < 2) return { rows: [], errors: ["ไฟล์ต้องมีแถวหัวตารางและข้อมูลอย่างน้อย 1 แถว"] };
  const cells = (line: string) => line.split(",").map((c) => c.trim().replace(/^"(.*)"$/, "$1"));
  const head = cells(lines[0]).map((h) => h.toLowerCase());
  const col = (name: string) => head.indexOf(name);
  const [d, p, u, o, r] = [col("date"), col("platform"), col("units"), col("orders"), col("revenue")];
  if (d < 0 || p < 0 || u < 0) return { rows: [], errors: ["หัวตารางต้องมีคอลัมน์ date, platform, units (orders และ revenue ใส่หรือไม่ก็ได้)"] };
  const platformOf = (raw: string): Platform | undefined => {
    const key = raw.toLowerCase().replace(/[\s_-]/g, "");
    return key === "tiktokshop" || key === "tiktok" ? "tiktok_shop" : key === "shopee" ? "shopee" : key === "lazada" ? "lazada" : undefined;
  };
  const rows: SaleInput[] = [];
  lines.slice(1).forEach((line, i) => {
    const c = cells(line);
    const platform = platformOf(c[p] ?? "");
    const num = (index: number) => (index < 0 || !c[index] ? 0 : Number(c[index]));
    const [units, orders, revenue] = [num(u), num(o), num(r)];
    const bad = !/^\d{4}-\d{2}-\d{2}$/.test(c[d] ?? "") || !platform || !Number.isInteger(units) || !Number.isInteger(orders) || !Number.isFinite(revenue) || units < 0 || orders < 0 || revenue < 0;
    if (bad || !platform) { errors.push(`แถวที่ ${i + 2} ข้อมูลไม่ถูกต้อง`); return; }
    rows.push({ platform, date: c[d], units, orders, revenue });
  });
  if (rows.length > 400) errors.push("นำเข้าได้ครั้งละไม่เกิน 400 แถว");
  return { rows, errors };
}
