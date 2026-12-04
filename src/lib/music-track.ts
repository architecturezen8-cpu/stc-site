/**
 * ─────────────────────────────────────────────────────────────────────────────
 * SHARED MUSIC HELPERS (v2.9.15.32)
 * Pure, dependency-free helpers shared by the client player component, the
 * admin playlist manager AND the server radio-sync API routes. Kept out of
 * the "use client" component file so server routes can import them directly.
 * ─────────────────────────────────────────────────────────────────────────────
 */

export type MusicTrack = {
  videoId: string;
  title: string;
  artist: string;
  thumb: string;
};

/** Parses the saved playlist JSON string. Never throws — bad data degrades to []. */
export function parseMusicPlaylist(raw: string | undefined | null): MusicTrack[] {
  try {
    const parsed: unknown = JSON.parse(raw || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (t): t is MusicTrack =>
          !!t &&
          typeof t === "object" &&
          typeof (t as MusicTrack).videoId === "string" &&
          !!(t as MusicTrack).videoId,
      )
      .map((t) => ({
        videoId: t.videoId,
        title: typeof t.title === "string" && t.title ? t.title : "Unknown title",
        artist: typeof t.artist === "string" && t.artist ? t.artist : "Unknown artist",
        thumb:
          typeof t.thumb === "string" && t.thumb
            ? t.thumb
            : `https://i.ytimg.com/vi/${t.videoId}/hqdefault.jpg`,
      }));
  } catch {
    return [];
  }
}

export function thumbUrl(id: string): string {
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}

/** Cleans channel names into something that reads like an artist credit. */
export function tidyArtist(channel: string): string {
  return channel
    .replace(/\s*-\s*Topic$/i, "")
    .replace(/\s*VEVO$/i, "")
    .replace(/\s*Records$/i, "")
    .trim();
}

/** Drops "(Official Video)" style noise so the sticker stays tidy. */
export function tidyTitle(title: string): string {
  return title
    .replace(/\s*[([{][^)\]}]*official[^)\]}]*[)\])]/gi, "")
    .replace(/\s*[([{][^)\]}]*lyrics?[^)\]}]*[)\])]/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** A YouTube video id — 11 chars of [A-Za-z0-9_-]. */
export const YT_ID_RE = /^[A-Za-z0-9_-]{11}$/;

/** Fallback duration (seconds) while no client has reported the real one. */
export const DEFAULT_TRACK_SECONDS = 210;

export function clampTrackDuration(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return null;
  const v = Math.round(n);
  if (v < 10 || v > 10800) return null;
  return v;
}
