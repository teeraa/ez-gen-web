"use client";
// Plays the episode's music track in step with the studio player: it sounds while the playhead is
// inside the music's span on the film (start … start + length), from the matching place in the song
// (its trimmed head skipped), and follows every seek.
import { useEffect, useRef } from "react";
import type { FilmClock } from "./film-clock";
import { attachAudio, syncAudio } from "./sync-audio";

/** How long the music sounds on the film: the song after its trimmed head, cut to its length. */
export function musicSpan(m: { seconds: number; trimIn?: number; length?: number }) {
  const rest = Math.max(0, m.seconds - (m.trimIn ?? 0));
  return m.length && m.length > 0 ? Math.min(rest, m.length) : rest;
}

/** The longest fade the server takes, in seconds. */
export const MUSIC_FADE_MAX = 10;

/** The fades of music that sounds for `play` seconds, as the export makes them (filmMusicFades): unset
 * ones are automatic, and fades longer than the music together are shortened in proportion. */
export function musicFades(m: { trimIn?: number; fadeIn?: number | null; fadeOut?: number | null }, play: number): { fadeIn: number; fadeOut: number } {
  const fadeIn = m.fadeIn ?? ((m.trimIn ?? 0) > 0 ? Math.min(0.5, play / 4) : 0);
  const fadeOut = m.fadeOut ?? Math.min(2, play / 4);
  const scale = fadeIn + fadeOut > play && play > 0 ? play / (fadeIn + fadeOut) : 1;
  return { fadeIn: fadeIn * scale, fadeOut: fadeOut * scale };
}

/** The music's level (0..1) `at` seconds after it starts. */
export function fadeLevel(at: number, play: number, fades: { fadeIn: number; fadeOut: number }): number {
  const up = fades.fadeIn > 0 ? at / fades.fadeIn : 1;
  const down = fades.fadeOut > 0 ? (play - at) / fades.fadeOut : 1;
  return Math.min(1, Math.max(0, Math.min(up, down)));
}

export function MusicPreview({ url, volume, start, trimIn, span, fades, playing, playhead, seekToken }: { url: string; volume: number; start: number; trimIn: number; /** How long it sounds on the film. */ span: number; fades: { fadeIn: number; fadeOut: number }; playing: boolean; playhead: FilmClock; seekToken: number }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const lastSeek = useRef(seekToken);
  const { fadeIn, fadeOut } = fades;
  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    const follow = (seeked: boolean) => {
      const offset = playhead.get() - start;
      // The playhead moves every frame while playing, so the fades are followed smoothly.
      a.volume = Math.min(1, Math.max(0, volume)) * fadeLevel(offset, span, { fadeIn, fadeOut });
      syncAudio(a, playing && offset >= 0 && offset < span ? trimIn + offset : null, seeked);
    };
    follow(lastSeek.current !== seekToken);
    lastSeek.current = seekToken;
    return playhead.subscribe(() => follow(false));
  }, [playing, playhead, start, trimIn, span, volume, fadeIn, fadeOut, seekToken, url]);
  // Keyed by the file path: a refreshed signed URL never restarts the music (see attachAudio).
  return (
    <audio key={url.split("?")[0]} preload="auto" hidden ref={(el) => {
      audio.current = el;
      if (el) attachAudio(el, url);
    }} />
  );
}
