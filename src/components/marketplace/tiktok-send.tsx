"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Link2, Link2Off, Loader2, RotateCw, Send, XCircle } from "lucide-react";
import w from "@/components/workbench/workbench.module.css";
import m from "./marketplace.module.css";
import { TIKTOK_RETURN_KEY, failText, marketplaceApi, type Content, type TikTokAccount, type TikTokPost } from "@/lib/marketplace-api";
import { TikTokDirect } from "./tiktok-direct";

const POLL_MS = 4000;
const POLL_LIMIT = 60; // about 4 minutes

/**
 * Sends a finished promo clip to TikTok: a direct post (video.publish) with the metadata the creator
 * sets here, or a draft to the TikTok inbox (video.upload) that the creator finishes in the app.
 */
export function TikTokSend({ content, caption, affiliate, notify }: { content: Content | undefined; caption: string; affiliate: boolean; notify: (text: string) => void }) {
  const [account, setAccount] = useState<TikTokAccount | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [post, setPost] = useState<TikTokPost | null>(null);
  const [busy, setBusy] = useState<"" | "connect" | "disconnect" | "send">("");
  const [mode, setMode] = useState<"direct" | "inbox">("direct");
  const polls = useRef(0);

  const clipReady = content?.clip?.status === "succeeded" && !!content.clip.videoUrl;

  useEffect(() => {
    const ctrl = new AbortController();
    marketplaceApi.tiktokAccount(ctrl.signal).then(setAccount, (e) => { if (!ctrl.signal.aborted) { setLoadFailed(true); void e; } });
    return () => ctrl.abort();
  }, []);

  // The latest send of the chosen clip, so coming back to the page shows where it got to.
  useEffect(() => {
    if (!content || !account?.connected) return;
    const ctrl = new AbortController();
    marketplaceApi.tiktokPosts(content.id, ctrl.signal).then((items) => setPost(items[0] ?? null), () => { if (!ctrl.signal.aborted) setPost(null); });
    return () => { ctrl.abort(); setPost(null); };
  }, [content, account?.connected]);

  const sending = post?.state === "sending";
  const poll = useCallback(async (id: string, signal: AbortSignal) => {
    try {
      const next = await marketplaceApi.tiktokPost(id, signal);
      setPost(next);
    } catch { /* keep the last known state; the next poll retries */ }
  }, []);
  useEffect(() => {
    if (!sending || !post) return;
    polls.current = 0;
    const ctrl = new AbortController();
    const timer = window.setInterval(() => {
      polls.current += 1;
      if (polls.current > POLL_LIMIT) { window.clearInterval(timer); return; }
      void poll(post.id, ctrl.signal);
    }, POLL_MS);
    return () => { window.clearInterval(timer); ctrl.abort(); };
  }, [sending, post?.id, poll]); // eslint-disable-line react-hooks/exhaustive-deps

  const connect = async () => {
    setBusy("connect");
    try {
      const { url } = await marketplaceApi.tiktokConnect();
      try { sessionStorage.setItem(TIKTOK_RETURN_KEY, window.location.pathname + window.location.search); } catch { /* storage unavailable */ }
      window.location.assign(url);
    } catch (e) {
      notify(failText(e));
      setBusy("");
    }
  };
  const disconnect = async () => {
    if (!window.confirm("ยกเลิกการเชื่อมต่อบัญชี TikTok? คลิปที่ส่งไปแล้วยังอยู่ในแอป TikTok")) return;
    setBusy("disconnect");
    try {
      await marketplaceApi.tiktokDisconnect();
      setAccount((a) => (a ? { ...a, connected: false, displayName: undefined, avatarUrl: undefined, scopes: [], canDraft: false, canDirect: false, needsReconnect: false } : a));
      setPost(null);
      notify("ยกเลิกการเชื่อมต่อ TikTok แล้ว");
    } catch (e) {
      notify(failText(e));
    } finally {
      setBusy("");
    }
  };
  const send = async () => {
    if (!content) return;
    setBusy("send");
    try {
      setPost(await marketplaceApi.tiktokSend(content.id));
    } catch (e) {
      notify(failText(e));
    } finally {
      setBusy("");
    }
  };

  if (loadFailed) return null;
  if (!account) return <div className={m.tiktok}><p className={m.tiktokLine}><Loader2 className={m.spin} aria-hidden />กำลังโหลดการเชื่อมต่อ TikTok…</p></div>;
  if (!account.configured) return null;

  const mustReconnect = account.connected && (account.needsReconnect || (!account.canDraft && !account.canDirect));
  const direct = mode === "direct";
  const modeAllowed = direct ? account.canDirect : account.canDraft;

  return (
    <div className={m.tiktok} aria-label="ส่งเข้า TikTok">
      <div className={m.tiktokHead}>
        <b>ส่งคลิปเข้า TikTok</b>
        {account.connected && (
          <span className={m.tiktokWho}>
            {/* eslint-disable-next-line @next/next/no-img-element -- TikTok CDN avatar, tiny and external */}
            {account.avatarUrl && <img src={account.avatarUrl} alt="" width={24} height={24} referrerPolicy="no-referrer" />}
            {account.displayName || "บัญชี TikTok"}
            <button type="button" className={w.ghost} disabled={busy !== ""} onClick={() => void disconnect()}><Link2Off aria-hidden />ยกเลิกการเชื่อมต่อ</button>
          </span>
        )}
      </div>

      {!account.connected || mustReconnect ? (
        <>
          <p className={m.tiktokHint}>
            {mustReconnect
              ? account.needsReconnect ? "สิทธิ์เข้าถึง TikTok หมดอายุแล้ว เชื่อมต่อใหม่เพื่อส่งคลิปต่อ" : "บัญชีนี้ไม่ได้อนุญาตให้อัปโหลดวิดีโอ เชื่อมต่อใหม่แล้วเปิดสิทธิ์อัปโหลด"
              : "เชื่อมต่อบัญชี TikTok ครั้งเดียว แล้วส่งคลิปที่สร้างเสร็จเข้าแอปได้เลย ไม่ต้องดาวน์โหลด"}
          </p>
          <button type="button" className={w.secondary} disabled={busy !== ""} onClick={() => void connect()}>
            {busy === "connect" ? <Loader2 className={m.spin} aria-hidden /> : <Link2 aria-hidden />}{mustReconnect ? "เชื่อมต่อใหม่" : "เชื่อมต่อ TikTok"}
          </button>
        </>
      ) : (
        <>
          <div className={w.chips} role="group" aria-label="วิธีส่ง">
            <button type="button" aria-pressed={direct} onClick={() => setMode("direct")}>โพสต์ตรง</button>
            <button type="button" aria-pressed={!direct} onClick={() => setMode("inbox")}>ส่งเป็นแบบร่าง</button>
          </div>
          {!modeAllowed ? (
            <>
              <p className={m.tiktokHint}>{direct ? "บัญชีนี้ยังไม่ได้อนุญาตให้โพสต์ตรง เชื่อมต่อใหม่แล้วเปิดสิทธิ์โพสต์" : "บัญชีนี้ยังไม่ได้อนุญาตให้ส่งแบบร่าง เชื่อมต่อใหม่แล้วเปิดสิทธิ์อัปโหลด"}</p>
              <button type="button" className={w.secondary} disabled={busy !== ""} onClick={() => void connect()}>
                {busy === "connect" ? <Loader2 className={m.spin} aria-hidden /> : <Link2 aria-hidden />}เชื่อมต่อใหม่
              </button>
            </>
          ) : !content ? <p className={m.tiktokHint}>เลือกคอนเทนต์ที่ใช้โพสต์ด้านบนก่อน</p>
            : !content.clip ? <p className={m.tiktokHint}>คอนเทนต์นี้ไม่ใช่คลิปที่สร้างในระบบ ส่งเข้า TikTok ไม่ได้</p>
            : !clipReady ? <p className={m.tiktokHint}>คลิปนี้ยังสร้างไม่เสร็จ รอให้เสร็จก่อนส่ง</p>
            : (
              <>
                {post && <TikTokStatus post={post} />}
                {direct ? (
                  sending ? null : <TikTokDirect key={content.id} content={content} defaultTitle={caption} affiliate={affiliate} busy={busy !== ""} onPost={setPost} notify={notify} />
                ) : (
                  <>
                    <button type="button" className={w.secondary} disabled={busy !== "" || sending} onClick={() => void send()}>
                      {busy === "send" || sending ? <Loader2 className={m.spin} aria-hidden /> : post?.state === "failed" ? <RotateCw aria-hidden /> : <Send aria-hidden />}
                      {sending ? "กำลังส่ง…" : post?.state === "failed" ? "ส่งอีกครั้ง" : post ? "ส่งคลิปนี้อีกครั้ง" : "ส่งเข้า TikTok"}
                    </button>
                    <p className={m.tiktokHint}>TikTok ไม่รับแคปชันและตะกร้าผ่านช่องทางนี้ คลิปจะไปอยู่ในกล่องจดหมาย › การแจ้งเตือนของระบบ ในแอป TikTok คัดลอกแคปชันไว้ก่อน แล้วไปแก้ ปักตะกร้า และกดโพสต์ในแอป</p>
                  </>
                )}
              </>
            )}
        </>
      )}
    </div>
  );
}

function TikTokStatus({ post }: { post: TikTokPost }) {
  switch (post.state) {
    case "sending":
      return <p className={m.tiktokLine}><Loader2 className={m.spin} aria-hidden />{post.mode === "direct" ? "กำลังโพสต์ลง TikTok…" : "กำลังส่งคลิปเข้า TikTok…"}</p>;
    case "inbox":
      return <p className={m.tiktokLine}><CheckCircle2 className={m.up} aria-hidden />คลิปอยู่ในกล่องจดหมาย TikTok แล้ว เปิดแอป TikTok แตะการแจ้งเตือน แล้วทำต่อให้เสร็จ</p>;
    case "posted":
      return <p className={m.tiktokLine}><CheckCircle2 className={m.up} aria-hidden />โพสต์บน TikTok แล้ว อาจใช้เวลาสักครู่กว่าจะขึ้นในโปรไฟล์ อย่าลืมบันทึกการโพสต์ด้านล่าง</p>;
    default:
      return <p className={m.tiktokLine}><XCircle className={m.down} aria-hidden />ส่งไม่สำเร็จ{post.failReason ? ` (${post.failReason})` : ""}</p>;
  }
}
