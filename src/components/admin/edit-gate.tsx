"use client";

import type { ReactNode } from "react";
import { Lock } from "lucide-react";
import { useAdminAccess } from "@/components/admin/admin-access";

/**
 * v2.9.15.21 — FULL READ-ONLY STATE FOR SETTINGS-STYLE SECTIONS
 * (the owner: "viewer dunnama e sections wala editable fields saha
 * samouran section ekama readonly state ekata watenna one. clickable nathuwa").
 *
 * v2.9.12.1 hid the save/action controls for viewers, but the editable
 * FIELDS themselves still rendered as live inputs — a viewer could type
 * into every box and only got 403 toasts at save time. This gate wraps a
 * whole section: with edit access it is invisible; without it the children
 * mount inside a disabled <fieldset>, so every input, textarea, select,
 * switch and button inside is NATIVELY non-interactive — no clicks, no
 * typing, no focus — and the [data-readonly-shield] rule in globals.css
 * greys them all out. <a> links are not form controls, so a viewer can
 * still navigate (e.g. Settings → Logos & Crests).
 *
 * Deployed in: Settings form, Navigation, Footer, Preloaders, Customize
 * form (extra fields). The server-side 403 guards from v2.9.15.20 remain
 * the source of truth — this gate only makes the UI agree with them.
 */
export function AdminEditGate({ children }: { children: ReactNode }) {
  const { canEdit } = useAdminAccess();
  if (canEdit) return <>{children}</>;
  return (
    <fieldset
      disabled
      aria-disabled="true"
      data-readonly-shield="on"
      className="m-0 min-w-0 border-0 p-0"
    >
      <div className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/55">
        <Lock size={11} className="shrink-0" />
        Read-only access — editing is locked
      </div>
      {children}
    </fieldset>
  );
}
