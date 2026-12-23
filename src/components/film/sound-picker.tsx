"use client";
// Picks a sound from the sound library (Voice menu → เพลง / เอฟเฟกต์เสียง) to play under a shot.
// The list loads when opened; every row can be heard before it is chosen.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { LoaderCircle, Music, Pause, Play, Volume2, X } from "lucide-react";
import { voiceApi, formatVoiceDuration, type SoundGeneration, type SoundKind } from "@/lib/voice-api";
import s from "./sound-picker.module.css";

const KINDS: { id: SoundKind; label: string }[] = [{ id: "sfx", label: "เอฟเฟกต์เสียง" }, { id: "music", label: "เพลง" }];

export function SoundPicker({ chosen, onPick, onClose }: { chosen: string | null; onPick: (sound: SoundGeneration) => void; /** Omit where the surrounding dialog has its own close button. */ onClose?: () => void }) {
  const [kind, setKind] = useState<SoundKind>("sfx");
  const [items, setItems] = useState<SoundGeneration[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [playing, setPlaying] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const ctl = new AbortController();
    setLoading(true);
    setError("");
    voiceApi.sounds(kind, page, ctl.signal)
      .then((r) => { setItems((cur) => (page === 1 ? r.items : [...cur, ...r.items])); setTotal(r.total); })
      .catch((e: unknown) => { if (!ctl.signal.aborted) setError(e instanceof Error ? e.message : "โหลดคลังเสียงไม่สำเร็จ"); })
      .finally(() => { if (!ctl.signal.aborted) setLoading(false); });
    return () => ctl.abort();
  }, [kind, page]);

  useEffect(() => () => { audio.current?.pause(); }, []);

  const play = (item: SoundGeneration) => {
    if (playing === item.id) { audio.current?.pause(); setPlaying(null); return; }
    audio.current?.pause();
    const a = new Audio(item.audioUrl);
    a.onended = () => setPlaying(null);
    audio.current = a;
    setPlaying(item.id);
    void a.play().catch(() => setPlaying(null));
  };
  const switchKind = (k: SoundKind) => {
    if (k === kind) return;
    audio.current?.pause();
    setPlaying(null);
    setItems([]);
    setPage(1);
    setKind(k);
  };

  return (
    <div className={s.panel} role="dialog" aria-label="เลือกเสียงจากคลังเสียง" onKeyDown={(e) => { if (e.key === "Escape" && onClose) { e.stopPropagation(); onClose(); } }}>
      <div className={s.head}>
        <div className={s.tabs} role="tablist" aria-label="ชนิดเสียง">
          {KINDS.map((k) => <button key={k.id} type="button" role="tab" aria-selected={kind === k.id} onClick={() => switchKind(k.id)}>{k.label}</button>)}
        </div>
        {onClose && <button type="button" className={s.close} aria-label="ปิด" onClick={onClose}><X size={14} /></button>}
      </div>
      <div className={s.list} role="listbox" aria-label={KINDS.find((k) => k.id === kind)?.label}>
        {items.map((item) => (
          <div key={item.id} className={s.row} role="option" aria-selected={chosen === item.id}>
            <button type="button" className={s.play} aria-label={playing === item.id ? "หยุด" : "ฟังตัวอย่าง"} onClick={() => play(item)}>
              {playing === item.id ? <Pause size={13} /> : <Play size={13} />}
            </button>
            <span className={s.text} title={item.prompt}><b>{item.prompt || "ไม่มีชื่อ"}</b><small>{[item.genre, item.mood, formatVoiceDuration(item.duration)].filter(Boolean).join(" · ")}</small></span>
            <button type="button" className={s.pick} onClick={() => onPick(item)} disabled={chosen === item.id}>{chosen === item.id ? "ใช้อยู่" : "ใช้"}</button>
          </div>
        ))}
        {loading && <p className={s.note}><LoaderCircle size={13} className={s.spin} /> กำลังโหลด…</p>}
        {!loading && error && <p className={s.note} role="alert">{error}</p>}
        {!loading && !error && items.length === 0 && (
          <p className={s.note}>{kind === "sfx" ? <Volume2 size={13} /> : <Music size={13} />} ยังไม่มี{kind === "sfx" ? "เอฟเฟกต์เสียง" : "เพลง"}ในคลัง · <Link href="/studio/voice">ไปสร้างที่เมนูเสียง</Link></p>
        )}
        {!loading && items.length < total && <button type="button" className={s.more} onClick={() => setPage((p) => p + 1)}>โหลดเพิ่ม</button>}
      </div>
    </div>
  );
}
