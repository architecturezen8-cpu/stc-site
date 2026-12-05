/**
 * ─────────────────────────────────────────────────────────────────────────────
 * THE RADIO CORE — server-only helpers shared by /api/music/now and
 * /api/music/report (v2.9.15.36).
 *
 * v2.9.15.36 rebuilt the radio around TWO owner requirements:
 *
 *   1. THE QUEUE IS SECRET — "front-end ekata mullu playlist queue ekema
 *      ho anith sinduwa kumakda kiyana eka kalin yannanna epa". The public
 *      GET answers with the ACTIVE TRACK ONLY (videoId, title, artist,
 *      thumb, duration, startEpoch, offset) — never the list, never the
 *      next slot, never the cycle length.
 *
 *   2. SUPABASE / VERCEL LIMITS ARE PROTECTED — every visitor used to hit
 *      the clock (and through it the database) every 12 s. The GET is now
 *      a cacheable snapshot (s-maxage + stale-while-revalidate set by the
 *      route) so the Edge Network collapses a whole region's listeners
 *      into ~1 function invocation + ~1 database read per window; the
 *      rarely-changing system makes that safe, and clients interpolate the
 *      play-head locally from startEpoch (see the payload comments below).
 *
 * The failure registry + the room-wide auto-skip also live here:
 * visitors report dead tracks (/api/music/report), the report marks the
 * id hot, and once TWO independent reports land inside the window the
 * room REBASES its anchor past the broken slot — the whole room skips it
 * the way a per-client auto-skip used to, without any client ever
 * knowing what came next. Four consecutive room-skips halt the radio
 * (the desk's resume clears it) — the same loop guard, room-wide.
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { siteSettings } from "@/db/schema";
import {
  clampTrackDuration,
  DEFAULT_TRACK_SECONDS,
  type MusicTrack,
} from "@/lib/music-track";

export const SYNC_KEY = "site_music_sync";

export type SyncRow = {
  anchor?: number;
  hash?: string;
  durations?: Record<string, number>;
  /** the desk's hold switch: false = the room is paused. */
  playing?: boolean;
  /** the server moment the desk paused — the frozen spot for everyone. */
  pausedAt?: number;
  /** loop ONLY the first playlist song (the desk's option). */
  loopOne?: boolean;
  /** v2.9.15.36 — the failure registry: videoId → { reports, last at }. */
  fails?: Record<string, { n: number; at: number }>;
  /** v2.9.15.36 — consecutive ROOM skips (the loop guard). */
  skips?: number;
  /** the server moment of the last room skip (decays the counter). */
  skipAt?: number;
  /** v2.9.15.36 — the room-wide skip cap tripped: the radio froze itself. */
  halted?: boolean;
};

/* ── row I/O ──────────────────────────────────────────────────────────── */

export async function readSyncRow(): Promise<SyncRow> {
  try {
    const [row] = await db
      .select()
      .from(siteSettings)
      .where(eq(siteSettings.key, SYNC_KEY))
      .limit(1);
    const value = (row?.publishedValue ?? {}) as SyncRow;
    if (value && typeof value === "object") return value;
  } catch {
    /* no row yet — the anchor starts fresh */
  }
  return {};
}

export async function writeSyncRow(payload: SyncRow) {
  await db
    .insert(siteSettings)
    .values({
      key: SYNC_KEY,
      draftValue: payload,
      publishedValue: payload,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: siteSettings.key,
      set: { draftValue: payload, publishedValue: payload, updatedAt: new Date() },
    });
}

/**
 * The published music settings, read STRAIGHT from the row (never the
 * per-instance getSiteSettings cache — that disagreement once corrupted
 * the room; v2.9.15.35).
 */
export async function readPublishedMusicDirect(): Promise<{
  enabled: string;
  playlist: string;
}> {
  try {
    const [row] = await db
      .select()
      .from(siteSettings)
      .where(eq(siteSettings.key, "site_identity"))
      .limit(1);
    const value = (row?.publishedValue ?? {}) as Record<string, string>;
    return {
      enabled: typeof value.siteMusicEnabled === "string" ? value.siteMusicEnabled : "",
      playlist: typeof value.siteMusicPlaylist === "string" ? value.siteMusicPlaylist : "[]",
    };
  } catch {
    return { enabled: "", playlist: "[]" };
  }
}

/* ── the clock ────────────────────────────────────────────────────────── */

/** learned durations with the safe fallback — every client computes from
    the SAME table so they all land on the same spot. */
export function dursFor(
  ids: string[],
  durations: Record<string, number>,
): number[] {
  return ids.map((id) => clampTrackDuration(durations[id]) ?? DEFAULT_TRACK_SECONDS);
}

/** the cycle coordinate where slot i begins (seconds). */
export function startOfSlot(durs: number[], i: number): number {
  let s = 0;
  for (let k = 0; k < i && k < durs.length; k++) s += durs[k];
  return s;
}

