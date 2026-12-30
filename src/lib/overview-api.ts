// Client for the dashboard and the cross-menu work library (/api/v1/overview).
// Media URLs are signed for about an hour; url is null when the stored file could not be signed.

import { parseEnvelope, type ParsedResponse } from "./api-envelope.ts";

export type OverviewKind = "image" | "video" | "film_video" | "film_clip" | "film_character" | "promo_video" | "voice" | "product";
export type OverviewMenuKey = "image" | "video" | "film" | "voice" | "marketplace";
export type OverviewLibraryKind = "film_character" | "film_video" | "voice" | "product";

export interface OverviewItem {
  id: string;
  kind: OverviewKind;
  title: string;
  subtitle: string;
  mediaType: "image" | "video" | "audio" | "";
  url: string | null;
  expiresAt: string | null;
  /** A still of a video, to show before it plays; only in the latest videos. */
  posterUrl?: string;
  seconds: number;
  /** The studio page the work was made in. */
  href: string;
  createdAt: string;
}

/** Marketplace counts products: succeeded = on sale, active = draft, failed = archived; extra = shops. */
export interface OverviewMenu {
  key: OverviewMenuKey;
  total: number;
  succeeded: number;
  failed: number;
  active: number;
  extra: number;
  samples: OverviewItem[];
  /** When the newest work was made; only in the summary. */
  lastAt?: string;
}

export interface Overview { menus: OverviewMenu[] }
export interface OverviewLibraryPage { items: OverviewItem[]; total: number; page: number; limit: number }

export type OverviewPointsRange = "day" | "month" | "year";
/** One period of the point-usage chart: net points each generation menu spent. */
export interface OverviewPointBucket { start: string; label: string; image: number; video: number; film: number; voice: number }
export interface OverviewPointMenu { key: OverviewMenuKey; points: number }
export interface OverviewPoints { range: OverviewPointsRange; total: number; buckets: OverviewPointBucket[]; byMenu: OverviewPointMenu[] }

export type OverviewShotState = "ready" | "working" | "failed" | "todo";
/** How far one film episode is, with the state of every shot in film order. */
export interface OverviewFilm {
  id: string; name: string; episodeNumber: number | null; episodeTitle: string; shots: OverviewShotState[];
  planning: boolean; outline: boolean; exported: boolean; href: string; updatedAt: string;
}
/** The dashboard's first paint: numbers only, no media. films is null when the API is older than this page. */
export interface OverviewSummary { menus: OverviewMenu[]; films: OverviewFilm[] | null; balance: number | null; points: OverviewPoints }

/** One unfinished job, for the dashboard's failed-work modal. */
export interface OverviewFailedItem { id: string; menu: "image" | "video" | "film"; title: string; reason: string; href: string; createdAt: string }
export interface OverviewFailed { items: OverviewFailedItem[] }

/** One background job in the navbar's list; finishedAt is null while it is queued or running. */
export interface OverviewJob {
  id: string; menu: "film" | "image" | "video" | "editor"; kind: string; title: string; detail: string;
  status: "queued" | "running" | "succeeded" | "failed";
  /** 0-99 while running; 0 when not known. */
  progress: number;
  /** Running longer than this kind of work usually takes. */
  slow: boolean;
  reason: string; href: string; startedAt: string; finishedAt: string | null;
}
export interface OverviewJobs { items: OverviewJob[]; active: number; /** The server's clock. */ now: string }

export class OverviewApiError extends Error {
  constructor(message: string, readonly status: number, readonly code: string) { super(message); }
}

async function call<T>(path: string, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/proxy/${path}`, { cache: "no-store", signal });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new OverviewApiError("การเชื่อมต่อขาดหาย กรุณาลองใหม่", 0, "NETWORK_ERROR");
  }
  let body: ParsedResponse | null = null;
  try { body = parseEnvelope(await res.json()); } catch { /* handled below */ }
  if (!res.ok || !body) {
    const message = body?.message && /[฀-๿]/.test(body.message) ? body.message : "โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่";
    throw new OverviewApiError(message, res.status, body?.errorCode ?? "REQUEST_FAILED");
  }
  return body.data as T;
}

async function summary(signal?: AbortSignal): Promise<OverviewSummary> {
  try {
    return await call<OverviewSummary>("overview/summary", signal);
  } catch (error) {
    if (!(error instanceof OverviewApiError && error.status === 404)) throw error;
    // The web can be released before the API: show what the older endpoints know.
    const [all, points] = await Promise.all([call<Overview>("overview", signal), call<OverviewPoints>("overview/points?range=day", signal)]);
    return { menus: all.menus, films: null, balance: null, points };
  }
}

/** The newest videos the studio made: film, สร้างวิดีโอ and Marketplace promo clips. */
async function videos(limit: number, signal?: AbortSignal): Promise<OverviewItem[]> {
  try {
    return (await call<{ items: OverviewItem[] }>(`overview/videos?limit=${limit}`, signal)).items;
  } catch (error) {
    if (!(error instanceof OverviewApiError && error.status === 404)) throw error;
    // An older API has no such list: take the videos among its dashboard samples,
    // one per film episode, as its shots look alike.
    const all = await call<Overview>("overview", signal);
    const episodes = new Set<string>();
    return all.menus.flatMap((m) => m.samples.filter((it) => {
      if (!it.url || it.mediaType !== "video") return false;
      if (m.key !== "film") return true;
      return !episodes.has(it.href) && !!episodes.add(it.href);
    })).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
  }
}

export const overviewApi = {
  summary,
  videos,
  dashboard: (signal?: AbortSignal) => call<Overview>("overview", signal),
  points: (range: OverviewPointsRange, signal?: AbortSignal) => call<OverviewPoints>(`overview/points?range=${range}`, signal),
  failed: (signal?: AbortSignal) => call<OverviewFailed>("overview/failed", signal),
  jobs: (signal?: AbortSignal) => call<OverviewJobs>("overview/jobs", signal),
  library: (q: { kind: OverviewLibraryKind; q?: string; page?: number; limit?: number }, signal?: AbortSignal) => {
    const p = new URLSearchParams({ kind: q.kind, page: String(q.page ?? 1), limit: String(q.limit ?? 20) });
    if (q.q?.trim()) p.set("q", q.q.trim());
    return call<OverviewLibraryPage>(`overview/library?${p.toString()}`, signal);
  },
};
