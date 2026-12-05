/**
 * v2.9.15.23 — SUPPORT BUS — the tiny module-level pub/sub that carries
 * "something just failed" events from any failing surface (the shared
 * upload engine, the admin media picker, window-level error handlers) to
 * the Windows-11-style support toast (src/components/support/support-toast.tsx).
 *
 * Deliberately dependency-free: no React, no window access at module scope
 * (every function guards `typeof window`), so server code and client code
 * can both import it safely. The built-in throttle — ONE simple last-fire
 * timestamp — collapses error storms (a slow network can fire the upload
 * engine AND the media picker within the same second) into a single toast
 * per 25-second window, so the user never sees a wall of notifications.
 */

/** e.g. "image upload failed" — rides the toast's WhatsApp prefill. */
export type SupportIssueContext = string;

type SupportIssueListener = (context?: SupportIssueContext) => void;

const listeners = new Set<SupportIssueListener>();

/** Auto notifications inside this window after the last fire are suppressed. */
const THROTTLE_MS = 25_000;
let lastFireAt = 0;

/**
 * Announce a support-worthy failure. Fire-and-forget: with no subscribers
 * mounted (public pages) this is a cheap no-op. The 25 s throttle keeps
 * error storms (retry loops, cascading rejections) at one toast.
 */
export function notifySupportIssue(context?: SupportIssueContext): void {
  if (typeof window === "undefined") return;
  const now = Date.now();
  if (now - lastFireAt < THROTTLE_MS) return; // storm suppression
  lastFireAt = now;
  for (const listener of listeners) {
    try {
      listener(context);
    } catch {
      /* a broken subscriber must never break the announcer */
    }
  }
}

/**
 * Subscribe to support-issue events. Returns the unsubscribe function.
 * The support toast uses this; each mounted stack subscribes exactly once.
 */
export function subscribeSupportIssue(
  fn: SupportIssueListener,
): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
