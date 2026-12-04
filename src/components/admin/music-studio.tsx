"use client";

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * ADMIN MUSIC STUDIO (v2.9.15.33, reshaped v2.9.15.37)
 * The owner's spec: the TEST PANEL lives HERE — never on the public page.
 * Admin → Preloaders → Launch music renders this studio:
 *
 *   · LEFT — the same glass player card from the prototype. v2.9.15.37 —
 *     THE CARD IS A PREVIEW, NOT THE DESK (the owner: "preview player eke
 *     play ekai, song eka ehema pause karoth song ekak select karoth ehema
 *     eka realtime userge update wenawa — ethakota database limits, vercel
 *     limits case wenawa — publish dunnama witharak userslata update wenna
 *     hadanna"): play / pause / skip / restart / rail drags / queue-row
 *     picks stay LOCAL — zero radio writes, zero DB hits, no listener ever
 *     moves. The engine no longer follows the radio clock (sync off), so
 *     the admin can scrub and check songs freely; the card previews the
 *     DRAFT playlist, so edits can be checked BEFORE they go live.
 *   · THE GLOBAL CONTROL BLOCK — the ROOM's explicit controls only: the
 *     desk's status (on air / held), pause-for-everyone / resume-for-
 *     everyone, and the loop-one switch. These + Publish are the ONLY
 *     things that ever move the listeners.
 *   · RIGHT — the test panel: engine telemetry (phase, yt state,
 *     auto-skips, backend, cursor, failed ids, plays, skips, preview
 *     status), failure-injection presets, the internal queue, the engine
 *     log and the resilience controls. The session add-a-link box is GONE
 *     — links are added in the playlist editor above.
 *
 * It mounts its OWN engine against the current playlist draft, so the
 * admin can preview and stress-test freely while visitors only ever get
 * the mute / unmute speaker on the countdown page.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Pause, Play, Repeat1 } from "lucide-react";
import {
  MusicStudioCard,
  MusicTestSections,
  parseMusicPlaylist,
  postRadioDesk,
  useRadioEngine,
  type MusicSettings,
  type RadioEngine,
} from "@/components/launch-music-player";

