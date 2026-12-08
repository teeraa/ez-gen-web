import { Suspense } from "react";
import { TikTokCallback } from "@/components/marketplace/tiktok-callback";

export const metadata = { title: "Marketplace — เชื่อมต่อ TikTok" };

export default function TikTokConnectPage() {
  return (
    <Suspense fallback={<p role="status">กำลังเชื่อมต่อ TikTok…</p>}>
      <TikTokCallback />
    </Suspense>
  );
}
