"use client";

/**
 * v2.9.15.27 — SUPPORT FAILURE TOAST — the owner's ask:
 * "image upload fail / bug ekak nisa action ekak fail weddi Windows 11
 * notification wage bottom-right eken slide-in wena 'Something went wrong?
 * If it's an error, contact us' eka, WhatsApp number ekath message icon
 * ekath ekka — icon eka click kalama WhatsApp eke message eka pre-typed
 * washin open wennawa".
 *
 * v2.9.15.27 changes:
 *   · The persistent bottom-right "Contact support" pill is GONE (owner:
 *     "whatsapp contact karana button eka hama welema show enna right
 *     bottom eke show wenna danna epa. eka ain karanna") — its job moved
 *     into the Support section at the bottom of every profile page
 *     (profile-support-section.tsx: WhatsApp / Call / Email).
 *   · Settings + links + the WhatsApp glyph now live in the shared,
 *     server-safe src/lib/support.ts + whatsapp-glyph.tsx, so the toast
 *     and the profile Support cards read the exact same admin-managed
 *     numbers (Settings → Support & contact).
 *
 * The toast itself: a fixed bottom-right Win11-acrylic stack (max 3
 * cards, 12 s auto-dismiss, 25 s bus storm throttle) fed by
 * src/lib/support-bus.ts; also listens for unhandled rejections / real
 * JS errors while mounted. No framer-motion, no sonner — the slide-in
 * is a plain CSS animation (globals.css, "SUPPORT TOAST" section).
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import {
  notifySupportIssue,
  subscribeSupportIssue,
} from "@/lib/support-bus";
import {
  buildToastPrefill,
  buildWhatsAppLink,
  ensureSupportSettings,
  toSupportSettings,
  type SupportSettings,
} from "@/lib/support";
import { WhatsAppGlyph } from "@/components/support/whatsapp-glyph";

/* ── SupportToast — the Win11-style bottom-right stack ────────────────── */

const MAX_TOASTS = 3;
const AUTO_DISMISS_MS = 12_000;
const EXIT_MS = 180;

type SupportToastEntry = {
  id: number;
  context: string;
  exiting: boolean;
};

/* Window-level failure listeners are installed while at least ONE
   <SupportToast /> is mounted (ref-counted so parallel stacks can never
   double-install). Resource-load errors (a broken <img>/<script>) carry
   no `error` value on the event — those stay silent, or every missing
   thumbnail would nag the user; real JS errors and unhandled promise
   rejections announce the toast (the bus throttle absorbs storms). */
let failureListenerCount = 0;

function onUnhandledRejection(): void {
  notifySupportIssue("unexpected error");
}

function onWindowError(event: ErrorEvent): void {
  if (event.error) notifySupportIssue("unexpected error");
}

function acquireGlobalFailureListeners(): void {
  if (typeof window === "undefined") return;
  if (failureListenerCount++ === 0) {
    window.addEventListener("unhandledrejection", onUnhandledRejection);
    window.addEventListener("error", onWindowError);
  }
}

function releaseGlobalFailureListeners(): void {
  if (typeof window === "undefined") return;
  failureListenerCount = Math.max(0, failureListenerCount - 1);
  if (failureListenerCount === 0) {
    window.removeEventListener("unhandledrejection", onUnhandledRejection);
    window.removeEventListener("error", onWindowError);
  }
}

export function SupportToast() {
  /* Empty list on the server — the stack only ever renders client-side. */
  const [toasts, setToasts] = useState<SupportToastEntry[]>([]);
  const [settings, setSettings] = useState<SupportSettings | null>(null);
  const timersRef = useRef<Map<number, number>>(new Map());
  const nextIdRef = useRef(0);

  const beginExit = useCallback((id: number) => {
    setToasts((list) =>
      list.map((toast) => (toast.id === id ? { ...toast, exiting: true } : toast)),
    );
    const removeTimer = window.setTimeout(() => {
      setToasts((list) => list.filter((toast) => toast.id !== id));
    }, EXIT_MS);
    timersRef.current.set(id, removeTimer);
  }, []);

  const dismiss = useCallback(
    (id: number) => {
      const pending = timersRef.current.get(id);
      if (pending != null) {
        window.clearTimeout(pending);
        timersRef.current.delete(id);
      }
      beginExit(id);
    },
    [beginExit],
  );

  useEffect(() => {
    const unsubscribe = subscribeSupportIssue((context) => {
      const id = ++nextIdRef.current;
      /* Settings load lazily on the FIRST toast — one fetch per SPA
         session (module-level cache inside src/lib/support.ts). */
      void ensureSupportSettings()
        .then((resolved) => setSettings(resolved))
        .catch(() => undefined);
      setToasts((list) => {
        const next = [...list, { id, context: context ?? "", exiting: false }];
        /* Hard cap at 3 — the oldest toast drops off the stack. */
        return next.length > MAX_TOASTS ? next.slice(next.length - MAX_TOASTS) : next;
      });
      const dismissTimer = window.setTimeout(() => beginExit(id), AUTO_DISMISS_MS);
      timersRef.current.set(id, dismissTimer);
    });
    return unsubscribe;
  }, [beginExit]);

  /* Clear every pending timer when the stack unmounts. */
  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((handle) => window.clearTimeout(handle));
      timers.clear();
    };
  }, []);

  /* One-time (per mounted stack) window failure listeners. */
  useEffect(() => {
    acquireGlobalFailureListeners();
    return () => releaseGlobalFailureListeners();
  }, []);

  const resolved = settings ?? toSupportSettings(null);
  const digits = resolved.digits;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-5 right-4 z-[8600] flex flex-col gap-2.5 sm:right-6"
    >
      {toasts.map((toast) => {
        const waLink = digits
          ? buildWhatsAppLink(digits, buildToastPrefill(toast.context))
          : null;
        return (
          <div
            key={toast.id}
            role="status"
            className={`support-toast-item pointer-events-auto w-[min(92vw,360px)] rounded-xl border border-white/10 bg-[#1b1d21]/85 p-3.5 shadow-[0_8px_32px_rgba(0,0,0,0.45)] backdrop-blur-2xl${
              toast.exiting ? " support-toast-out" : ""
            }`}
          >
            <div className="flex items-start gap-3">
              {/* The message-icon tile ITSELF opens WhatsApp (owner ask). */}
              <a
                href={waLink ?? undefined}
                target="_blank"
                rel="noreferrer"
                aria-label="Message us on WhatsApp"
                className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-emerald-500/15 text-emerald-300 ${
                  waLink ? "transition-colors hover:bg-emerald-500/30" : "pointer-events-none"
                }`}
              >
                <WhatsAppGlyph size={20} />
              </a>
              <div className="min-w-0 flex-1 pt-0.5">
                <p className="text-[13px] font-semibold text-white">{resolved.title}</p>
                <p className="mt-0.5 text-[12px] leading-snug text-white/60">
                  {resolved.message}
                </p>
              </div>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="Dismiss"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-white/50 transition-colors hover:bg-white/10 hover:text-white"
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>
            {waLink ? (
              <div className="mt-3">
                <a
                  href={waLink}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-9 items-center gap-2 rounded-full bg-emerald-600 px-4 text-[12px] font-semibold text-white transition-colors hover:bg-emerald-500"
                >
                  <WhatsAppGlyph size={14} />
                  {resolved.displayNumber}
                </a>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
