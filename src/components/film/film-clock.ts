"use client";
// The studio playhead, kept outside React state. It moves every frame while the film plays; as state
// it re-rendered the whole studio 60 times a second and the picture stuttered. Whoever needs it on
// every frame (the red pin, the audio tracks) subscribes; text reads it in coarse steps (useClock).
import { useCallback, useSyncExternalStore } from "react";

export interface FilmClock {
  /** Seconds from the start of the film. */
  get: () => number;
  set: (t: number) => void;
  /** The player's own reports; ignored while the user holds the pin. */
  tick: (t: number) => void;
  /** The user holds (or lets go of) the pin. */
  hold: (on: boolean) => void;
  subscribe: (fn: () => void) => () => void;
}

export function createClock(): FilmClock {
  let now = 0;
  let held = false;
  const listeners = new Set<() => void>();
  const set = (t: number) => {
    if (t === now) return;
    now = t;
    listeners.forEach((fn) => fn());
  };
  return {
    get: () => now,
    set,
    tick: (t) => { if (!held) set(t); },
    hold: (on) => { held = on; },
    subscribe: (fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; },
  };
}

/** The playhead rounded down to `step` seconds; the component renders only when that changes. */
export function useClock(clock: FilmClock, step: number): number {
  const read = useCallback(() => Math.floor(clock.get() / step + 1e-6) * step, [clock, step]);
  return useSyncExternalStore(clock.subscribe, read, read);
}
