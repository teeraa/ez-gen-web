/** What a page can follow; the API's user_event_repository.go lists the tables behind each. */
export type LiveTopic = "film" | "video" | "director" | "story" | "editor" | "marketplace" | "points";

/** The parts of EventSource used here, so tests can pass their own. */
export interface LiveStream {
  readonly readyState: number;
  addEventListener(type: string, listener: (event: { data?: string }) => void): void;
  close(): void;
}
export interface LiveOptions {
  open: (() => LiveStream) | null;
  /** Calls back whenever the page is shown or hidden; returns the current state. */
  visible: { now: () => boolean; watch: (fn: () => void) => void };
}
const CLOSED = 2;
const REOPEN_MS = 30000;

/** While events arrive, asking is only a safety net. */
export const LIVE_BACKUP_MS = 60000;

/**
 * One stream per tab for everything the studio shows (GET /events), open while someone listens and
 * the tab is visible. Listeners hear the topics they asked for; after a gap in the stream every
 * listener is called, as anything may have changed.
 */
export function createLive({ open, visible }: LiveOptions) {
  const listeners = new Set<{ topics: readonly LiveTopic[] | null; fn: () => void }>();
  const watchers = new Set<() => void>();
  let stream: LiveStream | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let live = false;
  let fresh = false;
  let watching = false;

  const setLive = (next: boolean) => {
    if (live === next) return;
    live = next;
    for (const fn of [...watchers]) fn();
  };
  const tell = (topics: string[]) => {
    for (const l of [...listeners]) if (!topics.length || !l.topics || l.topics.some((t) => topics.includes(t))) l.fn();
  };
  const stop = () => {
    clearTimeout(timer);
    timer = undefined;
    stream?.close();
    stream = null;
    setLive(false);
  };
  const connect = () => {
    if (!open) return;
    const current = stream = open();
    fresh = true;
    // "ready", not "open": a proxy that holds the stream back would still report it as open.
    current.addEventListener("ready", () => {
      if (stream !== current) return;
      setLive(true);
      // The server compares versions when the browser reconnects by itself, not on a new stream.
      if (fresh) { fresh = false; tell([]); }
    });
    current.addEventListener("change", (event) => {
      if (stream !== current) return;
      let topics: unknown;
      try { topics = (JSON.parse(event.data ?? "") as { topics?: unknown }).topics; } catch { /* treated as "anything" */ }
      tell(Array.isArray(topics) ? topics.filter((t): t is string => typeof t === "string") : []);
    });
    current.addEventListener("error", () => {
      if (stream !== current) return;
      setLive(false);
      if (current.readyState !== CLOSED) return; // the browser is reconnecting
      stream = null;
      clearTimeout(timer);
      timer = setTimeout(() => { timer = undefined; update(); }, REOPEN_MS);
    });
  };
  const update = () => {
    if (!listeners.size || !visible.now()) stop();
    else if (!stream && timer === undefined) connect();
  };

  return {
    isLive: () => live,
    /** Calls fn when one of the topics changed (null: any topic). */
    listen(topics: readonly LiveTopic[] | null, fn: () => void): () => void {
      if (!watching) { watching = true; visible.watch(update); }
      const entry = { topics, fn };
      listeners.add(entry);
      update();
      return () => { listeners.delete(entry); update(); };
    },
    /** Calls fn when isLive changes. */
    watch(fn: () => void): () => void {
      watchers.add(fn);
      return () => { watchers.delete(fn); };
    },
  };
}

export interface LivePollOptions {
  /** Loads once; a rejection is ignored here, report it inside. */
  load: (signal: AbortSignal) => Promise<unknown>;
  topics: readonly LiveTopic[] | null;
  /** How often to ask while no events arrive. */
  everyMs: number;
  visible: () => boolean;
  live: Pick<ReturnType<typeof createLive>, "isLive" | "listen" | "watch">;
}

/** Loads on every event, and on a timer: slowly while events arrive, every everyMs when not. */
export function startLivePoll({ load, topics, everyMs, visible, live }: LivePollOptions): () => void {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let busy = false;
  let again = false;
  const arm = () => {
    clearTimeout(timer);
    if (!controller.signal.aborted && !busy) timer = setTimeout(() => { if (visible()) void run(); else arm(); }, live.isLive() ? Math.max(everyMs, LIVE_BACKUP_MS) : everyMs);
  };
  const run = async () => {
    if (controller.signal.aborted) return;
    if (busy) { again = true; return; }
    busy = true;
    clearTimeout(timer);
    try { await load(controller.signal); } catch { /* the next round tries again */ }
    busy = false;
    if (again) { again = false; void run(); } else arm();
  };
  const unwatch = live.watch(arm);
  const unlisten = live.listen(topics, () => { void run(); });
  arm();
  return () => {
    controller.abort();
    clearTimeout(timer);
    unwatch();
    unlisten();
  };
}

export const live = createLive({
  open: typeof EventSource === "undefined" ? null : () => new EventSource("/api/proxy/events") as LiveStream,
  visible: {
    now: () => typeof document === "undefined" || document.visibilityState !== "hidden",
    watch: (fn) => { if (typeof document !== "undefined") document.addEventListener("visibilitychange", fn); },
  },
});
