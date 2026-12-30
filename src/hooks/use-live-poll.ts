"use client";
import { useEffect, useRef } from "react";
import { live, startLivePoll, type LiveTopic } from "@/lib/live";

/**
 * Keeps something up to date while `key` is set: loads when the server says one of the topics
 * changed, and asks every `everyMs` only while no events arrive. A new key starts over.
 */
export function useLivePoll(key: string | null, topics: LiveTopic, everyMs: number, load: (signal: AbortSignal) => Promise<unknown>) {
  const latest = useRef(load);
  useEffect(() => { latest.current = load; });
  useEffect(() => {
    if (!key) return;
    return startLivePoll({ load: (signal) => latest.current(signal), topics: [topics], everyMs, visible: () => document.visibilityState !== "hidden", live });
  }, [key, topics, everyMs]);
}
