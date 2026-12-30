/** The parts of EventSource used here, so tests can pass their own. */
export interface EventStream {
  readonly readyState: number;
  addEventListener(type: string, listener: () => void): void;
  close(): void;
}
export interface FilmWatchOptions {
  /** The episode changed on the server: load it again. */
  onChange: () => void;
  /** Whether events are arriving; poll at the normal rate while they are not. */
  onLive: (live: boolean) => void;
  open?: (url: string) => EventStream;
}
const CLOSED = 2;
const REOPEN_MS = 30000;

/**
 * Follows an episode's changes (GET film/episodes/:id/events). The browser reconnects by itself
 * when the server ends the stream; a refused stream is tried again after REOPEN_MS.
 */
export function watchFilmEpisode(projectId: string, options: FilmWatchOptions): () => void {
  const open = options.open ?? (typeof EventSource === "undefined" ? null : (url: string): EventStream => new EventSource(url));
  if (!open) return () => {};
  let stream: EventStream | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  const connect = () => {
    const current = open(`/api/proxy/film/episodes/${encodeURIComponent(projectId)}/events`);
    stream = current;
    // "ready", not "open": a proxy that holds the stream back would still report it as open.
    current.addEventListener("ready", () => { if (!stopped) options.onLive(true); });
    current.addEventListener("change", () => { if (!stopped) options.onChange(); });
    current.addEventListener("error", () => {
      if (stopped) return;
      options.onLive(false);
      if (current.readyState !== CLOSED) return;
      clearTimeout(timer);
      timer = setTimeout(connect, REOPEN_MS);
    });
  };
  connect();
  return () => {
    stopped = true;
    clearTimeout(timer);
    stream?.close();
    options.onLive(false);
  };
}
