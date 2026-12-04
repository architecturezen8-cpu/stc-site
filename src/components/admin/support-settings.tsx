"use client";

import { useState } from "react";
import { LifeBuoy, Loader2, Save, Send } from "lucide-react";
import { useAdminAccess } from "@/components/admin/admin-access";
import { AdminEditGate } from "@/components/admin/edit-gate";

/* ────────────────────────────────────────────────────────────────────────
   v2.9.15.27 — SUPPORT & CONTACT — the owner's ask:
   "ewage details edit karanna option ekak admin eke settings section eke
   wenama section ekak widiyata danna."

   The WhatsApp / Call / Email lines shown by the Support section at the
   bottom of EVERY profile page (and the failure toast's number, title
   and message) now edit in THIS dedicated card — moved out of the Footer
   manager so the support details have exactly one home. Saves ride the
   same settings pipeline (PATCH /api/admin/settings) with the classic
   Save draft / Publish pair; publishing flips every profile's Support
   card on the next render.

   initial — the settings page's server-side draft read (the five keys).
   ──────────────────────────────────────────────────────────────────────── */

const SUPPORT_KEYS = [
  "supportWhatsappNumber",
  "supportCallNumber",
  "supportEmail",
  "supportToastTitle",
  "supportToastMessage",
] as const;

type SupportKey = (typeof SUPPORT_KEYS)[number];

type SupportDraft = Record<SupportKey, string>;

const DEFAULTS: SupportDraft = {
  supportWhatsappNumber: "+94 66 222 0173",
  supportCallNumber: "+94 66 222 0173",
  supportEmail: "admissions@stcmatale.lk",
  supportToastTitle: "Something went wrong?",
  supportToastMessage: "If it's an error, contact us — we'll help you sort it out.",
};

const input =
  "w-full rounded-xl border border-white/12 bg-white/[0.05] px-4 py-3 text-[13px] text-white outline-none transition-colors focus:border-[#ffd444]";

export function SupportSettings({
  initial,
}: {
  initial: Record<string, string>;
}) {
  const { canEdit } = useAdminAccess();
  const [data, setData] = useState<SupportDraft>(() => {
    const seeded = { ...DEFAULTS } as SupportDraft;
    for (const key of SUPPORT_KEYS) {
      const value = initial[key];
      if (typeof value === "string" && value.length > 0) seeded[key] = value;
    }
    return seeded;
  });
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState<{ ok: boolean; text: string } | null>(null);

  async function save(publish: boolean) {
    if (busy) return;
    setBusy(true);
    setFlash(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ data, publish }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "save failed");
      setFlash({
        ok: true,
        text: publish
          ? "Published — the Support section on every profile page now shows these details."
          : "Draft saved — publish to push the new details onto every profile page.",
      });
    } catch {
      setFlash({ ok: false, text: "Could not save the support details — try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminEditGate>
      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:p-7">
        <div className="flex items-center gap-2.5">
          <LifeBuoy size={16} className="text-[#ffd444]" />
          <h2 className="font-display text-xl font-semibold tracking-[-0.01em]">
            Support &amp; contact
          </h2>
        </div>
        <p className="mt-2 max-w-2xl text-[12.5px] leading-relaxed text-white/45">
          The WhatsApp, Call and Email lines shown by the Support section at
          the bottom of EVERY profile page (student, teacher, parent,
          principal, both studios) — plus the number and words the
          &ldquo;Something went wrong?&rdquo; failure toast uses. Leave a line
          empty to hide its button on the profile cards.
        </p>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <label className="block">
            <span className="mb-2 block text-[9px] font-semibold uppercase tracking-[0.18em] text-white/40">
              WhatsApp number
            </span>
            <input
              value={data.supportWhatsappNumber}
              onChange={(e) =>
                setData((d) => ({ ...d, supportWhatsappNumber: e.target.value }))
              }
              placeholder="+94 77 123 4567"
              className={input}
            />
            <span className="mt-1.5 block text-[10.5px] leading-relaxed text-white/35">
              Opens wa.me with a pre-typed help message — also the toast&apos;s number.
            </span>
          </label>

          <label className="block">
            <span className="mb-2 block text-[9px] font-semibold uppercase tracking-[0.18em] text-white/40">
              Call number
            </span>
            <input
              value={data.supportCallNumber}
              onChange={(e) =>
                setData((d) => ({ ...d, supportCallNumber: e.target.value }))
              }
              placeholder="+94 66 222 0173"
              className={input}
            />
            <span className="mt-1.5 block text-[10.5px] leading-relaxed text-white/35">
              The Call button dials this number (tel:).
            </span>
          </label>

          <label className="block sm:col-span-2">
            <span className="mb-2 block text-[9px] font-semibold uppercase tracking-[0.18em] text-white/40">
              Support email
            </span>
            <input
              value={data.supportEmail}
              onChange={(e) => setData((d) => ({ ...d, supportEmail: e.target.value }))}
              placeholder="office@stcmatale.lk"
              className={input}
            />
            <span className="mt-1.5 block text-[10.5px] leading-relaxed text-white/35">
              The Email button opens the visitor&apos;s mail app addressed here.
            </span>
          </label>

          <label className="block">
            <span className="mb-2 block text-[9px] font-semibold uppercase tracking-[0.18em] text-white/40">
              Failure toast title
            </span>
            <input
              value={data.supportToastTitle}
              onChange={(e) =>
                setData((d) => ({ ...d, supportToastTitle: e.target.value }))
              }
              placeholder="Something went wrong?"
              className={input}
            />
          </label>

          <label className="block">
            <span className="mb-2 block text-[9px] font-semibold uppercase tracking-[0.18em] text-white/40">
              Failure toast message
            </span>
            <input
              value={data.supportToastMessage}
              onChange={(e) =>
                setData((d) => ({ ...d, supportToastMessage: e.target.value }))
              }
              placeholder="If it's an error, contact us — we'll help you sort it out."
              className={input}
            />
          </label>
        </div>

        {flash && (
          <div
            className={`mt-4 flex items-center gap-2 rounded-xl px-4 py-3 text-[12px] ${
              flash.ok
                ? "bg-emerald-400/10 text-emerald-300"
                : "border border-red-500/30 bg-red-500/10 text-red-300"
            }`}
          >
            {flash.text}
          </div>
        )}

        {canEdit && (
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <button
              onClick={() => save(false)}
              disabled={busy}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-white/15 bg-white/[0.05] px-6 text-[12px] font-semibold text-white/80 transition-colors hover:border-white/30 hover:text-white disabled:opacity-50"
            >
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save draft
            </button>
            <button
              onClick={() => save(true)}
              disabled={busy}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#ffd444] px-6 text-[12px] font-semibold text-[#0b0b0a] disabled:opacity-50"
            >
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Publish
            </button>
          </div>
        )}
      </section>
    </AdminEditGate>
  );
}
