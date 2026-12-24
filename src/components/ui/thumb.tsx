"use client";

import { useState } from "react";
import Image from "next/image";

// Must match images.remotePatterns in next.config.ts: next/image throws for any other host in development.
const RESIZABLE = /^https:\/\/[\w-]+\.supabase\.co\/storage\/v1\/object\/sign\//;

/**
 * A stored picture shown small. Generated pictures are 1728×2304 and several MB, so the web server
 * resizes them (next/image); a picture it cannot resize (another host, or a
 * failed attempt) is loaded as it is.
 */
export function Thumb({ src, alt, width = 320, onError }: { src: string; alt: string; /** Widest CSS size it is shown at. */ width?: number; onError?: () => void }) {
  const [raw, setRaw] = useState<string | null>(null);
  const plain = raw === src || !RESIZABLE.test(src);
  return (
    <Image key={plain ? "raw" : "small"} unoptimized={plain} width={width} height={width} src={src} alt={alt} loading="lazy" decoding="async"
      onError={() => (plain ? onError?.() : setRaw(src))} />
  );
}
