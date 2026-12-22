// Client for the admin menu that curates the landing page (/api/v1/admin/showcase).

import { parseEnvelope, type ParsedResponse } from "./api-envelope.ts";

/** Landing-page sections, in the order they appear on the page. */
export type ShowcaseSlot = "reel" | "editor" | "character" | "product";
export const SHOWCASE_SLOTS: ShowcaseSlot[] = ["reel", "editor", "character", "product"];
export type ShowcaseMediaType = "video" | "image";
export type ShowcaseSourceKind = "video" | "image" | "film_clip";

export const SLOT_INFO: Record<ShowcaseSlot, { label: string; media: ShowcaseMediaType; hint: string }> = {
  reel: { label: "คลิปโชว์", media: "video", hint: "คลิปที่เลื่อนโชว์บนหน้า Home ถ้าส่วนนี้ว่าง หน้า Home จะใช้ช็อตตัวอย่าง AI Editor แทน" },
  editor: { label: "ช็อตตัวอย่าง AI Editor", media: "video", hint: "ช็อตต่อเนื่องในตัวอย่าง AI Editor ตามลำดับนี้ ใช้ตัวละครเดียวกันอย่างน้อย 3 ช็อต หน้า Home จึงจะโชว์ Character Lock" },
  character: { label: "ภาพตัวละคร", media: "image", hint: "ตัวละครที่ใช้ในช็อตตัวอย่าง AI Editor หน้า Home ใช้รายการแรกที่เปิดแสดงอยู่" },
  product: { label: "ภาพสินค้า", media: "image", hint: "ภาพสินค้าตัวอย่าง หน้า Home ใช้รายการแรกที่เปิดแสดงอยู่" },
};

export const SOURCE_LABEL: Record<ShowcaseItem["source"], string> = { job: "ผลงานในระบบ", film_clip: "ช็อตภาพยนตร์", upload: "อัปโหลด" };

export interface ShowcaseItem {
  id: string;
  title: string;
  subtitle: string | null;
  slot: ShowcaseSlot;
  source: "job" | "film_clip" | "upload";
  sortOrder: number;
  isActive: boolean;
  /** False when the source can no longer be shown (deleted, unshared, unfinished). */
  servable: boolean;
  mediaType: ShowcaseMediaType;
  mediaUrl: string | null;
  thumbnailUrl: string | null;
  aspectRatio: string;
  duration: number;
  createdAt: string;
}

export interface ShowcaseSource {
  /** A job id, or "<episodeId>:<shotId>" for a film shot. */
  id: string;
  kind: "job" | "film_clip";
  title: string;
  subtitle: string;
  mediaType: ShowcaseMediaType;
  mediaUrl: string | null;
  thumbnailUrl: string | null;
  aspectRatio: string;
  duration: number;
  showcased: boolean;
  createdAt: string;
}

export interface ShowcaseSourcePage { items: ShowcaseSource[]; total: number; page: number; limit: number }

export const TITLE_MAX = 80;
export const SUBTITLE_MAX = 60;
export const UPLOAD_MAX_BYTES = 50 * 1024 * 1024;
export const UPLOAD_RATIOS = ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"] as const;

/** The allowed ratio closest to a width × height (compared on a log scale, so 9:16 and 16:9 are symmetric). */
export function nearestRatio(width: number, height: number): string {
  const target = Math.log(width / height);
  let best: string = UPLOAD_RATIOS[0];
  let gap = Infinity;
  for (const r of UPLOAD_RATIOS) {
    const [w, h] = r.split(":").map(Number);
    const d = Math.abs(Math.log(w / h) - target);
    if (d < gap) { gap = d; best = r; }
  }
  return best;
}

export class ShowcaseApiError extends Error {
  constructor(message: string, readonly status: number, readonly code: string) { super(message); }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    const headers = init?.body instanceof FormData ? init.headers : { "Content-Type": "application/json", ...init?.headers };
    res = await fetch(`/api/proxy/admin/showcase${path}`, { cache: "no-store", ...init, headers });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ShowcaseApiError("การเชื่อมต่อขาดหาย กรุณาลองใหม่", 0, "NETWORK_ERROR");
  }
  let body: ParsedResponse | null = null;
  try { body = parseEnvelope(await res.json()); } catch { /* handled below */ }
  if (!res.ok || !body) {
    const code = body?.errorCode ?? "REQUEST_FAILED";
    const message = body?.message && /[฀-๿]/.test(body.message) ? body.message : res.status === 413 ? "ไฟล์ใหญ่เกิน 50 MB" : "ทำรายการไม่สำเร็จ กรุณาลองใหม่";
    throw new ShowcaseApiError(message, res.status, code);
  }
  return body.data as T;
}

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

