import { NextResponse } from "next/server";
import { guardApi } from "@/lib/admin-auth";

/**
 * v2.9.15.29 — LAUNCH MUSIC — YOUTUBE LINK RESOLVER (admin only).
 *
 * The owner's ask: "youtube eke link eka paste karama auto artwork ekai,
 * chanel ekai, song name ekai artist ehema auto fetch wela apply wenawa".
 * The admin pastes ANY YouTube link shape (watch / youtu.be / shorts /
 * embed / live) into the Launch-music card; this route extracts the video
 * id, then asks YouTube's public oEmbed endpoint for the title, the
 * channel (saved as the artist line) and the thumbnail (saved as the
 * artwork). No API key, no quota — oEmbed is a plain public endpoint.
 *
 * A dead/private/embed-disabled video still RESOLVES here (oEmbed is about
 * metadata, not playback) — the player's debug console is what reports
 * playback errors (codes 100/101/150) and auto-skips the track.
 */

const ID_PATTERNS: RegExp[] = [
  /youtube\.com\/watch\?(?:[^#]*&)?v=([\w-]{11})/,
  /youtu\.be\/([\w-]{11})/,
  /youtube\.com\/shorts\/([\w-]{11})/,
  /youtube\.com\/embed\/([\w-]{11})/,
  /youtube\.com\/live\/([\w-]{11})/,
];

export async function POST(req: Request) {
  const admin = await guardApi("preloaders", "edit");
  if (admin instanceof NextResponse) return admin;

  let rawUrl = "";
  try {
    const body = (await req.json()) as { url?: unknown };
    rawUrl = String(body.url ?? "").trim();
  } catch {
    /* fall through to the empty check */
  }
  if (!rawUrl) {
    return NextResponse.json({ error: "Paste a YouTube link first." }, { status: 400 });
  }

  const videoId = ID_PATTERNS.map((re) => rawUrl.match(re)?.[1]).find(Boolean);
  if (!videoId) {
    return NextResponse.json(
      { error: "That doesn't look like a YouTube video link — try a watch / youtu.be / shorts link." },
      { status: 400 },
    );
  }

  let title = "";
  let artist = "";
  let thumb = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  try {
    const ctrl = new AbortController();
    const bail = setTimeout(() => ctrl.abort(), 8000);
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(
        `https://www.youtube.com/watch?v=${videoId}`,
      )}&format=json`,
      { signal: ctrl.signal, headers: { "User-Agent": "stcmatale-site/2.9.15" } },
    );
    clearTimeout(bail);
    if (res.ok) {
      const meta = (await res.json()) as { title?: unknown; author_name?: unknown; thumbnail_url?: unknown };
      title = typeof meta.title === "string" ? meta.title : "";
      artist = typeof meta.author_name === "string" ? meta.author_name : "";
      thumb = typeof meta.thumbnail_url === "string" && meta.thumbnail_url ? meta.thumbnail_url : thumb;
    }
  } catch {
    /* network hiccup / timeout — the plain thumbnail still works */
  }

  return NextResponse.json({
    track: {
      videoId,
      title: title || "Unknown title",
      artist: artist || "Unknown artist",
      thumb,
    },
  });
}
