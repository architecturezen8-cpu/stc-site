import { NextResponse } from "next/server";
import {
  carryAnchor,
  clockSpot,
  dursFor,
  FAIL_HOT_MS,
  isHotFail,
  nextHealthySlot,
  readPublishedMusicDirect,
  readSyncRow,
  startOfSlot,
  versionToken,
  writeSyncRow,
  type SyncRow,
} from "@/lib/music-radio";
import { guardApi } from "@/lib/admin-auth";
import {
  clampTrackDuration,
  parseMusicPlaylist,
  tidyArtist,
  tidyTitle,
  YT_ID_RE,
} from "@/lib/music-track";

export const dynamic = "force-dynamic";

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * /api/music/now — THE GLOBAL RADIO CLOCK (v2.9.15.36)
 *
 * Every visitor hears the SAME song at the SAME play-time; the ADMIN STUDIO
 * is the desk. v2.9.15.36 reshapes the endpoint around the owner's two new
 * rules — the secret queue and the protected limits:
 *
 *   GET (public, Edge-cached — s-maxage + stale-while-revalidate headers)
 *
 *     · answers with the ACTIVE TRACK ONLY — never the playlist, never the
 *       next slot, never the cycle length ("front-end ekata queue ekak ho
 *       anith sinduwa kumakda kalin yannanna epa").
 *     · the payload is cache-stable: track.startEpoch = anchor + the slot's
 *       start (a pure function of the radio row), so any cached copy — even
 *       45 s old — still places the play-head exactly once the client adds
 *       its clock-skew estimate (see /api/music/time). No per-request
 *       offset math is wasted on the cache.
 *     · version — a change-detection token (playlist digest | anchor |
 *       playing | loopOne | halted). Clients poll this snapshot lightly
 *       (interval + tab-visible) and act ONLY when the token moves.
 *
 *   GET ?prev=<videoId> — THE BOUNDARY ASK (also Edge-cached, per slot)
 *     the moment a listener's track ends or dies it asks "what is live
 *     now?" — the only moment the next slot is ever fetched. The route
 *     projects the clock past hot-failed slots (the failure registry
 *     written by /api/music/report) and, when the room is stranded
 *     mid-track on a dead slot, REBASES the anchor so the whole room
 *     moves on together. A natural end needs no write — the clock rolls
 *     into the next slot on its own.
 *
 *   GET ?admin=1 — the desk's richer read (no-store, admin-guarded):
 *     adds the slot index, the cycle length and the failure registry for
 *     the studio telemetry. Never cached, so an admin copy can never leak
 *     through the Edge cache to a visitor.
 *
 *   POST (admin only) — the radio desk, unchanged in spirit:
 *     pause / resume / next / restart / seek / loop-one / loop-all.
 *     Desk moves reset the room's consecutive-skip counter and a resume
 *     clears a room-wide halt.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const PUBLIC_CACHE = "public, s-maxage=45, stale-while-revalidate=120";
const SHORT_CACHE = "public, s-maxage=30, stale-while-revalidate=60";

type RadioTrackPayload = {
  videoId: string;
  title: string;
  artist: string;
  thumb: string;
  duration: number;
  /** server epoch ms this slot began (cache-stable). */
  startEpoch: number;
  /** the play-head at serverTime (the frozen value while held). */
  offset: number;
  /** duration is the fallback estimate — no client has learned it yet. */
  estimated: boolean;
};

function cacheHeaders(value: string): HeadersInit {
  return { "Cache-Control": value };
}

function v8(n: number): number {
  return Math.round(n * 10) / 10;
}

export async function GET(req: Request) {
  let adminExtras = false;
  let prev = "";
  try {
    const url = new URL(req.url);
    prev = (url.searchParams.get("prev") ?? "").trim();
    if (!YT_ID_RE.test(prev)) prev = "";
    if (url.searchParams.get("admin") === "1") {
      /* admin-variant reads are NEVER cached — an admin copy must never be
         able to leak through the Edge cache to a visitor */
      const session = await guardApi("preloaders", "read");
      adminExtras = !(session instanceof NextResponse);
      if (adminExtras) {
        return NextResponse.json(await computeNow({ adminExtras }), {
          headers: cacheHeaders("no-store"),
        });
      }
    }
  } catch {
    /* a malformed URL just falls through to the public snapshot */
  }

  if (prev) {
    return NextResponse.json(await computeNow({ prev }), {
      headers: cacheHeaders(PUBLIC_CACHE),
    });
  }
  return NextResponse.json(await computeNow({}), {
    headers: cacheHeaders(PUBLIC_CACHE),
  });
}

/* ── one compute for every flavor (public / boundary / desk) ─────────── */

async function computeNow(opts: { prev?: string; adminExtras?: boolean }) {
  try {
    const music = await readPublishedMusicDirect();
    if (music.enabled !== "true") {
      return { ok: false, reason: "disabled" as const };
    }
    const tracks = parseMusicPlaylist(music.playlist);
    if (tracks.length === 0) {
      return { ok: false, reason: "empty" as const };
    }

    const sync = await readSyncRow();
    const durations: Record<string, number> =
      sync.durations && typeof sync.durations === "object" ? { ...sync.durations } : {};
    const hash = tracks.map((t) => t.videoId).join("|");
    const held = sync.playing === false && typeof sync.pausedAt === "number";
    const loopOne = sync.loopOne === true;

    const liveTracks = loopOne ? [tracks[0]] : tracks;
    const liveIds = liveTracks.map((t) => t.videoId);
    const durs = dursFor(liveIds, durations);
    const cycle = durs.reduce((a, b) => a + b, 0);

    const serverNow = Date.now();

    /* a changed playlist CARRIES the room's spot across (v2.9.15.35) */
    const needsAnchorReset = sync.hash !== hash || typeof sync.anchor !== "number";
    const carried = needsAnchorReset ? carryAnchor(sync, liveTracks, durs, serverNow) : null;
    let anchor = needsAnchorReset ? (carried ?? serverNow) : (sync.anchor as number);

    if (needsAnchorReset) {
      const payload: SyncRow = {
        anchor,
        hash,
        durations,
        playing: sync.playing,
        pausedAt: sync.pausedAt,
        loopOne,
        fails: sync.fails,
        skips: 0,
        skipAt: undefined,
        halted: false,
      };
      try {
        await writeSyncRow(payload);
      } catch {
        /* a failed anchor write just means the next call resets it again */
      }
    }

    const baseMs = held ? (sync.pausedAt as number) : serverNow;
    const spot = clockSpot(durs, anchor, baseMs);
    if (!spot) return { ok: false, reason: "empty" as const };

    const makeTrack = (idx: number, off: number, startEpoch: number): RadioTrackPayload => {
      const live = liveTracks[idx];
      return {
        videoId: live.videoId,
        title: tidyTitle(live.title) || live.title,
        artist: tidyArtist(live.artist) || live.artist,
        thumb: live.thumb,
        duration: durs[idx],
        startEpoch: Math.round(startEpoch),
        offset: v8(off),
        estimated: !clampTrackDuration(durations[live.videoId]),
      };
    };

    const makePayload = (
      idx: number,
      off: number,
      startEpoch: number,
      anchorNow: number,
    ) => {
      const track = makeTrack(idx, off, startEpoch);
      const payload: Record<string, unknown> = {
        ok: true,
        serverTime: serverNow,
        version: versionToken(liveIds, anchorNow, !held, loopOne, sync.halted === true),
        playing: !held,
        loopOne,
        halted: sync.halted === true,
        track,
      };
      if (opts.adminExtras) {
        payload.slot = idx + 1;
        payload.total = tracks.length;
        payload.cycle = Math.round(cycle);
        payload.skips = sync.skips ?? 0;
        payload.fails = Object.fromEntries(
          Object.entries(sync.fails ?? {})
            .filter(([, f]) => typeof f?.at === "number" && serverNow - f.at < FAIL_HOT_MS)
            .map(([id, f]) => [id, f.n]),
        );
      }
      return payload;
    };

    /* ── the plain snapshot: the raw clock spot, no projection ── */
    const buildMainline = () =>
      makePayload(spot.idx, spot.off, anchor + startOfSlot(durs, spot.idx) * 1000, anchor);

    /* ── the boundary ask (?prev=): project past hot-failed slots ── */
    if (opts.prev && opts.prev !== liveIds[spot.idx]) {
      /* the clock already moved on from the asking client's track — hand
         it the room's current spot as-is */
      return buildMainline();
    }

    const hotHere = isHotFail(sync.fails, liveIds[spot.idx], serverNow);
    const endedHere =
      !!opts.prev && opts.prev === liveIds[spot.idx] && spot.off >= durs[spot.idx] - 2;

    if (!hotHere && !endedHere) {
      return buildMainline();
    }

    /* find the first healthy slot after this one (wrapping) */
    const j = nextHealthySlot(liveIds, sync.fails, serverNow, spot.idx + 1);
    if (j < 0) {
      /* every slot is hot — hand back the raw clock spot; the client's
         consecutive-skip cap halts the loop honestly */
      return buildMainline();
    }

    const jStart = startOfSlot(durs, j);
    const jStartEpoch = anchor + jStart * 1000;
    const clockReachesSoon = (jStartEpoch - serverNow) / 1000 <= 3;

    if (!hotHere || clockReachesSoon) {
      /* a natural end (or the clock is about to roll anyway): no write —
         the client waits the ≤3 s for the clock to arrive */
      return makePayload(j, 0, jStartEpoch, anchor);
    }

    /* the room is stranded MID-TRACK on a hot-failed slot: rebase the
       anchor so the WHOLE room skips the dead remainder together */
    let rebased = anchor;
    if (held) {
      rebased = (sync.pausedAt as number) - jStart * 1000;
    } else {
      rebased = serverNow - jStart * 1000;
    }
    const payload: SyncRow = {
      anchor: rebased,
      hash,
      durations,
      playing: sync.playing,
      pausedAt: sync.pausedAt,
      loopOne,
      fails: sync.fails,
      skips: sync.skips,
      skipAt: sync.skipAt,
      halted: sync.halted,
    };
    try {
      await writeSyncRow(payload);
    } catch {
      /* the projection below is still correct for THIS response */
    }
    return makePayload(j, 0, rebased + jStart * 1000, rebased);
  } catch {
    return { ok: false, reason: "error" as const };
  }
}

/* ── THE RADIO DESK (admin only) ──────────────────────────────────────── */

type DeskAction = "pause" | "resume" | "next" | "restart" | "seek" | "loop-one" | "loop-all";

export async function POST(req: Request) {
  const admin = await guardApi("preloaders", "edit");
  if (admin instanceof NextResponse) return admin;

  let action = "";
  let body: { action?: unknown; videoId?: unknown; offset?: unknown } = {};
  try {
    body = (await req.json()) as { action?: unknown; videoId?: unknown; offset?: unknown };
    action = String(body.action ?? "").trim();
  } catch {
    /* fall through to the unknown-action check */
  }
  const actions: DeskAction[] = [
    "pause",
    "resume",
    "next",
    "restart",
    "seek",
    "loop-one",
    "loop-all",
  ];
  if (!actions.includes(action as DeskAction)) {
    return NextResponse.json({ ok: false, error: "Unknown desk action." }, { status: 400 });
  }

  try {
    /* straight from the DB, never the per-instance cache: the desk must
       never compute against a stale playlist copy */
    const music = await readPublishedMusicDirect();
    if (music.enabled !== "true") {
      return NextResponse.json({ ok: false, error: "The radio is disabled." }, { status: 400 });
    }
    const tracks = parseMusicPlaylist(music.playlist);
    if (tracks.length === 0) {
      return NextResponse.json({ ok: false, error: "The playlist is empty." }, { status: 400 });
    }

    const sync = await readSyncRow();
    const durations: Record<string, number> =
      sync.durations && typeof sync.durations === "object" ? { ...sync.durations } : {};

    const hash = tracks.map((t) => t.videoId).join("|");
    const wasHeld = sync.playing === false && typeof sync.pausedAt === "number";
    let loopOne = sync.loopOne === true;

    /* switch changes first */
    if (action === "loop-one") loopOne = true;
    if (action === "loop-all") loopOne = false;

    const liveTracks = loopOne ? [tracks[0]] : tracks;
    const liveIds = liveTracks.map((t) => t.videoId);
    const durs = dursFor(liveIds, durations);
    const cycle = durs.reduce((a, b) => a + b, 0);

    const serverNow = Date.now();
    /* a stale row (the playlist changed and no GET has run yet) CARRIES the
       room's spot across the change — the same rule the GET applies. */
    const needsAnchorReset = sync.hash !== hash || typeof sync.anchor !== "number";
    const carried = needsAnchorReset ? carryAnchor(sync, liveTracks, durs, serverNow) : null;
    const anchor = needsAnchorReset ? (carried ?? serverNow) : (sync.anchor as number);

    /* where the room stands right now (before the desk moves it) */
    const baseMs = wasHeld ? (sync.pausedAt as number) : serverNow;
    const spot = clockSpot(durs, anchor, baseMs);
    const idx = spot?.idx ?? 0;
    const elapsed = spot?.elapsed ?? 0;

    /* the cycle coordinate where slot i begins (for the seek action) */
    const startOf = (i: number) => startOfSlot(durs, i);

    const payload: SyncRow = {
      hash,
      durations,
      loopOne,
      playing: sync.playing,
      pausedAt: sync.pausedAt,
      anchor,
      fails: sync.fails,
      /* the desk intervened: the room-wide skip loop guard resets */
      skips: 0,
      skipAt: undefined,
      halted: action === "resume" ? false : sync.halted,
    };

    switch (action as DeskAction) {
      case "pause": {
        /* freeze EVERYONE at the current spot: re-anchor so that
           (pausedAt − anchor) lands exactly on the live elapsed */
        payload.playing = false;
        payload.pausedAt = serverNow;
        payload.anchor = serverNow - elapsed * 1000;
        break;
      }
      case "resume": {
        /* continue from the exact frozen spot */
        const frozen = spot?.off ?? 0;
        payload.playing = true;
        payload.pausedAt = undefined;
        payload.anchor = serverNow - frozen * 1000;
        break;
      }
      case "next": {
        /* the whole room jumps to the top of the next slot (wraps at the
           end of the cycle back to slot 1) — the hold state rides along */
        const target = startOf(idx) + durs[idx];
        payload.playing = sync.playing;
        payload.anchor = serverNow - target * 1000;
        if (wasHeld) payload.pausedAt = serverNow;
        break;
      }
      case "restart": {
        /* the whole room back to the top of the live slot */
        payload.playing = sync.playing;
        payload.anchor = serverNow - startOf(idx) * 1000;
        if (wasHeld) payload.pausedAt = serverNow;
        break;
      }
      case "seek": {
        /* the studio rail (or a queue row click) says WHERE the song
           should play — by the PUBLISHED slot's videoId (never a raw
           index) plus an offset into that slot. The hold state rides. */
        const vid = typeof body.videoId === "string" ? body.videoId.trim() : "";
        if (!vid) {
          return NextResponse.json({ ok: false, error: "The seek is missing a slot." }, { status: 400 });
        }
        const found = liveIds.indexOf(vid);
        if (found < 0) {
          return NextResponse.json(
            { ok: false, error: "That slot is not in the published playlist — publish it first." },
            { status: 400 },
          );
        }
        const reqOffset = Number(body.offset);
        const off = Number.isFinite(reqOffset)
          ? Math.max(0, Math.min(reqOffset, Math.max(0.5, durs[found] - 0.8)))
          : 0;
        const target = startOf(found) + off;
        payload.playing = sync.playing;
        payload.anchor = serverNow - target * 1000;
        if (wasHeld) payload.pausedAt = serverNow;
        break;
      }
      case "loop-one":
      case "loop-all": {
        /* the switches only reshape the cycle — the anchor stays */
        payload.playing = sync.playing;
        payload.pausedAt = sync.pausedAt;
        payload.anchor = anchor;
        break;
      }
    }

    await writeSyncRow(payload);
    return NextResponse.json({ ok: true, action, playing: payload.playing !== false, loopOne });
  } catch {
    return NextResponse.json({ ok: false, error: "The radio clock refused that." }, { status: 500 });
  }
}