export const showcaseAdminApi = {
  list: (signal?: AbortSignal) => call<{ items: ShowcaseItem[] }>("", { signal }),
  sources: (q: { kind: ShowcaseSourceKind; q?: string; page?: number; limit?: number }, signal?: AbortSignal) => {
    const p = new URLSearchParams({ kind: q.kind, page: String(q.page ?? 1), limit: String(q.limit ?? 24) });
    if (q.q?.trim()) p.set("q", q.q.trim());
    return call<ShowcaseSourcePage>(`/sources?${p.toString()}`, { signal });
  },
  add: (body: { slot: ShowcaseSlot; title: string; subtitle: string | null; sourceKind: "job" | "film_clip"; sourceId: string }) => call<ShowcaseItem>("", json("POST", body)),
  upload: (body: { slot: ShowcaseSlot; title: string; subtitle: string; aspectRatio: string; duration: number; file: File }) => {
    const form = new FormData();
    form.set("slot", body.slot);
    form.set("title", body.title);
    form.set("subtitle", body.subtitle);
    form.set("aspectRatio", body.aspectRatio);
    form.set("duration", String(body.duration));
    form.set("file", body.file);
    return call<ShowcaseItem>("/upload", { method: "POST", body: form });
  },
  update: (id: string, body: { title?: string; subtitle?: string; slot?: ShowcaseSlot; isActive?: boolean }) => call<ShowcaseItem>(`/${encodeURIComponent(id)}`, json("PATCH", body)),
  reorder: (slot: ShowcaseSlot, ids: string[]) => call<{ items: ShowcaseItem[] }>("/order", json("PUT", { slot, ids })),
  remove: (id: string) => call<{ deleted: boolean }>(`/${encodeURIComponent(id)}`, { method: "DELETE" }),
};

/** The picture of one art style in the film series style picker. */
export interface StyleSample {
  style: string;
  label: string;
  /** True when an admin set the picture; otherwise the default (bundled) one shows. */
  custom: boolean;
  imageUrl: string | null;
  /** The scene the AI drew last time ("" = the default scene or an upload). */
  prompt: string;
  updatedAt: string | null;
}
export interface StyleSampleList { items: StyleSample[]; defaultScene: string; canGenerate: boolean }
export const STYLE_SCENE_MAX = 1500;
export const STYLE_UPLOAD_MAX_BYTES = 15 * 1024 * 1024;

async function styleCall<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    const headers = init?.body instanceof FormData ? init.headers : { "Content-Type": "application/json", ...init?.headers };
    res = await fetch(`/api/proxy/admin/style-samples${path}`, { cache: "no-store", ...init, headers });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ShowcaseApiError("การเชื่อมต่อขาดหาย กรุณาลองใหม่", 0, "NETWORK_ERROR");
  }
  let body: ParsedResponse | null = null;
  try { body = parseEnvelope(await res.json()); } catch { /* handled below */ }
  if (!res.ok || !body) {
    const message = body?.message && /[฀-๿]/.test(body.message) ? body.message : res.status === 413 ? "ไฟล์ใหญ่เกิน 15 MB" : "ทำรายการไม่สำเร็จ กรุณาลองใหม่";
    throw new ShowcaseApiError(message, res.status, body?.errorCode ?? "REQUEST_FAILED");
  }
  return body.data as T;
}

export const styleSampleApi = {
  list: (signal?: AbortSignal) => styleCall<StyleSampleList>("", { signal }),
  generate: (style: string, scene: string) => styleCall<StyleSample>(`/${encodeURIComponent(style)}/generate`, json("POST", { scene })),
  upload: (style: string, file: File) => {
    const form = new FormData();
    form.set("file", file);
    return styleCall<StyleSample>(`/${encodeURIComponent(style)}/upload`, { method: "POST", body: form });
  },
  reset: (style: string) => styleCall<{ reset: boolean }>(`/${encodeURIComponent(style)}`, { method: "DELETE" }),
};
