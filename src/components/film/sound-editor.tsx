"use client";
// Settings of one library sound on the film: the same row as the music, and the library to swap the file.
import { useState } from "react";
import type { FilmSound } from "@/lib/film-api";
import type { MusicPatch } from "./film-timeline";
import { MusicBar } from "./music-bar";
import { SoundPicker } from "./sound-picker";
import x from "./film-work.module.css";

export function SoundEditor({ sound, total, busy, onPatch, onReplace, onRemove }: {
  sound: FilmSound; total: number; busy: boolean;
  onPatch: (patch: MusicPatch & { volume?: number }) => void; onReplace: (soundId: string, name: string) => void; onRemove: () => void;
}) {
  // The volume while the slider moves; saved when it is released.
  const [volume, setVolume] = useState<number | null>(null);
  const [replacing, setReplacing] = useState(false);
  return (
    <div className={x.soundEdit}>
      <MusicBar noun="เสียง" music={sound} volume={volume ?? sound.volume} total={total} busy={busy}
        onVolume={setVolume} onVolumeDone={() => { if (volume !== null && volume !== sound.volume) onPatch({ volume }); setVolume(null); }}
        onPatch={onPatch} onReplace={() => setReplacing((on) => !on)} onRemove={onRemove} />
      {replacing && <SoundPicker chosen={sound.soundId} onClose={() => setReplacing(false)} onPick={(p) => { setReplacing(false); onReplace(p.id, p.prompt); }} />}
    </div>
  );
}
