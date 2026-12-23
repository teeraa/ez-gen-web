"use client";
// Volume of a library sound under a shot, in percent of the file's own level.
import { useState } from "react";
import x from "./film-work.module.css";

export function SoundVolume({ volume, disabled, onCommit }: { volume: number; disabled: boolean; /** Sent when the slider is released. */ onCommit: (percent: number) => void }) {
  const [percent, setPercent] = useState(Math.min(100, Math.round(volume * 100)));
  const commit = () => onCommit(percent);
  return (
    <label className={x.soundVol} title="ระดับเสียง · 100% = ความดังของไฟล์เดิม">
      <input type="range" min={0} max={100} step={5} aria-label="ระดับเสียงจากคลัง" aria-valuetext={`${percent}%`} disabled={disabled} value={percent}
        onChange={(e) => setPercent(Number(e.target.value))} onPointerUp={commit} onKeyUp={commit} onBlur={commit} />
      <output>{percent}%</output>
    </label>
  );
}
