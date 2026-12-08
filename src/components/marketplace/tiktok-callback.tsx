"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import w from "@/components/workbench/workbench.module.css";
import m from "./marketplace.module.css";
import { TIKTOK_RETURN_KEY, failText, marketplaceApi } from "@/lib/marketplace-api";

/** Only paths inside the studio are followed back, never a full URL. */
function returnPath(): string {
  try {
    const saved = sessionStorage.getItem(TIKTOK_RETURN_KEY);
    sessionStorage.removeItem(TIKTOK_RETURN_KEY);
    if (saved && saved.startsWith("/studio/") && !saved.startsWith("//")) return saved;
  } catch { /* storage unavailable */ }
  return "/studio/marketplace";
}

/** TikTok's redirect lands here with ?code&state (or ?error); the API finishes the connection. */
export function TikTokCallback() {
  const params = useSearchParams();
  const router = useRouter();
  const sent = useRef(false);
  const [result, setResult] = useState<{ ok: true; name: string; back: string } | { ok: false; message: string; back: string } | null>(null);

  useEffect(() => {
    if (sent.current) return; // the code works once; strict mode runs effects twice
    sent.current = true;
    const back = returnPath();
    const code = params.get("code");
    const state = params.get("state");
    const denied = params.get("error");
    if (denied || !code || !state) {
      // Deferred so the result is not set synchronously inside the effect.
      queueMicrotask(() => setResult({ ok: false, back, message: denied === "access_denied" ? "คุณยกเลิกการอนุญาตบน TikTok บัญชียังไม่ได้เชื่อมต่อ" : "TikTok ไม่ได้ส่งรหัสยืนยันกลับมา กรุณากดเชื่อมต่อใหม่" }));
      return;
    }
    marketplaceApi.tiktokCallback(code, state).then(
      (account) => {
        setResult({ ok: true, back, name: account.displayName || "บัญชี TikTok" });
        window.setTimeout(() => router.replace(back), 1200);
      },
      (e) => setResult({ ok: false, back, message: failText(e) }),
    );
  }, [params, router]);

  return (
    <section className={w.panel} aria-live="polite" style={{ maxWidth: 520, margin: "48px auto" }}>
      <h2>เชื่อมต่อ TikTok</h2>
      {!result && <p className={m.tiktokLine}><Loader2 className={m.spin} aria-hidden />กำลังยืนยันกับ TikTok…</p>}
      {result?.ok && <p className={m.tiktokLine}><CheckCircle2 className={m.up} aria-hidden />เชื่อมต่อ {result.name} แล้ว กำลังพากลับ…</p>}
      {result && !result.ok && (
        <>
          <p className={m.tiktokLine}><XCircle className={m.down} aria-hidden />{result.message}</p>
          <Link className={w.secondary} href={result.back}>กลับไปหน้าเดิม</Link>
        </>
      )}
    </section>
  );
}
