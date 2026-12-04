import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * GET /api/music/time — THE CLOCK PING (v2.9.15.36)
 *
 * A tiny never-cached response the player calibrates its clock-skew from.
 * The cached /api/music/now snapshot freezes serverTime at compute time —
 * useless for skew — so clients ping THIS for an honest server-vs-local
 * delta (rtt/2 corrected) at boot, before a version-change rejoin and
 * every few minutes. One extra invocation per calibration, everything
 * else rides the Edge cache.
 * ─────────────────────────────────────────────────────────────────────────────
 */
export async function GET() {
  return NextResponse.json(
    { ok: true, serverTime: Date.now() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