export type ClockSpot = { idx: number; off: number; elapsed: number };

/** where the clock stands: elapsed = (baseMs − anchor) mod cycle. */
export function clockSpot(
  durs: number[],
  anchor: number,
  baseMs: number,
): ClockSpot | null {
  const cycle = durs.reduce((a, b) => a + b, 0);
  if (cycle <= 0 || !Number.isFinite(anchor)) return null;
  let elapsed = ((baseMs - anchor) / 1000) % cycle;
  if (elapsed < 0) elapsed += cycle;
  let acc = 0;
  for (let i = 0; i < durs.length; i++) {
    if (elapsed < acc + durs[i]) {
      return { idx: i, off: Math.max(0, elapsed - acc), elapsed };
    }
    acc += durs[i];
  }
  return { idx: 0, off: 0, elapsed };
}

/* ── the smooth carry (v2.9.15.35 — a playlist change never restarts) ── */

/** where the room stood under the OLD playlist — the old slot list
    survives inside the sync row's hash (the joined videoIds). */
function spotFromRow(
  sync: SyncRow,
  serverNow: number,
): { idx: number; off: number; videoId: string } | null {
  const ids = typeof sync.hash === "string" && sync.hash ? sync.hash.split("|").filter(Boolean) : [];
  if (ids.length === 0 || typeof sync.anchor !== "number") return null;
  const held = sync.playing === false && typeof sync.pausedAt === "number";
  const durs = dursFor(ids, sync.durations ?? {});
  const spot = clockSpot(durs, sync.anchor, held ? (sync.pausedAt as number) : serverNow);
  if (!spot) return null;
  return { idx: spot.idx, off: spot.off, videoId: ids[spot.idx] };
}

/**
 * THE SMOOTH CARRY: re-anchor the NEW cycle so the room continues on the
 * SAME song at the SAME offset (matched by the old slot's videoId; a
 * removed song falls back to the same index, clamped). Returns null when
 * there is no valid old spot — a fresh room starts from the top.
 */
export function carryAnchor(
  sync: SyncRow,
  liveTracks: MusicTrack[],
  durs: number[],
  serverNow: number,
): number | null {
  if (liveTracks.length === 0) return null;
  const spot = spotFromRow(sync, serverNow);
  if (!spot) return null;
  let idx = liveTracks.findIndex((t) => t.videoId === spot.videoId);
  if (idx < 0) idx = Math.min(spot.idx, liveTracks.length - 1);
  const off = Math.min(spot.off, Math.max(0.5, durs[idx] - 0.8));
  return serverNow - (startOfSlot(durs, idx) + off) * 1000;
}

/* ── the failure registry + the room-wide auto-skip ───────────────────── */

/** a fail flag steers the projection for this long after its last report. */
export const FAIL_HOT_MS = 300_000;
/** independent reports inside this window move the room past a dead slot. */
export const GLOBAL_SKIP_WINDOW_MS = 120_000;
export const GLOBAL_SKIP_REPORTS = 2;
/** consecutive room skips before the radio halts itself (desk resume clears). */
export const ROOM_SKIP_CAP = 4;

export function isHotFail(fails: SyncRow["fails"], id: string, now: number): boolean {
  const f = fails?.[id];
  return !!f && typeof f.at === "number" && now - f.at < FAIL_HOT_MS;
}

/**
 * The first slot at-or-after `fromIdx` (wrapping, at most one lap) that is
 * NOT hot-failed. Returns -1 when every slot is hot — the caller falls
 * back to the raw clock spot (the client-side skip cap halts the loop).
 */
export function nextHealthySlot(
  ids: string[],
  fails: SyncRow["fails"],
  now: number,
  fromIdx: number,
): number {
  const n = ids.length;
  if (n === 0) return -1;
  for (let step = 0; step < n; step++) {
    const i = (fromIdx + step) % n;
    if (!isHotFail(fails, ids[i], now)) return i;
  }
  return -1;
}

/* ── the version token ────────────────────────────────────────────────── */

/** a short deterministic digest of the slot list (for the version token). */
export function vHash(ids: string[]): string {
  let h = 5381;
  for (const id of ids) {
    for (let i = 0; i < id.length; i++) h = ((h << 5) + h + id.charCodeAt(i)) >>> 0;
    h = (h ^ id.length) >>> 0;
  }
  return h.toString(36);
}

/**
 * The client's change-detection token: the playlist digest, the anchor,
 * and every room-state flag that should wake a listener up. Clients poll
 * the cached snapshot and act ONLY when this string moves (the owner's
 * "updated_at / version changed නම් පමණක් update කරන්න").
 */
export function versionToken(
  ids: string[],
  anchor: number,
  playing: boolean,
  loopOne: boolean,
  halted: boolean,
): string {
  return `${vHash(ids)}|${Math.round(anchor)}|${playing ? 1 : 0}${loopOne ? 1 : 0}${halted ? 1 : 0}`;
}