/* ── THE GLOBAL RADIO CONTROL — the ROOM's explicit controls ─────────── */
function GlobalRadioControl() {
  const [playing, setPlaying] = useState<boolean | null>(null);
  const [loopOne, setLoopOne] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      /* v2.9.15.36 — the plain snapshot rides the Edge cache now: the desk
         status costs the origin nothing */
      const r = await fetch("/api/music/now");
      const j = (await r.json()) as { ok?: boolean; playing?: boolean; loopOne?: boolean };
      if (j?.ok) {
        setPlaying(j.playing !== false);
        setLoopOne(!!j.loopOne);
      } else {
        setPlaying(null);
      }
    } catch {
      setPlaying(null);
    }
  }, []);

  useEffect(() => {
    /* deferred so the effect body never sets state synchronously */
    const t = window.setTimeout(() => void refresh(), 0);
    const iv = window.setInterval(() => void refresh(), 10000);
    return () => {
      window.clearTimeout(t);
      window.clearInterval(iv);
    };
  }, [refresh]);

  const act = useCallback(
    async (action: string, label: string) => {
      setBusy(label);
      setErr(null);
      const ok = await postRadioDesk({ action });
      if (!ok) setErr("the radio refused that — check the connection and try again");
      await refresh();
      setBusy(null);
    },
    [refresh],
  );

  const status =
    playing === null
      ? "the radio clock is unreachable right now"
      : playing
        ? "ON AIR — every listener hears the same song at the same spot"
        : "HELD — every listener is paused at the same spot";

  return (
    <section className="mb-6 rounded-2xl border border-sky-300/20 bg-sky-400/[0.06] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[8.5px] font-light uppercase tracking-[0.26em] text-sky-200/70">
            The room · global control
          </p>
          <p className="mt-1.5 font-mono text-[10px] font-light tracking-[0.05em] text-white/70">
            <span
              className={`mr-2 inline-block h-1.5 w-1.5 rounded-full align-middle ${
                playing === null ? "bg-white/30" : playing ? "bg-emerald-300 stc-soft-pulse" : "bg-amber-300"
              }`}
            />
            {status}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            onClick={() => void act("pause", "pause")}
            disabled={busy !== null || playing === false}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-4 py-2 font-mono text-[10px] font-light tracking-[0.08em] text-white/80 transition hover:bg-white/[0.14] active:scale-[0.97] disabled:opacity-35"
          >
            {busy === "pause" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Pause className="h-3.5 w-3.5" />}
            pause for everyone
          </button>
          <button
            onClick={() => void act("resume", "resume")}
            disabled={busy !== null || playing === true}
            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/25 bg-emerald-400/10 px-4 py-2 font-mono text-[10px] font-light tracking-[0.08em] text-emerald-200 transition hover:bg-emerald-400/20 active:scale-[0.97] disabled:opacity-35"
          >
            {busy === "resume" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            resume for everyone
          </button>
        </div>
      </div>

      <label className="mt-3.5 flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5">
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 font-mono text-[10px] font-light tracking-[0.05em] text-white/80">
            <Repeat1 className="h-3.5 w-3.5 text-sky-200" />
            loop ONE song only — the published slot 1
          </span>
          <span className="mt-1 block truncate font-mono text-[8.5px] font-light uppercase tracking-[0.14em] text-frost/35">
            the room loops the PUBLISHED first slot — reorder + Publish above to choose the song
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {busy === "loop" && <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-200" />}
          <input
            type="checkbox"
            checked={loopOne}
            onChange={(e) => void act(e.target.checked ? "loop-one" : "loop-all", "loop")}
            className="h-4 w-4 accent-[#7ea6ff]"
            aria-label="Loop one song only"
          />
        </span>
      </label>

      <p className="mt-3 font-mono text-[8.5px] font-light leading-relaxed tracking-[0.14em] text-frost/30">
        these buttons + Publish are the ONLY things that move the listeners —
        the preview card&apos;s transport stays on your machine
      </p>

      {err && <p className="mt-2.5 font-mono text-[9.5px] font-light tracking-[0.05em] text-rose-300">{err}</p>}
    </section>
  );
}

export function AdminMusicStudio({ settings }: { settings: MusicSettings }) {
  /* the studio's own engine instance — a LOCAL preview player (v2.9.15.37):
     sync off — it never joins the radio clock, nothing auto-loads (the
     no-first-song-flash rule, studio edition), and every transport move
     stays on this machine */
  const tracks = useMemo(() => parseMusicPlaylist(settings.playlist), [settings.playlist]);
  const hostRef = useRef<HTMLDivElement | null>(null);

  const volume = useMemo(() => {
    const n = Number(settings.volume);
    return Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : 80;
  }, [settings.volume]);

  const engine = useRadioEngine({
    tracks,
    volume,
    soundWanted: settings.muted !== "true",
    /* v2.9.15.37 — the preview engine: no radio follow, no polls, no desk
       writes; the desk flag keeps the offline test hooks (injections,
       simulated backend) exactly as before */
    sync: false,
    desk: true,
    hostRef,
  }) as RadioEngine;

  const hasPlaylist = engine.queue.length > 0;

  return (
    <div
      className="mt-7 rounded-[22px] border border-white/10 bg-black/40 p-4 sm:p-6"
      style={{
        background:
          "radial-gradient(120% 120% at 50% 0%, rgba(27,70,200,0.14) 0%, rgba(4,8,28,0.65) 55%, rgba(1,3,11,0.85) 100%)",
      }}
    >
      <p className="mb-5 font-mono text-[9px] font-light uppercase tracking-[0.26em] text-white/35">
        Engine studio — the live engine runs right here so errors surface where they can be fixed
      </p>
      {/* v2.9.15.37 — the card is a PREVIEW of the DRAFT: check edits locally,
          publish moves the room. Nothing here hits the radio unless the
          owner presses the room's own controls below. */}
      <p className="mb-5 rounded-xl border border-sky-300/20 bg-sky-400/[0.06] px-3.5 py-2.5 font-mono text-[9.5px] font-light leading-relaxed tracking-[0.05em] text-sky-100/75">
        The card below is a PREVIEW of your playlist draft — play · pause ·
        skip · restart · drag · row-picks all stay on YOUR machine (zero
        radio writes, zero DB hits). Visitors hear the PUBLISHED playlist and
        only move when you press Publish — or use the room&apos;s own
        pause / resume / loop controls in the global block.
      </p>
      {hasPlaylist ? (
        <div className="grid gap-5 lg:grid-cols-[min(342px,100%)_1fr] lg:items-start">
          <div className="overflow-x-auto pb-1">
            <MusicStudioCard engine={engine} hostRef={hostRef} />
            <p className="mt-3 px-1 font-mono text-[8.5px] font-light uppercase leading-relaxed tracking-[0.2em] text-frost/30">
              the card is a preview — its transport never touches the room ·
              publish above moves every listener
            </p>
          </div>
          <div className="stc-thin-scroll max-h-[560px] overflow-y-auto rounded-[22px] border border-white/8 bg-white/[0.02] p-4 sm:p-5">
            <GlobalRadioControl />
            <MusicTestSections engine={engine} />
          </div>
        </div>
      ) : (
        <p className="rounded-2xl border border-dashed border-white/12 px-4 py-8 text-center font-mono text-[10px] uppercase leading-relaxed tracking-[0.2em] text-white/30">
          the studio starts once the playlist draft has at least one song —
          add links above first
        </p>
      )}
    </div>
  );
}
