/**
 * v2.9.15.27 — SUPPORT CONTACT SHARED LIB — the ONE source of truth for
 * every support-contact surface (the Win11-style failure toast and the
 * Support section at the bottom of every profile page).
 *
 * Lives OUTSIDE the "use client" toast module on purpose: the profile
 * Support section is a SERVER component, and a server component cannot
 * call plain functions out of a client module. Both sides import from
 * here, so the toast, the profile cards and the admin editor all share
 * the exact same numbers, normalization and wa.me prefill.
 *
 * Admin-editable keys (Settings → Support & contact):
 *   supportWhatsappNumber  — WhatsApp line (wa.me)
 *   supportCallNumber      — phone line (tel:)
 *   supportEmail           — mail line (mailto:)
 *   supportToastTitle      — the failure toast's bold line
 *   supportToastMessage    — the failure toast's body line
 */

export const SUPPORT_DEFAULTS = {
  whatsapp: "+94 66 222 0173",
  call: "+94 66 222 0173",
  email: "admissions@stcmatale.lk",
  toastTitle: "Something went wrong?",
  toastMessage: "If it's an error, contact us — we'll help you sort it out.",
};

export type SupportSettings = {
  /** wa.me digits ("" → WhatsApp actions hidden, message shown only). */
  digits: string;
  /** The raw admin value — the toast button's label. */
  displayNumber: string;
  /** tel: href built from the call line ("" → Call option hidden). */
  callHref: string;
  /** The call line's display value ("" → Call option hidden). */
  callDisplay: string;
  /** mailto: href built from the email line ("" → Email option hidden). */
  emailHref: string;
  /** The email line's display value ("" → Email option hidden). */
  emailDisplay: string;
  title: string;
  message: string;
};

/**
 * WhatsApp number normalizer: strip every non-digit (which also drops a
 * leading "+"), then a local "0"-prefixed 10-digit number gains the "94"
 * country code. Empty/invalid → "" (callers hide the WhatsApp actions).
 */
export function normalizeWhatsappDigits(raw: string): string {
  const digits = (raw || "").replace(/\D+/g, "");
  if (!digits) return "";
  if (digits.startsWith("0") && digits.length === 10) return `94${digits}`;
  return digits;
}

/** tel: href — keeps a leading + for international diallers, digits only. */
function telHref(raw: string): string {
  const cleaned = (raw || "").replace(/[^0-9+]/g, "");
  return cleaned ? `tel:${cleaned}` : "";
}

function firstSettingString(
  blob: Record<string, unknown> | null,
  key: string,
  fallback: string,
): string {
  const value = blob?.[key];
  return typeof value === "string" && value.trim().length > 0 ? value : fallback;
}

/** Map the settings blob (defaults spread included) onto SupportSettings. */
export function toSupportSettings(
  blob: Record<string, unknown> | null,
): SupportSettings {
  const displayNumber = firstSettingString(
    blob,
    "supportWhatsappNumber",
    SUPPORT_DEFAULTS.whatsapp,
  );
  const callDisplay = firstSettingString(
    blob,
    "supportCallNumber",
    SUPPORT_DEFAULTS.call,
  );
  const emailDisplay = firstSettingString(
    blob,
    "supportEmail",
    SUPPORT_DEFAULTS.email,
  );
  return {
    displayNumber,
    digits: normalizeWhatsappDigits(displayNumber),
    callDisplay,
    callHref: telHref(callDisplay),
    emailDisplay,
    emailHref: emailDisplay ? `mailto:${emailDisplay.trim()}` : "",
    title: firstSettingString(blob, "supportToastTitle", SUPPORT_DEFAULTS.toastTitle),
    message: firstSettingString(
      blob,
      "supportToastMessage",
      SUPPORT_DEFAULTS.toastMessage,
    ),
  };
}

/** wa.me link with the pre-typed message; null when the number is unusable. */
export function buildWhatsAppLink(digits: string, message: string): string | null {
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/* ── Lazy client-side read of the support settings ────────────────────── */

let supportSettingsCache: SupportSettings | null = null;
let supportSettingsFetch: Promise<SupportSettings> | null = null;

/**
 * Lazy read of the admin-managed support settings. First caller fetches
 * GET /api/site-settings; everyone after that rides the cache. A failed
 * fetch resolves to the DEFAULTS without caching, so a transient network
 * hiccup can retry on the next surface that asks.
 */
export function ensureSupportSettings(): Promise<SupportSettings> {
  if (supportSettingsCache) return Promise.resolve(supportSettingsCache);
  if (typeof window === "undefined") return Promise.resolve(toSupportSettings(null));
  if (!supportSettingsFetch) {
    supportSettingsFetch = (async () => {
      try {
        const res = await fetch("/api/site-settings", { cache: "no-store" });
        if (!res.ok) throw new Error(`site-settings answered ${res.status}`);
        const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
        const settings = toSupportSettings(json ?? {});
        supportSettingsCache = settings;
        return settings;
      } catch {
        return toSupportSettings(null);
      } finally {
        /* Cache only successful reads — a failed fetch stays retryable. */
        supportSettingsFetch = null;
      }
    })();
  }
  return supportSettingsFetch;
}

/** The greeting every support WhatsApp link opens with. */
export function supportGreeting(): string {
  return "Hi! I need help with the college website.";
}

/** Toast prefill — what broke and where. */
export function buildToastPrefill(context?: string): string {
  const page =
    typeof window !== "undefined" ? window.location.href : "";
  return `Hi! I need help with the college website.\n\nPage: ${page}\nIssue: ${
    context || "unexpected error"
  }`;
}
