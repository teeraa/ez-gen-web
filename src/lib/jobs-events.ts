export const JOBS_CHANGED_EVENT = "ezgen:jobs-changed";

/** Tell the navbar's work list to look again now: something was just started or cancelled. */
export function notifyJobsChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(JOBS_CHANGED_EVENT));
}
