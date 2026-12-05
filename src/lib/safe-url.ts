/**
 * v2.9.15.38 — SAFE HREF VALIDATION (security audit S-c finding F2).
 *
 * Admin-controlled URL fields (popup social links, popup CTA, visual-block
 * buttons, live stream link-out) are rendered straight into href attributes.
 * React escapes the link TEXT, but an href VALUE like
 * `javascript:fetch('/api/admin/settings',{method:'PATCH',...})` executes
 * the moment a visitor clicks — stored XSS through any compromised or
 * writer-level admin session.
 *
 * Policy: absolute http(s):// URLs and site-relative paths (single leading
 * "/") only. Everything else — javascript:, data:, vbscript:, protocol-
 * relative "//cdn.evil", backslash tricks — is rejected.
 */

export function isSafeHref(raw: string | null | undefined): boolean {
  const value = (raw ?? "").trim();
  if (!value) return false;
  if (value.startsWith("/")) {
    return !value.startsWith("//") && !value.includes("\\");
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/** Normalise an admin-supplied link to a safe href, or fall back. */
export function safeExternalHref(
  raw: string | null | undefined,
  fallback = "",
): string {
  return isSafeHref(raw) ? (raw as string).trim() : fallback;
}
