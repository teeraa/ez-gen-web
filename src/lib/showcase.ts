import { cacheLife, cacheTag } from "next/cache"

/** Cache tag of the landing-page showcase; the admin Home menu revalidates it after a change. */
export const SHOWCASE_TAG = "showcase"

const API_URL = process.env.API_URL ?? "http://localhost:8080"

/** Mirrors dto_open_api.ShowcaseItemDTO from GET /api/v1/public/showcase. */
export interface ShowcaseItem {
  id: string
  title: string
  /**
   * Landing section: "reel" scrolling showcase, "editor" consecutive AI-editor shots,
   * "character" the library character those shots use, "product" a product still.
   * Missing on API builds older than migration 026, which means "reel".
   */
  slot?: "reel" | "editor" | "character" | "product"
  /** "video" or "image" (older API builds omit it; treat as video). */
  mediaType?: string
  subtitle: string | null
  mediaUrl: string
  thumbnailUrl: string | null
  aspectRatio: string
  duration: number
  expiresAt: string
}

// Media URLs are signed for 1 hour by the API (which itself caches the list for 10 minutes),
// so refreshing every 5 minutes keeps every URL we serve well inside its lifetime. Fetching on
// the server also means the browser never needs to reach ez-gen-api or pass CORS.
// Bump when the shape of ShowcaseItem changes, so entries cached from an older API response
// (e.g. before `slot`/`mediaType` existed) are never reused.
const SHOWCASE_SHAPE = 3

export function getShowcase(): Promise<ShowcaseItem[]> {
  return fetchShowcase(API_URL, SHOWCASE_SHAPE)
}

/** Asks the API now, without the cache. An API that is down or not migrated yet gives an empty list. */
export async function loadShowcase(timeoutMs: number, apiUrl = API_URL): Promise<ShowcaseItem[]> {
  try {
    const res = await fetch(`${apiUrl}/api/v1/public/showcase`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!res.ok) return []
    const json = (await res.json()) as { payload?: { items?: ShowcaseItem[] } }
    return (json.payload?.items ?? []).filter((item) => typeof item.mediaUrl === "string" && /^https?:\/\//.test(item.mediaUrl))
  } catch {
    return []
  }
}

// Arguments are part of the cache key: a different API or data shape gets its own entry.
async function fetchShowcase(apiUrl: string, shape: number): Promise<ShowcaseItem[]> {
  "use cache"
  cacheTag(SHOWCASE_TAG)
  void shape

  const items = await loadShowcase(8000, apiUrl)

  // An empty answer usually means "API down" or "nothing curated yet", so retry soon
  // instead of holding the illustrated fallback for the full five minutes.
  // In development, refresh quickly so curated changes (SQL edits, an API restart) show up
  // on the next reload instead of after the five-minute production window.
  // `stale` stays at 5 minutes in both cases: Next (16.4.6+) leaves entries with stale < 300s out of
  // the static shell, which turns this await into "URL data outside <Suspense>" on "/".
  // `revalidate` is what refreshes the data on the server, so the quick retry still works.
  if (items.length === 0 || process.env.NODE_ENV === "development") cacheLife({ stale: 300, revalidate: 30, expire: 600 })
  else cacheLife({ stale: 300, revalidate: 300, expire: 900 })
  return items
}
