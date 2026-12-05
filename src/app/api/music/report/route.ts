import { NextResponse } from "next/server";
import {
  clockSpot,
  dursFor,
  GLOBAL_SKIP_REPORTS,
  GLOBAL_SKIP_WINDOW_MS,
  nextHealthySlot,
  readPublishedMusicDirect,
  readSyncRow,
  ROOM_SKIP_CAP,
  startOfSlot,
  writeSyncRow,
  type SyncRow,
} from "@/lib/music-radio";
import { clampTrackDuration, YT_ID_RE } from "@/lib/music-track";

export const dynamic = "force-dynamic";

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * POST /api/music/report — what the players teach the radio (v2.9.15.36)
 *
 *   { videoId, duration }  — DURATION LEARNING (v2.9.15.32, unchanged in
 *     spirit): whenever a player confirms a track's real duration it
 *     reports it once per session; after one full loop the radio clock is
 *     exact. Strictly validated, capped, fire-and-forget.
 *
 *   { videoId, fail: true }  — THE FAILURE REGISTRY (v2.9.15.36): a player
 *     whose YouTube slot refused to start (or stalled) reports it here.
 *     TWO independent reports inside the window move the WHOLE ROOM past
 *     the dead slot (the anchor rebases onto the next healthy slot — the
 *     old per-client auto-skip, made room-wide so the secret queue never
 *     has to reach the client). Four consecutive room-skips HALT the
 *     radio: the loop guard the owner asked to keep, now protecting the
 *     room instead of one listener. The desk's resume clears a halt.
 *     Desk fields (hold / loop-one / skips / halted) are carried through
 *     every write — a report must never wipe them (v2.9.15.33 lesson).
 * ─────────────────────────────────────────────────────────────────────────────
 */

const MAX_ENTRIES = 300;

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as
      | { videoId?: unknown; duration?: unknown; fail?: unknown }
      | null;
    const videoId = typeof body?.videoId === "string" ? body.videoId : "";
    if (!YT_ID_RE.test(videoId)) {
      return NextResponse.json({ ok: false, reason: "bad_input" }, { status: 400 });
    }
    const fail = body?.fail === true;
    const duration = clampTrackDuration(body?.duration);
    if (!fail && duration === null) {
      return NextResponse.json({ ok: false, reason: "bad_input" }, { status: 400 });
    }

    const sync = await readSyncRow();
    const now = Date.now();

    /* ── the failure registry ── */
    if (fail) {
      const fails: SyncRow["fails"] = { ...(sync.fails ?? {}) };
      const prev = fails[videoId];
      const n =
        prev && typeof prev.at === "number" && now - prev.at < GLOBAL_SKIP_WINDOW_MS
          ? prev.n + 1
          : 1;
      fails[videoId] = { n, at: now };

      const payload: SyncRow = { ...sync, fails };

      /* the ROOM-WIDE AUTO-SKIP: two independent reports inside the window
         while the clock sits on this slot → rebase the room onto the next
         healthy slot's top. */
      let skipped = false;
      if (n >= GLOBAL_SKIP_REPORTS) {
        try {
          const music = await readPublishedMusicDirect();
          if (music.enabled === "true") {
            const { parseMusicPlaylist } = await import("@/lib/music-track");
            const tracks = parseMusicPlaylist(music.playlist);
            if (tracks.length > 0) {
              const loopOne = sync.loopOne === true;
              const liveTracks = loopOne ? [tracks[0]] : tracks;
              const liveIds = liveTracks.map((t) => t.videoId);
              const durs = dursFor(liveIds, sync.durations ?? {});
              const held = sync.playing === false && typeof sync.pausedAt === "number";
              const hash = tracks.map((t) => t.videoId).join("|");
              let anchor = typeof sync.anchor === "number" ? sync.anchor : now;
              const spot = clockSpot(
                durs,
                anchor,
                held ? (sync.pausedAt as number) : now,
              );
              if (spot && liveIds[spot.idx] === videoId) {
                const j = nextHealthySlot(liveIds, fails, now, spot.idx + 1);
                if (j >= 0 && liveIds[j] !== videoId) {
                  const jStart = startOfSlot(durs, j);
                  /* the hold state rides along: a held room re-homes its
                     frozen spot; an on-air room jumps right now */
                  const baseMs = held ? (sync.pausedAt as number) : now;
                  anchor = baseMs - jStart * 1000;
                  /* the loop guard: consecutive room-skips, decayed */
                  let skips =
                    typeof sync.skipAt === "number" && now - sync.skipAt > 1_800_000
                      ? 0
                      : (sync.skips ?? 0);
                  skips += 1;
                  payload.anchor = anchor;
                  payload.hash = hash;
                  payload.skips = skips;
                  payload.skipAt = now;
                  if (skips >= ROOM_SKIP_CAP) {
                    payload.halted = true;
                    payload.playing = false;
                    payload.pausedAt = now;
                  }
                  skipped = true;
                }
              }
            }
          }
        } catch {
          /* a failed skip decision just means the next report retries it */
        }
      }

      try {
        await writeSyncRow(payload);
      } catch {
        return NextResponse.json({ ok: false }, { status: 200 });
      }
      return NextResponse.json({ ok: true, stored: true, skipped });
    }

    /* ── duration learning (unchanged behavior) ── */
    const durations: Record<string, number> =
      sync.durations && typeof sync.durations === "object" ? { ...sync.durations } : {};
    const keys = Object.keys(durations);
    if (!keys.includes(videoId) && keys.length >= MAX_ENTRIES) {
      return NextResponse.json({ ok: true, stored: false });
    }
    durations[videoId] = duration as number;

    const payload: SyncRow = { ...sync, durations };
    if (typeof payload.anchor !== "number") payload.anchor = now;
    if (typeof payload.hash !== "string") payload.hash = "";

    try {
      await writeSyncRow(payload);
    } catch {
      /* a failed report must never break playback — the fallback duration holds */
      return NextResponse.json({ ok: false }, { status: 200 });
    }
    return NextResponse.json({ ok: true, stored: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}
