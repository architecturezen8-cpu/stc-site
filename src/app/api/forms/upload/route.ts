import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { customForms } from "@/db/schema";
import { getStorage, getStorageDriver } from "@/lib/storage";
import {
  FORM_FILE_MAX_BYTES,
  buildFormFileKey,
  isFormWindowOpen,
} from "@/lib/form-builder";
import {
  clientIp,
  hitRateLimit,
  rateLimitedResponse,
} from "@/lib/rate-limit";
import { ensureSchemaExtras } from "@/lib/schema-extras";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * v2.9.15.38 — security audit S-b finding 3: custom-form-renderer.tsx has
 * always POSTed file uploads to /api/forms/upload, but the route never
 * existed — public Form-Builder file questions were silently broken (the
 * submit route's `forms/{slug}/` key-pinning could never match a real
 * upload, and every upload attempt died with a 404).
 *
 * This route implements the contract the renderer already speaks, with the
 * same server-side hardening as every other public upload surface:
 *   · per-IP bucket (30 uploads / 10 min) — uploads are heavier than forms;
 *   · the form must exist, be PUBLISHED and sit inside its collection
 *     window before a single byte is stored;
 *   · keys are minted SERVER-SIDE under `forms/{slug}/` (buildFormFileKey) —
 *     the client never names an object;
 *   · the 20 MB per-file cap is re-checked here (the client check is not
 *     evidence);
 *   · submissions stay zero-privilege: uploaded-but-never-submitted files
 *     are orphan bytes — the admin file route serves a key ONLY when it is
 *     pinned by one of the form's own submission rows.
 *
 * Two request shapes (the renderer picks by file size):
 *   1. multipart  { slug, fieldName, file }         → stored now (proxy)
 *   2. JSON       { slug, fieldName, fileName,
 *                   sizeBytes }                     → presigned PUT (r2/minio
 *     with a CORS-enabled bucket) so large files bypass serverless body
 *     caps; any driver without direct-upload capability answers
 *     { ok, mode:"proxy" } and the renderer falls back to shape 1.
 */

const BUCKET_FORM_UPLOAD = {
  name: "form_upload",
  limit: 30,
  windowMs: 10 * 60_000,
};

const MIME_BY_EXT: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  svg: "image/svg+xml",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  mkv: "video/x-matroska",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "video/ogg",
  txt: "text/plain",
  csv: "text/csv",
  zip: "application/zip",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

function guessMimeType(name: string): string {
  const ext = name.split(".").pop()?.toLowerCase() || "";
  return MIME_BY_EXT[ext] || "application/octet-stream";
}

function json(payload: Record<string, unknown>, status = 200) {
  return NextResponse.json(payload, {
    status,
    headers: { "cache-control": "no-store" },
  });
}

/** Load the published form + collection-window verdict (shared by both shapes). */
async function loadPublishedForm(slug: string) {
  const [form] = await db
    .select()
    .from(customForms)
    .where(eq(customForms.slug, slug))
    .limit(1);
  if (!form || !form.published) {
    return { error: "This form does not exist." as string };
  }
  const window = isFormWindowOpen(form.openAt, form.closeAt);
  if (!window.open) {
    return { error: window.reason as string };
  }
  return { form };
}

export async function POST(req: Request) {
  const retry = hitRateLimit(BUCKET_FORM_UPLOAD, clientIp(req));
  if (retry) return rateLimitedResponse(retry);
  await ensureSchemaExtras();

  const contentType = req.headers.get("content-type") || "";

  /* ── 1) PRESIGN HANDSHAKE (JSON) — large files, direct browser → bucket ── */
  if (contentType.includes("application/json")) {
    const body = (await req.json().catch(() => null)) as
      | { slug?: unknown; fileName?: unknown; sizeBytes?: unknown }
      | null;
    const slug = typeof body?.slug === "string" ? body.slug.trim().slice(0, 120) : "";
    const fileName =
      typeof body?.fileName === "string" ? body.fileName.trim().slice(0, 180) : "";
    const sizeBytes = Number(body?.sizeBytes);
    if (!slug || !fileName || !Number.isFinite(sizeBytes) || sizeBytes <= 0) {
      return json({ ok: false, error: "Invalid upload request." }, 400);
    }
    const loaded = await loadPublishedForm(slug);
    if ("error" in loaded) return json({ ok: false, error: loaded.error }, 403);
    if (sizeBytes > FORM_FILE_MAX_BYTES) {
      return json(
        { ok: false, error: "Each file must be 20 MB or smaller." },
        400,
      );
    }

    const driver = getStorageDriver();
    const storage = getStorage();
    const canSign =
      (driver === "r2" || driver === "minio") &&
      "createSignedUpload" in storage &&
      typeof storage.createSignedUpload === "function";
    if (!canSign) {
      // No direct-upload capability — the renderer stores through the
      // multipart path below (subject to the platform body cap).
      return json({ ok: true, mode: "proxy" });
    }
    // v2.8.66.7 probe pattern — never fire a guaranteed-failing presigned
    // PUT at a bucket with no CORS rule; the renderer falls back instead.
    const origin = req.headers.get("origin")?.trim() || "*";
    if (
      "probeDirectUpload" in storage &&
      storage.probeDirectUpload &&
      !(await storage.probeDirectUpload(origin))
    ) {
      return json({ ok: true, mode: "proxy" });
    }

    const key = buildFormFileKey(loaded.form.slug, fileName);
    const mimeType = guessMimeType(fileName);
    const signed = await storage.createSignedUpload(key, mimeType, 600);
    return json({
      ok: true,
      mode: "presign",
      key: signed.key,
      url: signed.url,
      headers: signed.headers,
      fileName,
      mimeType,
      sizeBytes: Math.round(sizeBytes),
    });
  }

  /* ── 2) DIRECT STORE (multipart) — the bytes ride the request body ── */
  let parsed: FormData;
  try {
    parsed = await req.formData();
  } catch {
    return json({ ok: false, error: "Invalid upload request." }, 400);
  }
  const slug = String(parsed.get("slug") || "").trim().slice(0, 120);
  const file = parsed.get("file");
  if (!slug || !(file instanceof File)) {
    return json({ ok: false, error: "Invalid upload request." }, 400);
  }
  const loaded = await loadPublishedForm(slug);
  if ("error" in loaded) return json({ ok: false, error: loaded.error }, 403);
  if (file.size <= 0 || file.size > FORM_FILE_MAX_BYTES) {
    return json({ ok: false, error: "Each file must be 20 MB or smaller." }, 400);
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.length === 0 || buffer.length > FORM_FILE_MAX_BYTES) {
    return json({ ok: false, error: "Each file must be 20 MB or smaller." }, 400);
  }

  const key = buildFormFileKey(loaded.form.slug, file.name || "file");
  const mimeType = file.type || guessMimeType(file.name || "file");
  try {
    await getStorage().putObject({ key, body: buffer, contentType: mimeType });
  } catch {
    return json(
      { ok: false, error: "The upload could not be stored. Try again." },
      500,
    );
  }
  return json({
    ok: true,
    mode: "proxy",
    key,
    fileName: (file.name || "file").slice(0, 180),
    mimeType,
    sizeBytes: buffer.length,
  });
}
