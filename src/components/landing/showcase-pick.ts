import type { ShowcaseItem } from "@/lib/showcase";

// Plain helpers (no "use client"), so both the server page and client components can call them.

const LANDSCAPE = new Set(["16:9", "21:9", "4:3"]);

export function isLandscape(item: ShowcaseItem) {
  return LANDSCAPE.has(item.aspectRatio);
}

/**
 * The clips of the scrolling reel: those curated for it (slot "reel"). The editor-demo shots fill it
 * only when nothing is curated. Stills never go into a <video> slot.
 */
export function pickReel(items: ShowcaseItem[]): ShowcaseItem[] {
  const videos = items.filter((item) => item.mediaType !== "image" && item.slot !== "character" && item.slot !== "product");
  const curated = videos.filter((item) => item.slot !== "editor");
  return curated.length ? curated : videos;
}

/** Prefer a landscape clip for wide frames; fall back to whatever exists. */
export function pickLandscape(items: ShowcaseItem[], offset = 0): ShowcaseItem | undefined {
  const wide = items.filter(isLandscape);
  const pool = wide.length ? wide : items;
  return pool.length ? pool[offset % pool.length] : undefined;
}
