/**
 * v2.8.67.1 — D.2: the ONE shared file-type table for classroom uploads.
 *
 * Lived inside /api/portal/assignment-files until the presign route arrived;
 * both routes (multipart proxy + presigned direct) and the submit-time
 * sanitizer (sanitizeFileRefs) must agree on the same extension→MIME map and
 * the same per-file caps, so the table moved here.
 *
 * Caps (owner-approved D.2):
 *   - documents/images/audio/archives: 20 MB per file (unchanged since 43.0)
 *   - video: 100 MB per file (the owner's "100 MB video" rule)
 *   - students additionally answer to a 500 MB TOTAL bucket quota
 *     (src/lib/student-storage.ts) — teachers do not.
 */

export const BY_EXT: Record<string, string> = {
  // documents
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  rtf: "application/rtf",
  odt: "application/vnd.oasis.opendocument.text",
  txt: "text/plain",
  md: "text/markdown",
  // slides
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  odp: "application/vnd.oasis.opendocument.presentation",
  // sheets
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  // databases (MS Access)
  mdb: "application/x-msaccess",
  accdb: "application/x-msaccess",
  // images
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  heic: "image/heic",
  heif: "image/heif",
  bmp: "image/bmp",
  // video
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  m4v: "video/x-m4v",
  avi: "video/x-msvideo",
  mkv: "video/x-matroska",
  // audio
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  ogg: "audio/ogg",
  aac: "audio/aac",
  // archives
  zip: "application/zip",
};

export const ALLOWED_EXT = new Set(Object.keys(BY_EXT));

export function extensionFor(name: string): string {
  const raw = name.split(".").pop()?.toLowerCase() ?? "";
  return /^[a-z0-9]{1,8}$/.test(raw) ? raw : "";
}

/** Every extension the server treats as a video (the 100 MB cap group). */
export const VIDEO_EXTS = new Set(["mp4", "webm", "mov", "m4v", "avi", "mkv"]);

export function isVideoExt(ext: string): boolean {
  return VIDEO_EXTS.has(ext);
}

/**
 * v2.9.15.24 — SECURITY: serve-side MIME resolution (the Stored-XSS fix).
 *
 * The audit (owner-approved fix) proved a child could pin a homework file
 * with a FORGED client-side mimeType (text/html): sanitizeFileRefs stored
 * whatever the browser claimed, and the serving routes replayed it INLINE —
 * a teacher opening the answer executed the attacker's script on the
 * teacher's session. The rule now: the mimeType a file is SERVED with is
 * derived from the SERVER-side extension table only. Whatever a client
 * sent — or whatever an old DB row carries — is ignored; an extension the
 * table doesn't know degrades to application/octet-stream, which no
 * browser will render as active content.
 */
export function resolveServeType(
  fileName: string,
  _storedType?: string | null,
): string {
  const ext = extensionFor(fileName);
  return (ext && BY_EXT[ext]) || "application/octet-stream";
}

/** Content types it is safe to render INLINE in a browser tab. */
const INLINE_SERVE_PREFIXES = ["image/", "video/", "audio/"];
const INLINE_SERVE_TYPES = new Set(["application/pdf", "text/plain"]);

/**
 * v2.9.15.24 — the Content-Disposition for a resolved serve type. Images,
 * media, PDF and plain text keep previewing; everything else (Word,
 * PowerPoint, Excel, Access, archives, and any unknown/octet-stream type)
 * forces a DOWNLOAD so it can never render inside a tab.
 */
export function serveDisposition(resolvedType: string): "inline" | "attachment" {
  if (INLINE_SERVE_PREFIXES.some((p) => resolvedType.startsWith(p))) {
    return "inline";
  }
  return INLINE_SERVE_TYPES.has(resolvedType) ? "inline" : "attachment";
}
