"use client";

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * LAUNCH MUSIC — THE PRE-LAUNCH RADIO STICKER (v2.9.15.34)
 * The owner's prototype player, tightened to his final spec:
 *
 *  · THE STICKER — one glass sticker bottom-right that MORPHS between the
 *    compact pill (300×60) and the full player card (342×404) with the
 *    prototype's springy cubic-bezier(0.32,1.3,0.36,1). The YouTube iframe
 *    lives inside the always-mounted card face, so morphing never reloads
 *    the video.
 *  · VISITOR CONTROLS — mute / unmute ONLY. No play, no pause, no next,
 *    no previous for visitors (the transport exists only on the ADMIN
 *    studio card — where it drives the WHOLE room). v2.9.15.33: the pill
 *    speaker no longer opens the card, and the card's video face can no
 *    longer bury its own close / cover buttons (z-order fix).
 *  · THE WELCOME GATE — v2.9.15.34: the countdown page first shows
 *    "Welcome" + Enter; the radio is ALREADY streaming muted underneath,
 *    so the Enter press only RESUMES or UNMUTES that live player in place
 *    — never a fresh start (the owner: "ara player eka thiyenne eka resume
 *    or unmute wenna one"). Muting melts the volume OUT smoothly. The
 *    gate is an admin switch.
 *  · THE PUBLISHING SEEK — v2.9.15.34: on the admin studio card the
 *    progress rail is DRAGGABLE — the owner drags it to where the song
 *    should play and releases; POST /api/music/now {action:"seek",
 *    videoId, offset} re-anchors the GLOBAL radio and every listener
 *    lands there (the desk-follow detects the anchor change instantly).
 *    Queue rows in the test panel play their song for everyone too.
 *  · FULL MARQUEE — long song names scroll continuously (a seamless
 *    two-copy loop) instead of truncating.
 *  · GLOBAL RADIO SYNC — the owner's spec: every visitor hears the SAME
 *    song at the SAME play-time. v2.9.15.36 reshaped the clock around two
 *    new rules: THE QUEUE IS SECRET (the API answers with the ACTIVE TRACK
 *    ONLY — the client never learns what plays next; at a track end it
 *    asks the radio for the room's spot with ?prev=<id>) and THE LIMITS
 *    ARE PROTECTED (the snapshot is Edge-cached with s-maxage + SWR; the
 *    play-head is interpolated locally from startEpoch + a tiny clock
 *    ping; listeners do a LIGHTWEIGHT version check on an interval and
 *    when the tab becomes visible — updating only when the version
 *    token moved). The desk's pause / resume / skip / restart still reach
 *    every listener through that version check, the playlist auto-loops
 *    forever, and loop-one makes the whole room loop slot 1.
 *  · NO FIRST-SONG FLASH — the player boots in a "Syncing…" state and
 *    loads NOTHING until the radio's active track arrives (the owner:
 *    "default widihata playlist eke palaweni sinduwa load karanna ho
 *    play karanna ho epa"). If the clock is unreachable it keeps
 *    tuning and retrying — it never guesses.
 *  · SEALED QUEUE — the visitor UI never shows upcoming titles; only the
 *    confirmed live track (and now the NETWORK never carries them either).
 *    Resilience is intact: 4.5s start budget → muted retry → auto-skip
 *    (max 4 in a row → safe halt), failed-id flags, a 10s stall watchdog,
 *    and the skip is now room-wide on the server (2 reports → the anchor
 *    rebases past the dead slot; 4 consecutive → the radio halts itself).
 *  · THE FINALE — when the countdown hits zero the music FADES OUT
 *    smoothly, the sticker melts away, and the Explore pill takes the
 *    stage exactly as before.
 *  · TEST PANEL — moved OFF the public page entirely. Every feature (the
 *    telemetry, failure injection, the internal queue, the log and the
 *    resilience controls) now lives in the ADMIN music studio
 *    (Admin → Preloaders → Launch music) with its own engine instance.
 *
 *  · v2.9.15.37 — THE SEAMLESS LOOP + THE HONEST WRAP (the owner: "eka
 *    sinduwak loop dammama podi aulak enawa — song eka end unata passe
 *    syncing witharai watenne loop wenne na"): the radio's clock LOOPS
 *    (loop-one wraps the single slot forever; loop-all wraps the cycle
 *    back to slot 1) but the payload's startEpoch never moves — the
 *    client's epoch math ran past the slot's end forever, so every loop
 *    restart landed at the song's LAST second, ended again, and
 *    boundary-asked in an endless "Syncing…" loop. The fix: (a) the join
 *    is WRAP-AWARE — past-the-end epoch math + an inside-the-slot server
 *    offset means the clock looped → land on the server's honest wrapped
 *    spot (+ the snapshot's staleness) and RE-DERIVE the iteration's
 *    epoch locally, so the client math is bounded again (no queue, no
 *    cycle length, no server write ever crosses the wire); (b) loop-one
 *    ENDS seamlessly — the ENDED event rolls the player back to the top
 *    IN PLACE (seek + play, no ask, no reload, no Syncing flash); (c) the
 *    drift math wraps with the clock when loop-one is on.
 *
 *  · v2.9.15.37 — THE STUDIO CARD IS A PREVIEW, NOT THE DESK (the owner:
 *    "admin eke preview player eke play ekai, song eka ehema pause karoth
 *    song ekak select karoth ehema eka realtime userge update wenawa —
 *    ethakota database limits, vercel limits case wenawa — publish
 *    dunnama witharak userslata update wenna hadanna"): every transport
 *    move on the admin studio card — play, pause, skip, restart, rail
 *    drags, queue-row picks — stays LOCAL (zero radio writes, zero DB
 *    hits). The room moves ONLY on Publish (the playlist editor) or the
 *    desk's explicit global controls (pause/resume for everyone + the
 *    loop switch). The studio engine no longer follows the radio clock
 *    (sync off: no boot join, no polls) and previews the DRAFT playlist,
 *    so edits can be checked before they go live.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Disc3,
  FlaskConical,
  Image as ImageIcon,
  Lock,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Video,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import {
  parseMusicPlaylist,
  thumbUrl,
  tidyArtist,
  tidyTitle,
  type MusicTrack,
} from "@/lib/music-track";

export { parseMusicPlaylist } from "@/lib/music-track";
export type { MusicTrack } from "@/lib/music-track";

export type MusicSettings = {
  enabled: string;
  /** JSON array of MusicTrack (see siteMusicPlaylist in cms-defaults). */
  playlist: string;
  volume: string;
  /** "true" = keep sound off until the visitor taps for sound;
      "false" (default) = the player fights to start with sound. */
  muted: string;
  /** v2.9.15.33 — "true" = the WELCOME GATE owns the first sound: the
      countdown page shows Welcome + Enter and the Enter click fades the
      radio in; "false"/absent = the first-tap-anywhere fight as before. */
  welcome?: string;
};

export type RadioEngine = ReturnType<typeof useRadioEngine>;

/* ── tuning (ported from the prototype engine) ─────────────────────────── */

const MAX_CONSECUTIVE_AUTO_SKIPS = 4;
const PLAY_TIMEOUT_MS = 4500; // first attempt
const MUTED_RETRY_TIMEOUT_MS = 3500; // muted fallback attempt
const RESUME_TIMEOUT_MS = 4000;
/** started but the clock never advances for this long → dead slot */
const STALL_WATCHDOG_MS = 10000;

/* v2.9.15.36 — the radio's network diet (the owner: "users lata nithara
   poll kalakaranna epa"): the cached snapshot collapses a whole region's
   listeners into a handful of origin invocations, and each listener only
   checks the version token on an interval + when the tab wakes up. */
const RADIO_BOOT_RETRIES = 3; // the fast boot burst before the slow backoff
const RADIO_BOOT_RETRY_MS = 700;
const VISITOR_POLL_MS = 60_000; // the lightweight check (rides the Edge cache)
const DESK_POLL_MS = 12_000; // the studio's tighter follow (one listener)
const VISIBILITY_THROTTLE_MS = 10_000;
const SKEW_REFRESH_EVERY = 5; // polls between clock-ping recalibrations
const END_GRACE_S = 3; // past-duration grace before a proactive boundary ask
const DRIFT_HEAL_S = 8; // the local drift tolerance (kept from v2.9.15.32)
const BOUNDARY_RETRIES = 4;
const BOUNDARY_RETRY_MS = 900;

/* sticker geometry (the prototype's numbers) */
const COLLAPSED_W = 300;
const COLLAPSED_H = 60;
const EXPANDED_W = 342;
const EXPANDED_H = 404;

type Phase = "idle" | "loading" | "playing" | "paused" | "halted";
type LogKind = "ok" | "warn" | "error" | "info";
type LogEntry = { key: number; at: string; kind: LogKind; code: string; detail: string; videoId?: string };
/** the internal queue slot — carries the test-panel hooks nobody else sees */
type EngineTrack = MusicTrack & { label?: string; stallMs?: number; broken?: boolean };
type NowPlaying = { videoId: string; title: string; artist: string; thumb: string };

/* v2.9.15.36 — the radio snapshot's shape: the ACTIVE TRACK ONLY. No
   playlist, no next slot, no cycle length ever crosses the wire. */
type RadioTrackPayload = {
  videoId: string;
  title: string;
  artist: string;
  thumb: string;
  duration: number;
  /** server epoch ms this slot began — cache-stable, skew-correctable. */
  startEpoch: number;
  /** the play-head at serverTime (the frozen value while the desk holds). */
  offset: number;
  estimated: boolean;
};
type RadioNow = {
  ok: boolean;
  reason?: string;
  serverTime?: number;
  version?: string;
  playing?: boolean;
  loopOne?: boolean;
  halted?: boolean;
  track?: RadioTrackPayload | null;
  /* ?admin=1 only (no-store, desk-guarded) */
  slot?: number;
  total?: number;
  cycle?: number;
  skips?: number;
  fails?: Record<string, number>;
};
/** the ONE track the engine holds — everything else stays on the server. */
type LiveTrack = EngineTrack & {
  fromRadio: boolean;
  durationS: number;
  startEpoch: number;
  /** v2.9.15.37 — the room loops this slot (loop-one): the client's
      epoch math wraps with the clock and the ENDED event loops locally. */
  loopOne?: boolean;
};

type YTPlayer = {
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  loadVideoById: (id: string) => void;
  mute: () => void;
  unMute: () => void;
  isMuted?: () => boolean;
  getVolume?: () => number;
  setVolume: (v: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number | undefined;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  destroy: () => void;
};
type YTPlayerEvent = { target: YTPlayer; data?: number };
type YTNamespace = {
  Player: new (el: HTMLElement, opts: Record<string, unknown>) => YTPlayer;
  PlayerState: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
    UNSTARTED: number;
  };
};

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

/* ── helpers ───────────────────────────────────────────────────────────── */

function fmtTime(s: number): string {
  if (!Number.isFinite(s) || s <= 0) return "0:00";
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
}

/** The visitor's old explicit mute key (v2.9.15.30) — honored, never fought. */
function readStoredMute(): boolean {
  try {
    return localStorage.getItem("stc-music-muted") === "1";
  } catch {
    return false;
  }
}
function clearStoredMute() {
  try {
    localStorage.removeItem("stc-music-muted");
  } catch {
    /* never fatal */
  }
}

/* The IFrame API loader — one script tag per page, one shared promise. */
let ytApiPromise: Promise<boolean> | null = null;
function loadYouTubeApi(timeoutMs = 7000): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.YT?.Player) return Promise.resolve(true);
  if (!ytApiPromise) {
    ytApiPromise = new Promise<boolean>((resolve) => {
      let settled = false;
      const done = (ok: boolean) => {
        if (!settled) {
          settled = true;
          ytApiPromise = null; /* allow a retry after a timeout */
          resolve(ok);
        }
      };
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        try {
          prev?.();
        } catch {
          /* another loader's callback — never fatal */
        }
        done(!!window.YT?.Player);
      };
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      s.async = true;
      s.onerror = () => done(false);
      document.head.appendChild(s);
      /* failsafe — a blocked network must not hang the player forever */
      window.setTimeout(() => done(!!window.YT?.Player), timeoutMs);
    });
  }
  return ytApiPromise;
}

function describeYtError(code: number): string {
  switch (code) {
    case 2:
      return "invalid video id";
    case 5:
      return "html5 player error";
    case 100:
      return "video removed / does not exist";
    case 101:
      return "embed disabled by owner";
    case 150:
      return "embed restricted by owner";
    default:
      return `unknown yt error ${code}`;
  }
}

/** Failure presets the test panel can inject into the live queue. */
const BROKEN_PRESETS: { key: string; videoId: string; note: string }[] = [
  { key: "dead-id", videoId: "bbbbbbbbbbb", note: "non-existent id → yt error 100" },
  { key: "private", videoId: "ccccccccccc", note: "private / removed video" },
  { key: "malformed", videoId: "###", note: "malformed id → yt error 2" },
];

/* ═════════════════════════════════════════════════════════════════════════
   THE RADIO ENGINE — ported from the owner's prototype hook
   (exported for the ADMIN music studio — the public page only mounts it
   through <LaunchMusicPlayer />)
   ═════════════════════════════════════════════════════════════════════════ */

export function useRadioEngine(opts: {
  tracks: MusicTrack[];
  volume: number;
  soundWanted: boolean;
  /** the global radio sync — everyone hears the same song at the same spot */
  sync: boolean;
  /** v2.9.15.36 — true = the ADMIN STUDIO engine: it may fall back to its
      local queue when the clock is unreachable, polls tighter and reads
      the desk-only telemetry. Visitors never set this. */
  desk?: boolean;
  /** v2.9.15.33 — the WELCOME GATE holds the sound: the engine boots muted
      and never fights for audio until Enter calls enterSound() itself. */
  deferSound?: boolean;
  hostRef: React.RefObject<HTMLDivElement | null>;
}) {
  const { tracks, volume, soundWanted, sync, desk, deferSound, hostRef } = opts;

  /* public UI state */
  const [phase, setPhase] = useState<Phase>("idle");
  const [confirmed, setConfirmed] = useState<NowPlaying | null>(null);
  const [progress, setProgress] = useState({ current: 0, duration: 0 });
  const [showVideo, setShowVideo] = useState(false);
  /** is the audio muted right now — drives the "Tap for sound" chip */
  const [mutedNow, setMutedNow] = useState(true);
  /** v2.9.15.36 — the boot state: NOTHING is loaded until the radio's
      active track arrives (the owner: no first-song flash, ever). */
  const [syncing, setSyncing] = useState(true);
  /** v2.9.15.36 — the radio answered but has nothing published (standby). */
  const [standby, setStandby] = useState(false);
  /** v2.9.15.36 — the ROOM-WIDE skip cap tripped on the server. */
  const [roomHalted, setRoomHalted] = useState(false);
  const [roomSkips, setRoomSkips] = useState(0);

  /* admin / test-panel state (never rendered for visitors) */
  const [queue, setQueue] = useState<EngineTrack[]>(() => tracks.map((t) => ({ ...t })));
  const [cursor, setCursor] = useState(0);
  const [consecutive, setConsecutive] = useState(0);
  const [failedIds, setFailedIds] = useState<string[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [note, setNote] = useState("standby — awaiting listener");
  const [playerState, setPlayerState] = useState("—");
  const [simulated, setSimulated] = useState(false);
  const [apiFailed, setApiFailed] = useState(false);
  const [plays, setPlays] = useState(0);
  const [skips, setSkips] = useState(0);
  /** the radio-sync status line — the admin studio surfaces it */
  const [syncLabel, setSyncLabel] = useState("…");
  /** v2.9.15.33 — the DESK holds the radio: every listener is paused */
  const [radioHeld, setRadioHeld] = useState(false);

  /* refs */
  const playerRef = useRef<YTPlayer | null>(null);
  const playerFailedRef = useRef(false);
  const freshRef = useRef(false);
  const stallWatchRef = useRef(0);
  const lastPosRef = useRef(0);
  const gateRef = useRef<{ settled: boolean; resolve: (ok: boolean) => void; reject: (code: string) => void; timer: number } | null>(null);
  const runIdRef = useRef(0);
  const queueRef = useRef<EngineTrack[]>(queue);
  const cursorRef = useRef(0);
  const consecutiveRef = useRef(0);
  const failedRef = useRef<Set<string>>(new Set());
  /** fail reports posted this session — once per id, never re-flooded */
  const failReportedRef = useRef<Set<string>>(new Set());
  const simulatedRef = useRef(false);
  const simTimerRef = useRef<number | null>(null);
  const simClockRef = useRef(0);
  const volumeRef = useRef(volume);
  const soundWantedRef = useRef(soundWanted);
  const visitorMutedRef = useRef(false);
  const tracksRef = useRef(tracks);
  const deskRef = useRef(!!desk);
  /** the phase mirror — callbacks read it without re-wiring their deps */
  const phaseRef = useRef<Phase>("idle");
  /** the seek target for the track that is starting */
  const pendingSeekRef = useRef<number | null>(null);
  /** guards against overlapping radio fetches (boot / boundary / tick) */
  const radioBusyRef = useRef(false);
  const checkBusyRef = useRef(false);
  const lastCheckAtRef = useRef(0);
  const lastHealAtRef = useRef(0);
  /** v2.9.15.36 — the radio's client state: skew, version, the live track */
  const skewRef = useRef<number | null>(null);
  const lastVersionRef = useRef<string>("");
  const liveRef = useRef<LiveTrack | null>(null);
  const pollCountRef = useRef(0);
  /** durations reported this session — one POST per videoId */
  const reportedRef = useRef<Set<string>>(new Set());
  /** v2.9.15.33 — the sound ramp (fade-in / fade-out) timer */
  const rampRef = useRef<number | null>(null);
  /** v2.9.15.33 — the welcome gate arms the fade-in for the next settle */
  const armEnterRef = useRef(false);
  /** v2.9.15.33 — pause the slot as soon as it settles (the desk is holding) */
  const pendingPauseRef = useRef(false);
  /** v2.9.15.33 — WHY the engine is paused: "radio" = the desk paused it
      (auto-resume follows the desk), "local" = the studio transport,
      "finale" = the countdown reached zero (never auto-resumed). */
  const pauseCauseRef = useRef<"radio" | "local" | "finale">("local");
  /** v2.9.15.33 — the welcome gate is up: never fight for sound */
  const deferSoundRef = useRef(false);
  /** the ENDED path — re-joins the global radio (swapped every render) */
  const resyncRef = useRef<() => void>(() => {});
  const attemptRef = useRef<(track: EngineTrack, runId: number, attemptNo: number) => Promise<void>>(async () => {});
  const beginRef = useRef<(index: number) => void>(() => {});
  /* v2.9.15.36 — the radio loop's forward declarations (fresh every render) */
  const nextFromRef = useRef<(track: LiveTrack | null) => void>(() => {});
  const applyRef = useRef<(s: RadioNow, force: boolean) => void>(() => {});
  const bootRef = useRef<() => void>(() => {});
  const handlersRef = useRef<{
    state: (d: number | undefined) => void;
    error: (d: number | undefined) => void;
  }>({
    state: () => {},
    error: () => {},
  });

  /* refs stay in sync after commit — never written during render */
  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);
  useEffect(() => {
    tracksRef.current = tracks;
  }, [tracks]);
  useEffect(() => {
    volumeRef.current = volume;
  }, [volume]);
  useEffect(() => {
    soundWantedRef.current = soundWanted;
  }, [soundWanted]);
  useEffect(() => {
    deferSoundRef.current = !!deferSound;
  }, [deferSound]);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    deskRef.current = !!desk;
  }, [desk]);

  /* the visitor's stored mute choice (the v2.9.15.30 key) — honored, never
     fought; the visitor can still unmute with the speaker button */
  useEffect(() => {
    visitorMutedRef.current = readStoredMute();
    if (visitorMutedRef.current) {
      setMutedNow(true);
    }
  }, []);

  const pushLog = useCallback((kind: LogKind, code: string, detail: string, videoId?: string) => {
    setLogs((l) =>
      [
        {
          key: Date.now() + Math.random(),
          at: new Date().toLocaleTimeString([], { hour12: false }),
          kind,
          code,
          detail,
          videoId,
        },
        ...l,
      ].slice(0, 60),
    );
  }, []);

  /* ── gate: resolves true on PLAYING, rejects on a yt error ── */

  const clearGate = useCallback(() => {
    const g = gateRef.current;
    if (g && !g.settled) {
      g.settled = true;
      window.clearTimeout(g.timer);
    }
    gateRef.current = null;
  }, []);

  const openGate = useCallback(
    (ms: number) =>
      new Promise<boolean>((resolve, reject) => {
        clearGate();
        const gate = {
          settled: false,
          resolve: (ok: boolean) => {
            if (gate.settled) return;
            gate.settled = true;
            window.clearTimeout(gate.timer);
            resolve(ok);
          },
          reject: (code: string) => {
            if (gate.settled) return;
            gate.settled = true;
            window.clearTimeout(gate.timer);
            reject(code);
          },
          timer: window.setTimeout(() => resolve(false), ms),
        };
        gateRef.current = gate;
      }),
    [clearGate],
  );

  const interrupt = useCallback(() => {
    runIdRef.current += 1;
    clearGate();
    if (simTimerRef.current) {
      window.clearInterval(simTimerRef.current);
      simTimerRef.current = null;
    }
  }, [clearGate]);

  /* ── the sound fight (the muted start is the guaranteed autoplay) ── */

  /* ── v2.9.15.33 — THE SMOOTH RAMPS (the owner's fades) ──
     Unmuting glides the volume up from silence; muting melts it down and
     only then silences the stream. No clicks, no jumps. */

  const clearRamp = useCallback(() => {
    if (rampRef.current != null) {
      window.clearInterval(rampRef.current);
      rampRef.current = null;
    }
  }, []);

  const rampVolume = useCallback(
    (from: number, to: number, ms: number) => {
      clearRamp();
      const p = playerRef.current;
      if (!p) return;
      const cl = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
      try {
        p.setVolume(cl(from));
      } catch {
        return;
      }
      const steps = Math.max(4, Math.round(ms / 90));
      let i = 0;
      rampRef.current = window.setInterval(() => {
        i += 1;
        try {
          playerRef.current?.setVolume(cl(from + (to - from) * (i / steps)));
        } catch {
          /* never fatal */
        }
        if (i >= steps) {
          clearRamp();
          try {
            playerRef.current?.setVolume(cl(to));
          } catch {
            /* ignore */
          }
        }
      }, Math.max(60, Math.round(ms / steps)));
    },
    [clearRamp],
  );

  /** the sound comes up GENTLY — unmute at zero and glide to the target. */
  const fadeSoundIn = useCallback(
    (why: string) => {
      /* the choice sticks even before a player exists (idle boot) */
      visitorMutedRef.current = false;
      clearStoredMute();
      armEnterRef.current = false;
      setMutedNow(false);
      const p = playerRef.current;
      if (!p || simulatedRef.current) return;
      try {
        p.unMute();
        p.playVideo();
        rampVolume(0, volumeRef.current, 1500);
        pushLog("ok", "sound", `${why} — the radio fades in`, queueRef.current[cursorRef.current]?.videoId);
      } catch {
        /* never fatal */
      }
    },
    [pushLog, rampVolume],
  );

  const grabSound = useCallback((why: string) => fadeSoundIn(why), [fadeSoundIn]);

  /* Any tap / key press anywhere on the page is a real gesture — the exact
     moment browsers allow sound. Only fires while the fight is ARMED (the
     admin wants sound and the visitor never muted it themselves). */
  useEffect(() => {
    const onGesture = () => {
      if (!soundWanted) return;
      if (deferSoundRef.current) return; /* the welcome gate owns the first sound */
      if (visitorMutedRef.current) return;
      if (!mutedNow) return;
      grabSound("first tap on the page");
    };
    window.addEventListener("pointerdown", onGesture, { capture: true });
    window.addEventListener("keydown", onGesture, { capture: true });
    window.addEventListener("touchstart", onGesture, { capture: true });
    return () => {
      window.removeEventListener("pointerdown", onGesture, { capture: true });
      window.removeEventListener("keydown", onGesture, { capture: true });
      window.removeEventListener("touchstart", onGesture, { capture: true });
    };
  }, [grabSound, mutedNow, soundWanted]);

  /* ── failure / advance ── */

  const markFailed = useCallback((id: string) => {
    if (failedRef.current.has(id)) return;
    failedRef.current.add(id);
    setFailedIds(Array.from(failedRef.current));
  }, []);

  const findNextIndex = useCallback(() => {
    const q = queueRef.current;
    const n = q.length;
    if (n === 0) return -1;
    for (let i = 1; i <= n; i++) {
      const idx = (cursorRef.current + i) % n;
      if (!failedRef.current.has(q[idx].videoId)) return idx;
    }
    return -1;
  }, []);

  const halt = useCallback(
    (reason: string) => {
      interrupt();
      setPhase("halted");
      setNote(
        reason === "skip_cap"
          ? "halted — consecutive skip cap reached — tap to retry"
          : reason === "radio_unreachable"
            ? "the radio clock is unreachable — tap to retry"
            : reason === "queue_exhausted"
              ? "halted — every slot failed"
              : "halted — end of secret queue",
      );
    },
    [interrupt],
  );

  const fail = useCallback(
    (track: EngineTrack, code: string, detail: string, runId: number) => {
      if (runIdRef.current !== runId) return;
      markFailed(track.videoId);
      const next = consecutiveRef.current + 1;
      consecutiveRef.current = next;
      setConsecutive(next);
      pushLog("error", code, `auto-skip ${next}/${MAX_CONSECUTIVE_AUTO_SKIPS} — ${detail}`, track.videoId);
      /* silence the dead slot immediately so no stale PLAYING event can
         leak into the next attempt */
      try {
        playerRef.current?.stopVideo();
      } catch {
        /* ignore */
      }
      if (next >= MAX_CONSECUTIVE_AUTO_SKIPS) {
        pushLog("warn", "skip_cap", "loop protection engaged — playback halted", track.videoId);
        halt("skip_cap");
        return;
      }
      setSkips((s) => s + 1);
      /* v2.9.15.36 — THE RADIO OWNS THE QUEUE: a radio track fails SILENTLY
         into a boundary ask — no error UI, no local guess (the owner's
         rules 3 + 4). The fail report goes first so the server can move
         the whole room past the dead slot; only the desk's local test
         paths still advance through the local queue. */
      if (sync && !simulatedRef.current && (track as LiveTrack).fromRadio) {
        if (!failReportedRef.current.has(track.videoId)) {
          failReportedRef.current.add(track.videoId);
          void fetch("/api/music/report", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ videoId: track.videoId, fail: true }),
          }).catch(() => {
            /* never fatal */
          });
        }
        nextFromRef.current(track as LiveTrack);
        return;
      }
      const idx = findNextIndex();
      if (idx < 0) {
        pushLog("warn", "queue_exhausted", "no playable slots remain");
        halt("queue_exhausted");
        return;
      }
      beginRef.current(idx);
    },
    [findNextIndex, halt, markFailed, pushLog, sync],
  );

  const succeed = useCallback(
    (track: EngineTrack, runId: number, mutedFallback: boolean) => {
      if (runIdRef.current !== runId) return;
      consecutiveRef.current = 0;
      setConsecutive(0);
      setPhase("playing");
      setNote(`slot ${cursorRef.current + 1} live`);
      setPlays((p) => p + 1);
      pushLog("ok", "playing", mutedFallback ? "started (muted fallback)" : "started", track.videoId);
      /* the sealed queue: metadata comes from the admin-resolved playlist,
         tidied for display — the visitor only ever sees the live track */
      setConfirmed({
        videoId: track.videoId,
        title: tidyTitle(track.title) || track.title || "Now Playing",
        artist: tidyArtist(track.artist) || track.artist || "Unknown artist",
        thumb: track.thumb || thumbUrl(track.videoId),
      });
      if (mutedFallback) {
        setMutedNow(true);
        if (soundWantedRef.current && !visitorMutedRef.current) {
          pushLog(
            "warn",
            "sound",
            deferSoundRef.current
              ? "the welcome gate holds the sound — the Enter press brings it in"
              : "autoplay sound was blocked — tap for sound (or any tap on the page)",
            track.videoId,
          );
        }
      }
      /* the radio join: the server said this slot starts at a specific
         spot — slide into it once playback has settled. */
      if (pendingSeekRef.current != null && !simulatedRef.current) {
        const seek = pendingSeekRef.current;
        pendingSeekRef.current = null;
        window.setTimeout(() => {
          try {
            const p = playerRef.current;
            if (!p) return;
            const dur = p.getDuration?.() ?? 0;
            const target = dur > 4 ? Math.min(seek, dur - 1.2) : seek;
            if (target > 0.5) {
              p.seekTo(target, true);
              pushLog("info", "seek", `joined the global radio at ${fmtTime(target)}`, track.videoId);
            }
          } catch {
            /* never fatal */
          }
        }, 700);
      }
      /* v2.9.15.33 — the desk was HOLDING the radio when this slot joined:
         settle first, then pause in step with everybody else. */
      if (pendingPauseRef.current && !simulatedRef.current) {
        pendingPauseRef.current = false;
        pauseCauseRef.current = "radio";
        setRadioHeld(true);
        window.setTimeout(() => {
          try {
            playerRef.current?.pauseVideo();
          } catch {
            /* ignore */
          }
          setPhase((ph) => (ph === "playing" ? "paused" : ph));
          setNote("the radio is held — the studio will resume it");
        }, 1000);
      }
      /* v2.9.15.33 — the Enter press landed before the player existed:
         the fade-in waits here and fires the moment the slot settles. */
      if (armEnterRef.current && !simulatedRef.current) {
        window.setTimeout(() => fadeSoundIn("welcome enter"), 500);
      }
    },
    [fadeSoundIn, pushLog],
  );

  /* ── the player bootstrap (on demand, prototype style) ── */

  const ensurePlayer = useCallback(async (): Promise<YTPlayer> => {
    if (simulatedRef.current) throw new Error("simulated");
    if (playerRef.current) return playerRef.current;
    if (playerFailedRef.current) throw new Error("player_unavailable");

    const host = hostRef.current;
    if (!host) throw new Error("no_host");

    const ok = await loadYouTubeApi();
    if (simulatedRef.current) throw new Error("simulated");
    if (!ok || !window.YT?.Player) {
      playerFailedRef.current = true;
      setApiFailed(true);
      throw new Error("iframe_api_blocked");
    }

    const mount = document.createElement("div");
    mount.style.width = "100%";
    mount.style.height = "100%";
    host.appendChild(mount);

    return await new Promise<YTPlayer>((resolve, reject) => {
      let created: YTPlayer | null = null;
      const bail = (msg: string) => {
        if (!created) playerFailedRef.current = true;
        reject(new Error(msg));
      };
      const timer = window.setTimeout(() => bail("player_ready_timeout"), 9000);
      try {
        created = new window.YT!.Player(mount, {
          width: "100%",
          height: "100%",
          playerVars: {
            autoplay: 1,
            /* ALWAYS start muted — the guaranteed autoplay; the sound fight
               happens through the API right after. */
            mute: 1,
            controls: 0,
            disablekb: 1,
            modestbranding: 1,
            rel: 0,
            playsinline: 1,
            iv_load_policy: 3,
            fs: 0,
          },
          events: {
            onReady: (e: YTPlayerEvent) => {
              window.clearTimeout(timer);
              try {
                const iframe = host.querySelector("iframe");
                iframe?.setAttribute("allow", "autoplay; encrypted-media; playsinline; picture-in-picture");
                iframe?.setAttribute("title", "Pre-launch radio audio");
              } catch {
                /* ignore */
              }
              playerRef.current = created;
              freshRef.current = true;
              try {
                e.target.setVolume(volumeRef.current);
                e.target.mute();
                e.target.playVideo();
              } catch {
                /* never fatal */
              }
              /* first honest chance for sound: the browser may grant
                 unmuted autoplay to a returning visitor. The WELCOME GATE
                 holds this back — the Enter click brings the sound in. */
              if (soundWantedRef.current && !visitorMutedRef.current && !deferSoundRef.current) {
                window.setTimeout(() => {
                  grabSound("sound at start");
                }, 350);
              }
              /* the probe: if the sound stayed blocked, make sure the muted
                 playback is still rolling and leave the chip armed. */
              window.setTimeout(() => {
                try {
                  const target = playerRef.current;
                  if (!target) return;
                  if (target.getPlayerState() !== 1) {
                    target.mute();
                    target.playVideo();
                    setMutedNow(true);
                  } else if (target.isMuted?.()) {
                    setMutedNow(true);
                    if (soundWantedRef.current && !visitorMutedRef.current) {
                      pushLog("warn", "sound", "autoplay sound was blocked — tap for sound (or any tap on the page)");
                    }
                  }
                } catch {
                  /* never fatal */
                }
              }, 1600);
              resolve(created as YTPlayer);
            },
            onStateChange: (e: YTPlayerEvent) => handlersRef.current.state(e.data),
            onError: (e: YTPlayerEvent) => handlersRef.current.error(e.data),
          },
        });
      } catch (err) {
        window.clearTimeout(timer);
        bail(String((err as Error)?.message ?? err));
      }
    });
  }, [grabSound, hostRef, pushLog]);

  /* ── attempt loop ── */

  /** v2.9.15.36 — the ONE track the engine holds. The UI keeps the OLD
      title until the new song actually starts (the owner: "aluth
      sinduwa play wema patan gathata passe UI update wenna"). */
  const beginTrack = useCallback(
    (track: LiveTrack, offset: number) => {
      interrupt();
      const qIdx = queueRef.current.findIndex((q) => q.videoId === track.videoId);
      cursorRef.current = qIdx >= 0 ? qIdx : 0;
      setCursor(cursorRef.current);
      liveRef.current = track;
      simClockRef.current = 0;
      lastPosRef.current = 0;
      stallWatchRef.current = 0;
      setProgress({ current: 0, duration: simulatedRef.current ? 180 : track.durationS || 0 });
      setShowVideo(false);
      pendingSeekRef.current = Math.max(0.3, offset);
      runIdRef.current += 1;
      void attemptRef.current(track, runIdRef.current, 0);
    },
    [interrupt],
  );

  /** the desk's LOCAL path (studio test hooks / simulated backend) —
      visitors never advance locally; the radio owns their queue. */
  const beginAttempt = useCallback(
    (index: number) => {
      const q = queueRef.current;
      const track = q[index];
      if (!track) {
        halt("queue_end");
        return;
      }
      const live: LiveTrack = {
        ...track,
        fromRadio: false,
        durationS: 0,
        startEpoch: 0,
      };
      beginTrack(live, 0);
    },
    [beginTrack, halt],
  );
  /* forward declarations stay fresh — synced after every commit */
  useEffect(() => {
    beginRef.current = beginAttempt;
  });

  const advance = useCallback(() => {
    const idx = findNextIndex();
    if (idx < 0) {
      pushLog("warn", "queue_exhausted", "no playable slots remain");
      halt("queue_exhausted");
      return;
    }
    beginAttempt(idx);
  }, [beginAttempt, findNextIndex, halt, pushLog]);

  /* ── THE GLOBAL RADIO CLOCK (v2.9.15.36) ──
     The server (/api/music/now) decides what is live for EVERYONE and
     answers with the ACTIVE TRACK ONLY — the queue never crosses the wire.
     The snapshot is Edge-cached (s-maxage + SWR): listeners interpolate the
     play-head locally from track.startEpoch + a tiny clock-ping skew, and
     check the version token lightly (interval + tab-visible), acting only
     when it moved. A track end (or death) is the ONLY moment the next slot
     is fetched (?prev=<id> boundary ask). */

  const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

  /** the server clock's estimated "now" — skew from /api/music/time. */
  const serverNowEst = () => Date.now() + (skewRef.current ?? 0);

  const fetchRadio = useCallback(async (q?: { prev?: string; admin?: boolean }): Promise<RadioNow | null> => {
    try {
      const params = new URLSearchParams();
      if (q?.prev) params.set("prev", q.prev);
      if (q?.admin) params.set("admin", "1");
      const qs = params.toString();
      const r = await fetch(`/api/music/now${qs ? `?${qs}` : ""}`, q?.admin ? { cache: "no-store" } : {});
      if (!r.ok) return null;
      const j = (await r.json()) as RadioNow;
      if (!j || typeof j !== "object") return null;
      return j;
    } catch {
      return null;
    }
  }, []);

  /** the never-cached clock ping — the ONLY honest skew estimate (a cached
      snapshot's serverTime is frozen at compute time). */
  const pingTime = useCallback(async () => {
    const t0 = Date.now();
    try {
      const r = await fetch("/api/music/time", { cache: "no-store" });
      if (!r.ok) return;
      const j = (await r.json()) as { ok?: boolean; serverTime?: number };
      const t1 = Date.now();
      if (j?.ok && typeof j.serverTime === "number") {
        skewRef.current = Math.round(j.serverTime + (t1 - t0) / 2 - t1);
      }
    } catch {
      /* keep the previous skew */
    }
  }, []);

  /** v2.9.15.37 — where a join should land + which epoch the client math
      should run on. WRAP-AWARE: the radio's clock loops (loop-one wraps
      the single slot; loop-all wraps the cycle back to slot 1) but the
      payload's startEpoch stays the anchor — the old epoch math ran past
      the slot's end forever and clamped every join to the song's last
      second (the owner's "syncing witharai watenne loop wenne na" bug).
      When the epoch math says PAST the slot's end while the server's
      wrapped offset says comfortably INSIDE, the clock has looped: land
      on the server's honest wrapped spot (+ the snapshot's staleness) and
      re-derive the iteration's epoch LOCALLY — bounded math, and the
      queue / cycle length / server write stay out of the picture. */
  const joinFor = (
    t: RadioTrackPayload,
    serverTime: number,
    playing: boolean,
  ): { off: number; epoch: number } => {
    const cap = Math.max(0.3, t.duration - 0.8);
    const frozen = Math.max(0, Math.min(t.offset, cap));
    if (!playing) return { off: frozen, epoch: t.startEpoch };
    const st = Number.isFinite(serverTime) ? serverTime : serverNowEst();
    const staleness = Math.max(0, serverNowEst() - st) / 1000;
    const honest = Math.max(0.3, Math.min(t.offset + staleness, cap));
    if (skewRef.current === null || !t.startEpoch) {
      /* no calibration yet — the compute-time offset, slightly stale but honest */
      return { off: frozen, epoch: t.startEpoch };
    }
    const est = (serverNowEst() - t.startEpoch) / 1000;
    const wrapped =
      !Number.isFinite(est) ||
      est < 0 ||
      (est > t.duration - 1 && t.offset < Math.max(1, t.duration - 3));
    if (wrapped) return { off: honest, epoch: serverNowEst() - honest * 1000 };
    return { off: Math.min(Math.max(0.3, est), cap), epoch: t.startEpoch };
  };

  const radioLabel = (t: { offset: number } | null, playing: boolean, slot?: number) =>
    `${slot ? `slot ${slot}` : "radio"} @ ${t ? fmtTime(t.offset) : "--:--"} · global${playing ? "" : " (held)"}`;

  /** apply a radio snapshot: a version change (or a forced rejoin) decides
      between a reconcile (same track: hold/resume/drift) and a real switch. */
  const applyRadioState = (s: RadioNow, force: boolean) => {
    /* the finale owns the room once the countdown zeros — versions ride along silently */
    if (pauseCauseRef.current === "finale") {
      if (typeof s.version === "string") lastVersionRef.current = s.version;
      return;
    }
    if (typeof s.skips === "number") setRoomSkips(s.skips);
    if (!s.ok) {
      if ((s.reason === "disabled" || s.reason === "empty") && !liveRef.current) {
        setSyncing(false);
        setStandby(true);
        setNote("the radio is standing by — nothing published yet");
      }
      return;
    }
    setStandby(false);
    const versionChanged = typeof s.version === "string" && s.version !== lastVersionRef.current;
    if (typeof s.version === "string") lastVersionRef.current = s.version;
    if (!versionChanged && !force) return;

    const t = s.track;
    if (!t || !t.videoId) {
      setSyncing(false);
      setStandby(true);
      return;
    }
    const playing = s.playing !== false;
    setRoomHalted(s.halted === true);
    setSyncing(false);

    const sameVideo =
      !force &&
      liveRef.current?.videoId === t.videoId &&
      (phaseRef.current === "playing" || phaseRef.current === "paused" || phaseRef.current === "loading");

    if (sameVideo) {
      /* no switch — reconcile the desk's hold / resume only */
      if (!playing) {
        if (phaseRef.current === "playing") {
          pauseCauseRef.current = "radio";
          setRadioHeld(true);
          try {
            playerRef.current?.pauseVideo();
          } catch {
            /* ignore */
          }
          setPhase("paused");
          setNote("the studio paused the radio — holding");
          pushLog("info", "radio", "the studio paused the radio — holding");
        }
        setSyncLabel(radioLabel(t, false, s.slot));
        return;
      }
      if (phaseRef.current === "paused" && pauseCauseRef.current === "radio") {
        /* the desk resumed — rejoin the exact live spot (wrap-aware) */
        setRadioHeld(false);
        pauseCauseRef.current = "local";
        const j = joinFor(t, s.serverTime ?? serverNowEst(), true);
        pushLog("ok", "radio", "the studio resumed the radio — rejoining");
        const live: LiveTrack = {
          videoId: t.videoId,
          title: t.title,
          artist: t.artist,
          thumb: t.thumb,
          fromRadio: true,
          durationS: t.duration,
          startEpoch: j.epoch,
          loopOne: !!s.loopOne,
        };
        beginTrack(live, j.off);
        return;
      }
      /* same track on air — the local drift heal owns small offsets */
      setSyncLabel(radioLabel(t, true, s.slot));
      return;
    }

    /* a real switch — the room moved to another track (or we rejoin) */
    const j = joinFor(t, s.serverTime ?? serverNowEst(), playing);
    const live: LiveTrack = {
      videoId: t.videoId,
      title: t.title,
      artist: t.artist,
      thumb: t.thumb,
      fromRadio: true,
      durationS: t.duration,
      startEpoch: j.epoch,
      loopOne: !!s.loopOne,
    };
    if (t.estimated) {
      pushLog("info", "radio", `the room is on “${t.title}” (duration still an estimate)`);
    }
    if (!playing) {
      /* join silently and hold with everybody */
      pendingPauseRef.current = true;
      pauseCauseRef.current = "radio";
      setRadioHeld(true);
    } else {
      setRadioHeld(false);
    }
    setSyncLabel(radioLabel(t, playing, s.slot));
    beginTrack(live, j.off);
  };
  /* the effects read the fresh closure every render */
  useEffect(() => {
    applyRef.current = applyRadioState;
  });

  /** THE BOUNDARY ASK — the only moment the next slot is ever fetched.
      Retries quietly; if the clock stays unreachable the engine halts
      honestly (tap to retry) instead of guessing. */
  const nextFromRadio = async (prev: LiveTrack | null) => {
    if (!sync || simulatedRef.current) return;
    if (radioBusyRef.current) return;
    radioBusyRef.current = true;
    let s: RadioNow | null = null;
    for (let i = 0; i < BOUNDARY_RETRIES; i++) {
      s = await fetchRadio(prev ? { prev: prev.videoId } : undefined);
      if (s?.ok) break;
      await sleep(BOUNDARY_RETRY_MS);
    }
    radioBusyRef.current = false;
    if (!s || !s.ok) {
      pushLog("warn", "sync", "the radio clock is unreachable — the room waits");
      setSyncLabel("unreachable — retrying…");
      halt("radio_unreachable");
      return;
    }
    applyRadioState(s, true);
  };
  useEffect(() => {
    nextFromRef.current = nextFromRadio;
  });

  /* the ENDED handler reads this — it is swapped in fresh every render.
      v2.9.15.37 — loop-one NEVER asks the room: the clock wraps the same
      slot on the server, so the player rolls back to the top IN PLACE —
      the seamless local loop (no ask, no reload, no Syncing flash — the
      owner's "song eka end unata passe syncing witharai watenne" bug). */
  useEffect(() => {
    resyncRef.current = () => {
      const live = liveRef.current;
      if (sync && !simulatedRef.current && live?.fromRadio) {
        if (live.loopOne) {
          const p = playerRef.current;
          try {
            p?.seekTo(0.3, true);
            p?.playVideo();
          } catch {
            /* the player was mid-operation — the next tick catches it */
          }
          lastPosRef.current = 0;
          stallWatchRef.current = 0;
          setProgress({ current: 0, duration: live.durationS || 0 });
          pushLog("ok", "loop", "loop-one — the song rolls back to the top in place", live.videoId);
          return;
        }
        void nextFromRadio(live);
        return;
      }
      advance();
    };
  });

  /* auto-start — the owner's spec: the songs play by themselves, and the
     whole room hears the SAME song. v2.9.15.36 — the boot NEVER guesses:
     the engine sits in "Syncing…" (retrying with backoff) until the
     radio's active track arrives — no track-0 flash for late joiners,
     ever. The desk falls back to its local queue for offline testing.
     StrictMode's first timer is cancelled by its cleanup, the second one
     boots. (Declared before the version watcher below — the watcher reads
     the boot refs and this callback writes them.) */
  const bootedRef = useRef(false);
  const bootingRef = useRef(false);
  const bootRetryRef = useRef<number | null>(null);
  const bootRetryDelayRef = useRef(6000);
  const bootRadio = useCallback(async () => {
    if (bootedRef.current || bootingRef.current) return;
    if (!sync) {
      /* v2.9.15.37 — the PREVIEW engine (the admin studio card) never joins
         the radio clock: nothing auto-loads (the no-first-song-flash rule,
         studio edition — the owner's "1st Song eka mulin play wenna epa"
         applies here too) and every transport move stays local. The room
         moves only on Publish / the desk's explicit global controls. */
      setSyncing(false);
      setStandby(false);
      setSyncLabel("preview — local only");
      setNote("preview — press play to hear a song (local only, the room is untouched)");
      return;
    }
    bootingRef.current = true;
    setSyncing(true);
    setStandby(false);
    setNote("syncing to the live radio…");
    pushLog("info", "boot", "joining the global radio…");
    /* the skew estimate comes from the never-cached clock ping — a cached
       snapshot's serverTime is frozen at compute time */
    await pingTime();
    let s: RadioNow | null = null;
    for (let attempt = 0; attempt < RADIO_BOOT_RETRIES; attempt++) {
      s = await fetchRadio(deskRef.current ? { admin: true } : undefined);
      if (s?.ok) break;
      if (attempt < RADIO_BOOT_RETRIES - 1) await sleep(RADIO_BOOT_RETRY_MS);
    }
    bootingRef.current = false;
    if (s?.ok) {
      bootedRef.current = true;
      bootRetryDelayRef.current = 6000;
      applyRef.current(s, true);
      return;
    }
    if (s && (s.reason === "disabled" || s.reason === "empty")) {
      /* nothing published (or the radio is off) — stand by; the version
         watcher picks the first publish up without a reload */
      setSyncing(false);
      setStandby(true);
      setNote("the radio is standing by — nothing published yet");
      pushLog("warn", "boot", `the radio is standing by (${s.reason})`);
      return;
    }
    /* the clock is unreachable — VISITORS KEEP TUNING (never a track-0
       guess); the desk falls back to its own queue for offline testing */
    if (deskRef.current && tracksRef.current.length > 0) {
      pushLog("warn", "sync", "the radio clock is unreachable — the desk plays its local queue");
      setSyncLabel("unavailable — local loop");
      beginAttempt(0);
      return;
    }
    setSyncLabel("unreachable — retrying…");
    setNote("still tuning — the radio clock is far away; retrying…");
    pushLog("warn", "boot", "the radio clock is unreachable — retrying without guessing");
    if (bootRetryRef.current) window.clearTimeout(bootRetryRef.current);
    bootRetryRef.current = window.setTimeout(() => {
      bootRetryRef.current = null;
      bootRetryDelayRef.current = Math.min(bootRetryDelayRef.current * 2, 30000);
      void bootRef.current();
    }, bootRetryDelayRef.current);
  }, [beginAttempt, fetchRadio, pingTime, pushLog, sync]);

  useEffect(() => {
    const t = window.setTimeout(() => void bootRadio(), 0);
    return () => {
      window.clearTimeout(t);
      if (bootRetryRef.current) {
        window.clearTimeout(bootRetryRef.current);
        bootRetryRef.current = null;
      }
    };
  }, [bootRadio]);

  useEffect(() => {
    bootRef.current = bootRadio;
  });

  /* v2.9.15.36 — THE VERSION WATCHER (the old 12 s sweep is gone): a
     lightweight check on an interval + when the tab becomes visible. The
     request rides the Edge cache; the version token decides whether
     anything happens at all (the owner: "updated_at / version eka
     wenas una nama witharak update karanna"). */
  useEffect(() => {
    if (!sync) return;
    const cadence = deskRef.current ? DESK_POLL_MS : VISITOR_POLL_MS;
    const tick = async () => {
      if (simulatedRef.current || radioBusyRef.current || checkBusyRef.current) return;
      if (bootingRef.current) return;
      if (document.hidden && !deskRef.current) return;
      if (Date.now() - lastCheckAtRef.current < VISIBILITY_THROTTLE_MS) return;
      lastCheckAtRef.current = Date.now();
      checkBusyRef.current = true;
      const s = await fetchRadio(deskRef.current ? { admin: true } : undefined);
      checkBusyRef.current = false;
      if (!s) return;
      if (!s.ok) {
        if ((s.reason === "disabled" || s.reason === "empty") && !liveRef.current) {
          setSyncing(false);
          setStandby(true);
        }
        return;
      }
      if (!bootedRef.current) {
        /* the radio came alive while we were standing by — join the room */
        bootedRef.current = true;
        applyRadioState(s, true);
        return;
      }
      if (typeof s.version === "string" && s.version !== lastVersionRef.current) {
        pollCountRef.current += 1;
        if (pollCountRef.current % SKEW_REFRESH_EVERY === 0) await pingTime();
        pushLog("info", "radio", "the radio moved — following the room");
        applyRadioState(s, false);
      }
    };
    const iv = window.setInterval(() => void tick(), cadence);
    const onVis = () => {
      if (!document.hidden) void tick();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(iv);
      document.removeEventListener("visibilitychange", onVis);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sync, fetchRadio, pingTime]);

  useEffect(() => {
    attemptRef.current = async (track, runId, attemptNo) => {
    /* test hook: hard failure */
    if (track.broken) {
      fail(track, "forced_broken", "test hook: forced failure", runId);
      return;
    }

    setPhase("loading");
    setNote(`resolving slot ${cursorRef.current + 1}…`);

    /* the readiness budget is armed BEFORE anything slow can happen */
    const budget = attemptNo === 0 ? PLAY_TIMEOUT_MS : MUTED_RETRY_TIMEOUT_MS;
    const gate = openGate(budget);

    if (track.stallMs) {
      pushLog("info", "stall", `test hook: stalling readiness for ${track.stallMs}ms`, track.videoId);
      await new Promise<void>((r) => setTimeout(r, track.stallMs));
      if (runIdRef.current !== runId) return;
    }

    let player: YTPlayer | null = null;
    try {
      player = await ensurePlayer();
    } catch (err) {
      clearGate();
      const msg = (err as Error)?.message ?? String(err);
      if (runIdRef.current !== runId) return;
      if (msg === "simulated") {
        succeed(track, runId, false);
        return;
      }
      pushLog("warn", "backend_unavailable", `${msg} → the YouTube backend is unreachable`, track.videoId);
      fail(track, "backend_unavailable", msg, runId);
      return;
    }
    if (runIdRef.current !== runId) return;

    if (simulatedRef.current) {
      clearGate();
      succeed(track, runId, false);
      return;
    }

    try {
      freshRef.current = false;

      /* the player ALWAYS starts muted (the guaranteed autoplay); attempt
         0 gives the sound fight its window, the retry just pushes on. The
         load is unconditional — a freshly created player was born without
         a video, and every later attempt switches the live slot. */
      player.loadVideoById(track.videoId);
      pushLog("info", "load", `loading ${track.videoId} (${budget}ms budget)`, track.videoId);
      const ok = await gate;
      if (runIdRef.current !== runId) return;
      if (ok) {
        succeed(track, runId, attemptNo > 0);
        return;
      }
      pushLog("warn", "slow_start", `no playback signal within ${budget}ms → muted retry`, track.videoId);
      /* muted retry: muted autoplay is always permitted by browsers */
      player.mute();
      player.playVideo();
      const ok2 = await openGate(MUTED_RETRY_TIMEOUT_MS);
      if (runIdRef.current !== runId) return;
      if (ok2) {
        succeed(track, runId, true);
        return;
      }
      fail(track, "start_timeout", `no playback signal after ${PLAY_TIMEOUT_MS + MUTED_RETRY_TIMEOUT_MS}ms`, runId);
    } catch (code) {
      if (runIdRef.current !== runId) return;
      const n = Number(code);
      fail(track, `yt_${code}`, describeYtError(Number.isFinite(n) ? n : 0), runId);
    }
    };
  });

  /* ── delegated player events ── */

  useEffect(() => {
    handlersRef.current = {
      state: (d: number | undefined) => {
        const s = window.YT?.PlayerState;
        if (!s || typeof d !== "number") return;
        if (d === s.PLAYING) setPlayerState("playing");
        else if (d === s.PAUSED) setPlayerState("paused");
        else if (d === s.BUFFERING) setPlayerState("buffering");
        else if (d === s.ENDED) setPlayerState("ended");
        else if (d === s.CUED) setPlayerState("cued");
        else setPlayerState("unstarted");
        if (d === s.PLAYING && gateRef.current && !gateRef.current.settled) {
          gateRef.current.resolve(true);
        }
        if (d === s.ENDED) {
          setProgress((p) => ({ ...p, current: p.duration }));
          if (phase === "playing") resyncRef.current();
        }
      },
      error: (d: number | undefined) => {
        if (gateRef.current && !gateRef.current.settled) gateRef.current.reject(String(d ?? 0));
      },
    };
  });

  /* ── progress + listen clock + the stall watchdog ── */

  useEffect(() => {
    const t = window.setInterval(() => {
      const p = playerRef.current;
      if (p && !simulatedRef.current) {
        try {
          const cur = p.getCurrentTime();
          const dur = p.getDuration();
          setProgress((prev) =>
            dur > 0 ? { current: cur, duration: dur } : { ...prev, current: cur },
          );
          /* watchdog: started but never actually advancing → dead slot */
          if (phase === "playing") {
            if (cur - lastPosRef.current > 0.4) {
              lastPosRef.current = cur;
              stallWatchRef.current = 0;
            } else {
              stallWatchRef.current += 250;
            }
            if (stallWatchRef.current >= STALL_WATCHDOG_MS) {
              stallWatchRef.current = 0;
              lastPosRef.current = 0;
              const track = liveRef.current ?? queueRef.current[cursorRef.current];
              if (track) {
                runIdRef.current += 1;
                fail(track, "stalled", `no playback progress for ${STALL_WATCHDOG_MS / 1000}s`, runIdRef.current);
              }
            }
            /* v2.9.15.36 — THE LOCAL DRIFT HEAL + THE PROACTIVE END: pure
               client math (startEpoch + skew) — no network polling. The
               play-head quietly re-seats itself when it strays, and the
               moment the clock rolls past this track's end it asks the
               radio for the room's next spot. v2.9.15.37 — loop-one WRAPS
               the math with the clock (the old unbounded math chased the
               wrap forever and kept the room in the Syncing loop). */
            const live = liveRef.current;
            if (
              sync &&
              live?.fromRadio &&
              live.startEpoch > 0 &&
              skewRef.current !== null &&
              !radioBusyRef.current &&
              pauseCauseRef.current !== "finale"
            ) {
              let expected = (serverNowEst() - live.startEpoch) / 1000;
              if (live.loopOne && live.durationS > 0) {
                expected = expected > 0 ? expected % live.durationS : 0;
              }
              if (
                !live.loopOne &&
                expected > live.durationS + END_GRACE_S &&
                live.durationS > 0
              ) {
                lastHealAtRef.current = Date.now();
                pushLog("info", "radio", "the clock rolled past this track — asking the room for the next");
                void nextFromRef.current(live);
              } else if (
                expected > 0 &&
                dur > 0 &&
                Math.abs(cur - expected) > DRIFT_HEAL_S &&
                Date.now() - lastHealAtRef.current > 15000
              ) {
                lastHealAtRef.current = Date.now();
                try {
                  p.seekTo(Math.max(0.5, Math.min(expected, Math.max(0.5, dur - 1.2))), true);
                  pushLog("info", "drift", `${Math.round(Math.abs(cur - expected))}s off the radio — re-synced`);
                } catch {
                  /* the player was mid-operation — the next tick catches it */
                }
              }
            }
          } else {
            stallWatchRef.current = 0;
          }
          /* radio sync — teach the server the real duration (once per id
             per session, RADIO tracks only — injected test ids never
             pollute the learned table); after one full loop the clock is
             exact */
          if (sync && dur >= 30) {
            const live = liveRef.current;
            const id = live?.fromRadio ? live.videoId : null;
            if (id && !reportedRef.current.has(id)) {
              reportedRef.current.add(id);
              void fetch("/api/music/report", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ videoId: id, duration: Math.round(dur) }),
              }).catch(() => {
                /* never fatal */
              });
              pushLog("info", "report", `duration ${fmtTime(dur)} reported to the radio clock`, id);
            }
          }
        } catch {
          /* player not ready yet */
        }
      }
    }, 250);
    return () => window.clearInterval(t);
  }, [phase, fail, sync, pushLog]);

  /* simulated clock (test panel only) */
  useEffect(() => {
    if (phase !== "playing" || !simulatedRef.current) {
      if (simTimerRef.current) {
        window.clearInterval(simTimerRef.current);
        simTimerRef.current = null;
      }
      return;
    }
    simClockRef.current = progress.current;
    simTimerRef.current = window.setInterval(() => {
      simClockRef.current += 1;
      const dur = Math.max(progress.duration, 180);
      setProgress({ current: Math.min(simClockRef.current, dur), duration: dur });
      if (simClockRef.current >= dur) {
        window.clearInterval(simTimerRef.current!);
        simTimerRef.current = null;
        advance();
      }
    }, 1000);
    return () => {
      if (simTimerRef.current) {
        window.clearInterval(simTimerRef.current);
        simTimerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, simulated, confirmed?.videoId]);

  useEffect(() => () => interrupt(), [interrupt]);

  /* ── public actions ── */

  const start = useCallback(
    async (fromIndex?: number) => {
      if (phase === "halted") {
        consecutiveRef.current = 0;
        setConsecutive(0);
        pushLog("info", "resume", "skip cap reset — resuming");
        /* v2.9.15.36 — the radio owns the queue: the tap-to-retry takes a
           fresh boundary ask (the room may have moved on without us).
           Only the desk's local test paths still walk the local queue. */
        if (sync && !simulatedRef.current) {
          nextFromRef.current(liveRef.current);
          return;
        }
        let idx = findNextIndex();
        if (idx < 0) {
          failedRef.current = new Set();
          setFailedIds([]);
          pushLog("warn", "retry_all", "every slot was flagged — flags cleared for a fresh pass");
          idx = 0;
        }
        beginAttempt(idx);
        return;
      }
      if (phase === "idle") {
        /* the radio decides — never a local guess for visitors */
        if (sync && !simulatedRef.current && !bootedRef.current) {
          void bootRef.current();
          return;
        }
        beginAttempt(typeof fromIndex === "number" ? fromIndex : cursorRef.current);
        return;
      }
      if (phase === "paused") {
        /* the ROOM is held — the desk resumes it, not the listener */
        if (pauseCauseRef.current === "radio" && sync && !simulatedRef.current) return;
        setPhase("loading");
        setNote("resuming…");
        try {
          const player = await ensurePlayer();
          if (simulatedRef.current) {
            setPhase("playing");
            return;
          }
          player.playVideo();
          const ok = await openGate(RESUME_TIMEOUT_MS);
          if (!ok) {
            player.mute();
            player.playVideo();
            const ok2 = await openGate(MUTED_RETRY_TIMEOUT_MS);
            if (!ok2) {
              pushLog("error", "resume_timeout", "stalled while resuming → auto-skip");
              consecutiveRef.current += 1;
              setConsecutive(consecutiveRef.current);
              advance();
              return;
            }
            setPhase("playing");
            setNote("resumed (muted)");
            return;
          }
          setPhase("playing");
          setNote("playing");
        } catch (code) {
          const n = Number((code as Error)?.message ?? code);
          pushLog("error", `yt_${n || 0}`, describeYtError(Number.isFinite(n) ? n : 0));
          advance();
        }
        return;
      }
      /* loading — an attempt is already in flight */
    },
    [advance, beginAttempt, ensurePlayer, findNextIndex, openGate, phase, pushLog, sync],
  );

  const togglePlay = useCallback(() => {
    if (phase === "playing") {
      interrupt();
      pauseCauseRef.current = "local";
      setRadioHeld(false);
      try {
        playerRef.current?.pauseVideo();
      } catch {
        /* ignore */
      }
      setPhase("paused");
      setNote("paused by listener");
      return;
    }
    if (phase === "paused" || phase === "halted" || phase === "idle") void start();
  }, [interrupt, phase, start]);

  const manualSkip = useCallback(() => {
    pushLog("info", "manual_skip", "listener skipped (does not count against the auto-skip cap)");
    advance();
  }, [advance, pushLog]);

  /** "previous" control in radio mode → replay the live track from the top. */
  const restart = useCallback(() => {
    const p = playerRef.current;
    try {
      if (p && !simulatedRef.current) {
        p.seekTo(0, true);
        p.playVideo();
      }
      if (simulatedRef.current) {
        simClockRef.current = 0;
        setProgress({ current: 0, duration: Math.max(progress.duration, 180) });
      }
    } catch {
      /* ignore */
    }
    lastPosRef.current = 0;
    stallWatchRef.current = 0;
    if (phase === "paused") setPhase("playing");
    pushLog("info", "restart", "listener restarted the live track");
  }, [phase, progress.duration, pushLog]);

  const unmute = useCallback(() => {
    grabSound("listener restored audio");
  }, [grabSound]);

  /* v2.9.15.37 — THE PREVIEW SEEK: the studio card's rail moves the LOCAL
     player only — the room never hears it (the owner's limits rule: a
     preview action must never become a radio write). */
  const seekLocal = useCallback(
    (seconds: number) => {
      const p = playerRef.current;
      if (!p || simulatedRef.current) return;
      try {
        p.seekTo(Math.max(0, seconds), true);
      } catch {
        /* ignore */
      }
      lastPosRef.current = 0;
      stallWatchRef.current = 0;
      pushLog("info", "seek", `preview seeked to ${fmtTime(seconds)} — local only, the room untouched`);
    },
    [pushLog],
  );

  /** v2.9.15.37 — the PREVIEW PICK: play a queue row HERE only. */
  const previewSlot = useCallback(
    (index: number) => {
      beginAttempt(index);
    },
    [beginAttempt],
  );

  /* ── the visitor's ONE control: mute / unmute (the owner's spec — no
     play, no pause, no next, no previous for visitors). v2.9.15.33 —
     BOTH ways glide: unmuting fades the sound in, muting melts it out. */
  const setMuted = useCallback(
    (m: boolean) => {
      if (m) {
        visitorMutedRef.current = true;
        try {
          localStorage.setItem("stc-music-muted", "1");
        } catch {
          /* never fatal */
        }
        setMutedNow(true);
        pushLog("info", "mute", "listener muted the radio");
        const p = playerRef.current;
        if (!p || simulatedRef.current) {
          try {
            p?.mute();
          } catch {
            /* ignore */
          }
          return;
        }
        try {
          if (p.isMuted?.()) return; /* already silent — nothing to melt */
        } catch {
          /* ignore */
        }
        /* the sound melts away gently, then the stream is muted */
        let from = volumeRef.current;
        try {
          const v = p.getVolume?.();
          if (typeof v === "number" && v >= 0) from = v;
        } catch {
          /* ignore */
        }
        clearRamp();
        const steps = 10;
        let i = 0;
        rampRef.current = window.setInterval(() => {
          i += 1;
          try {
            p.setVolume(Math.max(0, Math.round(from * (1 - i / steps))));
          } catch {
            /* ignore */
          }
          if (i >= steps) {
            clearRamp();
            try {
              p.mute();
            } catch {
              /* ignore */
            }
          }
        }, 80);
        return;
      }
      fadeSoundIn("listener unmuted the radio");
    },
    [clearRamp, fadeSoundIn, pushLog],
  );

  /* the countdown reached zero — the music eases out step by step, then
     the sticker melts away and the Explore pill takes the stage. */
  const fadeOutAndStop = useCallback(
    (ms = 2600) => {
      clearRamp();
      pauseCauseRef.current = "finale";
      setRadioHeld(false);
      const p = playerRef.current;
      const startVol = volumeRef.current;
      const steps = 12;
      let i = 0;
      const iv = window.setInterval(() => {
        i += 1;
        try {
          p?.setVolume(Math.max(0, Math.round(startVol * (1 - i / steps))));
        } catch {
          /* ignore */
        }
        if (i >= steps) {
          window.clearInterval(iv);
          try {
            p?.pauseVideo();
          } catch {
            /* ignore */
          }
          setPhase((ph) => (ph === "playing" ? "paused" : ph));
          setNote("countdown reached — the music fades out");
          pushLog("info", "finale", "countdown reached — the music faded out smoothly");
        }
      }, Math.max(120, Math.round(ms / steps)));
    },
    [clearRamp, pushLog],
  );

  /** admin studio action — force a re-read of the global radio clock.
      v2.9.15.36 — the desk read is the no-store ?admin=1 flavor (it also
      refreshes the telemetry), and a held clock re-joins held. */
  const resyncNow = useCallback(async () => {
    if (!sync || simulatedRef.current) {
      pushLog("warn", "sync", "radio sync is not active on this engine");
      return;
    }
    if (radioBusyRef.current) return;
    radioBusyRef.current = true;
    const s = await fetchRadio({ admin: true });
    radioBusyRef.current = false;
    if (!s || !s.ok) {
      setSyncLabel("unreachable — retrying…");
      pushLog("warn", "sync", "radio sync unavailable right now");
      return;
    }
    pushLog("ok", "sync", "re-synced to the radio");
    applyRef.current(s, true);
  }, [fetchRadio, pushLog, sync]);

  /* v2.9.15.33 — THE WELCOME GATE — the Enter press is the visitor's first
     real gesture. v2.9.15.34 — the owner tightened it: Enter NEVER starts
     a music anew — the radio is already streaming muted underneath the
     gate, so Enter only RESUMES or UNMUTES that live player in place
     (the owner: "ara player eka thiyenne eka resume or unmute wenna one"). */
  const enterSound = useCallback(() => {
    if (phase === "paused" && pauseCauseRef.current === "finale") {
      pushLog("info", "enter", "the countdown already ended — the radio stays silent for the finale");
      return;
    }
    if (phase === "paused" && pauseCauseRef.current === "radio") {
      /* the desk is holding — arm the fade-in for when the desk resumes */
      armEnterRef.current = true;
      visitorMutedRef.current = false;
      clearStoredMute();
      setMutedNow(false);
      pushLog("info", "enter", "the radio is held — the sound will fade in when the studio resumes");
      return;
    }
    const p = playerRef.current;
    if (p && (phase === "playing" || phase === "paused" || phase === "loading")) {
      if (phase === "loading") {
        /* still tuning — never start anything new: the fade-in fires the
           moment the slot settles (armEnter path in succeed()) */
        visitorMutedRef.current = false;
        clearStoredMute();
        setMutedNow(false);
        armEnterRef.current = true;
        pushLog("info", "enter", "welcome gate — the radio is still tuning; the sound fades in as soon as it settles");
        return;
      }
      /* THE RESUME/UNMUTE — the live player is already there: its sound
         comes up in place. No seek, no reload, no fresh start. */
      pushLog("ok", "enter", "welcome gate — Enter pressed, the live radio unmutes in place");
      fadeSoundIn("welcome enter");
      return;
    }
    /* no live player at all (the boot failed or the radio halted) — the
       honest path: boot it, and the fade-in fires on the settle */
    armEnterRef.current = true;
    pushLog("warn", "enter", "welcome gate — the radio had not started yet; bringing it up for the Enter fade-in");
    if (phase === "idle" || phase === "halted") void start();
  }, [fadeSoundIn, phase, pushLog, start]);

  /* ── admin (test panel) actions ── */

  const insert = useCallback(
    (track: EngineTrack, position: "next" | "end" | "front") => {
      setQueue((q) => {
        const copy = [...q];
        const at =
          position === "end"
            ? copy.length
            : position === "front"
              ? 0
              : Math.min(cursorRef.current + 1, copy.length);
        copy.splice(at, 0, track);
        return copy;
      });
      pushLog(
        "warn",
        "inject",
        `${track.videoId} injected at ${position === "next" ? "next slot" : position}`,
        track.videoId,
      );
    },
    [pushLog],
  );

  /** Replace the live slot with a broken id and immediately abandon the current attempt. */
  const breakNow = useCallback(
    (track: EngineTrack) => {
      setQueue((q) => {
        const copy = [...q];
        copy[cursorRef.current] = track;
        return copy;
      });
      pushLog("warn", "inject_now", `${track.videoId} replaced the live slot`, track.videoId);
      const idx = cursorRef.current;
      interrupt();
      cursorRef.current = idx;
      runIdRef.current += 1;
      void attemptRef.current(track, runIdRef.current, 0);
    },
    [interrupt, pushLog],
  );

  const resetPlaylist = useCallback(() => {
    interrupt();
    try {
      playerRef.current?.stopVideo();
    } catch {
      /* ignore */
    }
    freshRef.current = false;
    failedRef.current = new Set();
    setFailedIds([]);
    consecutiveRef.current = 0;
    setConsecutive(0);
    const fresh = tracksRef.current.map((t) => ({ ...t }));
    queueRef.current = fresh;
    setQueue(fresh);
    cursorRef.current = 0;
    setCursor(0);
    setPhase("idle");
    setConfirmed(null);
    setProgress({ current: 0, duration: 0 });
    setNote("playlist restored — standby");
    pushLog("info", "reset", "the saved playlist + failure flags restored");
  }, [interrupt, pushLog]);

  const resetSkipCap = useCallback(() => {
    consecutiveRef.current = 0;
    setConsecutive(0);
    pushLog("info", "cap_reset", "consecutive auto-skip counter reset");
  }, [pushLog]);

  const clearFailed = useCallback(() => {
    failedRef.current = new Set();
    setFailedIds([]);
    pushLog("info", "clear_failed", "failure flags cleared — slots eligible again");
  }, [pushLog]);

  const forceFailCurrent = useCallback(() => {
    const track = queueRef.current[cursorRef.current];
    if (!track) return;
    runIdRef.current += 1;
    clearGate();
    fail(track, "forced_fail", "test hook: current slot forced to fail", runIdRef.current);
  }, [clearGate, fail]);

  const setSimulatedMode = useCallback(
    (on: boolean) => {
      simulatedRef.current = on;
      setSimulated(on);
      pushLog("info", "backend", on ? "simulated audio backend ON" : "simulated audio backend OFF");
      if (on) {
        try {
          playerRef.current?.stopVideo();
        } catch {
          /* ignore */
        }
        playerFailedRef.current = true;
      } else {
        freshRef.current = false;
        playerFailedRef.current = false;
        setApiFailed(false);
      }
      const idx = cursorRef.current;
      interrupt();
      runIdRef.current += 1;
      if (phase !== "idle") void attemptRef.current(queueRef.current[idx], runIdRef.current, 0);
    },
    [interrupt, phase, pushLog],
  );

  /* v2.9.15.35 — THE QUEUE FOLLOWS THE PLAYLIST (the desk's own list): the
     internal queue and the card rebuild LIVE when the playlist prop
     changes (the owner: "add karala page eka reload karanna ona internal
     que kiyana thana show wennath" — no reload anymore). The live slot
     stays on its song, matched by videoId. Visitors (queue always empty)
     are untouched — their room follows the radio's version watcher. */
  const queueSeenRef = useRef(false);
  useEffect(() => {
    const next = tracks.map((t) => ({ ...t }));
    if (!queueSeenRef.current) {
      /* the mount run — the boot above already consumed this list */
      queueSeenRef.current = true;
      return;
    }
    const prev = queueRef.current;
    const same =
      prev.length === next.length &&
      prev.every((p, i) => p.videoId === next[i].videoId && p.title === next[i].title);
    if (!same) {
      const liveId = liveRef.current?.videoId ?? prev[cursorRef.current]?.videoId;
      const liveIdx = liveId ? next.findIndex((n) => n.videoId === liveId) : -1;
      setQueue(next);
      if (liveIdx >= 0) {
        if (cursorRef.current !== liveIdx) {
          cursorRef.current = liveIdx;
          setCursor(liveIdx);
        }
      } else if (next.length > 0 && cursorRef.current >= next.length) {
        cursorRef.current = 0;
        setCursor(0);
      }
      pushLog(
        "info",
        "queue",
        `the playlist changed — the internal queue rebuilt live (${next.length} slot${next.length === 1 ? "" : "s"})`,
      );
    }
  }, [tracks, pushLog]);

  return {
    phase,
    confirmed,
    progress,
    showVideo,
    setShowVideo,
    mutedNow,
    queue,
    cursor,
    consecutive,
    failedIds,
    logs,
    note,
    playerState,
    simulated,
    apiFailed,
    plays,
    skips,
    syncLabel,
    radioHeld,
    /* v2.9.15.36 — the radio boot / room state (the "Syncing…" UI) */
    syncing,
    standby,
    roomHalted,
    roomSkips,
    start,
    togglePlay,
    manualSkip,
    restart,
    unmute,
    setMuted,
    enterSound,
    fadeOutAndStop,
    resyncNow,
    /* v2.9.15.37 — the preview surface (the studio card is local-only) */
    syncOn: sync,
    seekLocal,
    previewSlot,
    insert,
    breakNow,
    resetPlaylist,
    resetSkipCap,
    clearFailed,
    forceFailCurrent,
    setSimulatedMode,
  };
}

/* ═════════════════════════════════════════════════════════════════════════
   UI — THE STICKER (pill ⇄ card morph), ported from the prototype
   ═════════════════════════════════════════════════════════════════════════ */

type Engine = ReturnType<typeof useRadioEngine>;

/** ── one command to the RADIO DESK (/api/music/now POST, admin-guarded).
    v2.9.15.34 — shared by the studio transport (music-studio.tsx), the
    draggable rail and the queue-row clicks. Returns ok / refused. */
export async function postRadioDesk(body: {
  action: string;
  videoId?: string;
  offset?: number;
}): Promise<boolean> {
  try {
    const r = await fetch("/api/music/now", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return r.ok;
  } catch {
    return false;
  }
}

/* ── the 4-bar equalizer ── */
function Equalizer({ active }: { active: boolean }) {
  return (
    <span className="flex h-3.5 items-end gap-[2px]" aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <span
          key={i}
          className="stc-eq-bar w-[2px] origin-bottom rounded-full"
          style={{
            height: "100%",
            animation: active ? `stcEqBounce 880ms ease-in-out ${i * 120}ms infinite` : undefined,
            transform: active ? undefined : `scaleY(${0.28 + i * 0.14})`,
          }}
        />
      ))}
    </span>
  );
}

/* ── the transport pill: restart · play/pause · skip — THE ADMIN STUDIO
   CARD ONLY. Visitors never see it (the owner's spec: mute/unmute only). */
function ControlPill({
  engine,
  hasTrack,
  size = "md",
}: {
  engine: Engine;
  hasTrack: boolean;
  size?: "md" | "sm";
}) {
  const playing = engine.phase === "playing";
  const busy = engine.phase === "loading";
  const big = size === "md";

  const btnBase =
    "grid place-items-center rounded-full transition active:scale-90 disabled:opacity-25";
  const dim = big ? "h-8 w-8" : "h-6 w-6";
  const icon = big ? "h-[15px] w-[15px]" : "h-3 w-3";

  return (
    <div
      className={
        big
          ? "flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.06] p-1.5 backdrop-blur-xl"
          : "flex items-center gap-0.5 rounded-full border border-white/12 bg-white/[0.06] p-1 backdrop-blur-xl"
      }
    >
      <button
        onClick={engine.restart}
        disabled={!hasTrack}
        aria-label="Restart this song"
        title="Restart"
        className={`${btnBase} text-frost/55 hover:text-white ${dim}`}
      >
        <SkipBack className={icon} />
      </button>

      <button
        onClick={engine.togglePlay}
        disabled={busy}
        aria-label={playing ? "Pause" : "Play"}
        className={`${btnBase} bg-white text-void hover:brightness-90 ${
          big ? "h-9 w-9" : "h-7 w-7"
        } disabled:opacity-40`}
      >
        {busy ? (
          <span
            className={`animate-spin rounded-full border-2 border-void/25 border-t-void ${big ? "h-4 w-4" : "h-3 w-3"}`}
          />
        ) : playing ? (
          <Pause className={icon} />
        ) : (
          <Play className={`${icon} ml-px`} />
        )}
      </button>

      <button
        onClick={engine.manualSkip}
        disabled={!hasTrack}
        aria-label="Skip"
        title="Skip"
        className={`${btnBase} text-frost/55 hover:text-white ${dim}`}
      >
        <SkipForward className={icon} />
      </button>
    </div>
  );
}

/* ── the ONE visitor control: mute / unmute ── */
function SoundButton({ engine, size = "md" }: { engine: Engine; size?: "md" | "sm" }) {
  const muted = engine.mutedNow;
  const big = size === "md";
  return (
    <button
      onClick={(e) => {
        /* v2.9.15.33 — the pill face is one big open-the-player surface:
           the speaker must ONLY mute/unmute, never open the card. */
        e.stopPropagation();
        engine.setMuted(!muted);
      }}
      aria-label={muted ? "Unmute the radio" : "Mute the radio"}
      title={muted ? "Unmute" : "Mute"}
      className={`grid shrink-0 place-items-center rounded-full border border-white/12 bg-white/[0.06] text-frost/70 backdrop-blur-xl transition hover:bg-white/[0.14] hover:text-white active:scale-90 ${
        big ? "h-9 w-9" : "h-7 w-7"
      }`}
    >
      {muted ? (
        <VolumeX className={big ? "h-[15px] w-[15px]" : "h-3.5 w-3.5"} />
      ) : (
        <Volume2 className={big ? "h-[15px] w-[15px]" : "h-3.5 w-3.5"} />
      )}
    </button>
  );
}

/* ── the song title: a FULL seamless marquee whenever the name is long ── */
function MarqueeText({ text, className }: { text: string; className?: string }) {
  const outerRef = useRef<HTMLSpanElement | null>(null);
  const copyRef = useRef<HTMLSpanElement | null>(null);
  const [overflows, setOverflows] = useState(false);

  useEffect(() => {
    /* the decision (and the reset) land inside the timer callback —
       never synchronously in the effect body */
    const t = window.setTimeout(() => {
      try {
        const outer = outerRef.current;
        const copy = copyRef.current;
        setOverflows(!!(outer && copy && copy.offsetWidth > outer.clientWidth + 2));
      } catch {
        /* never fatal */
      }
    }, 260);
    return () => window.clearTimeout(t);
  }, [text]);

  const base = `block overflow-hidden ${className ?? ""}`;
  if (!overflows) {
    return (
      <span ref={outerRef} className={base}>
        {/* inline-block so offsetWidth reports the FULL text width even when
            the parent clips it — a block child would just fill the parent */}
        <span ref={copyRef} className="inline-block whitespace-nowrap">
          {text}
        </span>
      </span>
    );
  }
  /* long name → a full, continuous marquee (two copies, -50% loop) */
  const dur = Math.min(16, Math.max(7, Math.round(text.length * 0.42)));
  return (
    <span ref={outerRef} className={base}>
      <span className="flex w-max" style={{ animation: `stcMarquee ${dur}s linear infinite` }}>
        <span ref={copyRef} className="pr-12">
          {text}
        </span>
        <span className="pr-12" aria-hidden>
          {text}
        </span>
      </span>
    </span>
  );
}

/* ── artwork slot: cover ⇄ live video ── */
function Artwork({
  engine,
  hostRef,
  children,
}: {
  engine: Engine;
  hostRef: React.RefObject<HTMLDivElement | null>;
  children?: React.ReactNode;
}) {
  const { confirmed, showVideo } = engine;
  const hasTrack = !!confirmed;
  return (
    <div
      className="relative h-[212px] w-full shrink-0 overflow-hidden rounded-[18px] bg-white/[0.04] ring-1 ring-white/10"
      onDoubleClick={() => engine.setShowVideo(!showVideo)}
    >
      {hasTrack ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={confirmed.thumb}
          alt=""
          draggable={false}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${
            showVideo ? "opacity-0" : "opacity-100"
          }`}
        />
      ) : (
        <div
          className="absolute inset-0 grid place-items-center"
          style={{
            background:
              "radial-gradient(120% 110% at 50% 45%, rgba(27,70,200,0.55) 0%, rgba(10,28,80,0.5) 55%, rgba(2,5,18,0.9) 100%)",
          }}
        >
          <span className="relative">
            <span
              className="absolute -inset-8 rounded-full stc-soft-pulse"
              style={{
                background: "radial-gradient(circle, rgba(126,166,255,0.35) 0%, rgba(126,166,255,0) 70%)",
              }}
            />
            <span
              className={`relative grid h-14 w-14 place-items-center rounded-full border border-white/25 ${
                engine.phase === "playing" ? "stc-spin-slow" : ""
              }`}
              style={{
                background:
                  "conic-gradient(from 0deg, rgba(255,255,255,0.14), rgba(255,255,255,0.02), rgba(255,255,255,0.14))",
              }}
            >
              <Disc3 className="h-6 w-6 text-white/50" />
            </span>
          </span>
        </div>
      )}
      {children}

      {/* hidden YouTube host (single persistent instance) */}
      <div
        className={`absolute inset-0 transition-opacity duration-500 [&_iframe]:h-full [&_iframe]:w-full ${
          showVideo && hasTrack ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        <div ref={hostRef} className="h-full w-full" aria-hidden />
      </div>

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
    </div>
  );
}

/* ── the progress rail — v2.9.15.34: on the ADMIN STUDIO CARD it is a
   PUBLISHING SEEK: drag the bar to where the song should play, release,
   and the whole room lands there (POST seek → resync). On the public
   card it stays the same hairline read-only rail (visitors get no
   transport — the owner's spec). */
function SeekRail({
  engine,
  seekable,
  halted,
  hasTrack,
}: {
  engine: Engine;
  seekable: boolean;
  halted: boolean;
  hasTrack: boolean;
}) {
  const { progress } = engine;
  const railRef = useRef<HTMLDivElement | null>(null);
  /** the spot under the finger while dragging (seconds) */
  const [drag, setDrag] = useState<number | null>(null);
  /** pointer moved past the tap threshold — only a real DRAG publishes */
  const movedRef = useRef(false);
  const startXRef = useRef(0);
  /** publishing is in flight — the dot waits for the resync */
  const [busySeek, setBusySeek] = useState(false);

  const dur = progress.duration;
  const shown = drag ?? progress.current;
  const pct = dur > 0 ? Math.min(100, (shown / dur) * 100) : 0;

  const fracFromX = (clientX: number): number | null => {
    const el = railRef.current;
    if (!el || dur <= 0) return null;
    const r = el.getBoundingClientRect();
    if (r.width <= 0) return null;
    return Math.min(1, Math.max(0, (clientX - r.left) / r.width));
  };

  const publish = async (seconds: number) => {
    if (!seekable || dur <= 0 || engine.simulated) return;
    const offset = Math.max(0, Math.min(seconds, Math.max(0.5, dur - 0.8)));
    setBusySeek(true);
    /* v2.9.15.37 — the studio card is a PREVIEW: the rail moves the LOCAL
       player; only a radio-follow engine would publish the spot to the
       room, and the studio no longer runs one (the owner's limits rule). */
    if (engine.syncOn) {
      const vid = engine.confirmed?.videoId;
      if (vid) {
        const ok = await postRadioDesk({ action: "seek", videoId: vid, offset });
        if (ok) await engine.resyncNow();
      }
    } else {
      engine.seekLocal(offset);
    }
    setBusySeek(false);
  };

  const fill = (
    <div className="relative h-[1px] w-full bg-white/12">
      <div
        className="absolute left-0 top-0 h-full bg-white/80 transition-[width] duration-300 ease-linear"
        style={{
          width: `${pct}%`,
          boxShadow: "0 0 10px rgba(190,215,255,0.75)",
          transitionDuration: drag != null ? "0ms" : undefined,
        }}
      />
      {pct > 0 && (
        <div
          className="absolute top-1/2 -translate-y-1/2 transition-[left] duration-300 ease-linear"
          style={{ left: `${pct}%`, transitionDuration: drag != null ? "0ms" : undefined }}
        >
          <span
            className={`relative block -translate-x-1/2 rounded-full bg-white transition-all ${
              drag != null || busySeek ? "h-[9px] w-[9px]" : "h-[5px] w-[5px]"
            }`}
            style={{ boxShadow: "0 0 10px 2px rgba(200,220,255,0.85)" }}
          />
        </div>
      )}
    </div>
  );

  if (!seekable) {
    return (
      <div className="mt-4">
        {fill}
        <div className="mt-2.5 flex items-center justify-between font-mono text-[9px] font-light tabular tracking-[0.2em] text-frost/35">
          <span>{hasTrack && progress.current > 0 ? fmtTime(progress.current) : "0:00"}</span>
          <span className="flex items-center gap-2">
            {halted && <span className="text-glow">tap to resume</span>}
            <span>{dur > 0 ? fmtTime(dur) : "--:--"}</span>
          </span>
        </div>
      </div>
    );
  }

  const publishable = dur > 0 && !!engine.confirmed?.videoId && !engine.simulated;

  return (
    <div className="mt-4">
      <div
        ref={railRef}
        role="slider"
        tabIndex={0}
        aria-label={
          engine.syncOn
            ? "Drag to choose where the song plays for everyone — release to publish"
            : "Drag to seek the preview — the room is untouched"
        }
        aria-valuemin={0}
        aria-valuemax={Math.round(dur)}
        aria-valuenow={Math.round(shown)}
        aria-valuetext={fmtTime(shown)}
        aria-disabled={!publishable}
        onPointerDown={(e) => {
          if (!publishable) return;
          const f = fracFromX(e.clientX);
          if (f == null) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          startXRef.current = e.clientX;
          movedRef.current = false;
          setDrag(f * dur);
        }}
        onPointerMove={(e) => {
          if (drag == null) return;
          if (Math.abs(e.clientX - startXRef.current) > 3) movedRef.current = true;
          const f = fracFromX(e.clientX);
          if (f != null) setDrag(f * dur);
        }}
        onPointerUp={() => {
          if (drag == null) return;
          const sec = drag;
          setDrag(null);
          if (movedRef.current) void publish(sec);
        }}
        onPointerCancel={() => setDrag(null)}
        onKeyDown={(e) => {
          if (!publishable) return;
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            const step = e.key === "ArrowLeft" ? -5 : 5;
            void publish(Math.min(dur, Math.max(0, shown + step)));
          } else if (e.key === "Home") {
            e.preventDefault();
            void publish(0);
          } else if (e.key === "End") {
            e.preventDefault();
            void publish(Math.max(0, dur - 1));
          }
        }}
        className={`group relative -my-2.5 py-2.5 outline-none focus-visible:ring-1 focus-visible:ring-glow/50 ${
          publishable ? "cursor-pointer touch-none" : "cursor-default"
        }`}
      >
        {fill}
        {drag != null && (
          <div
            className="pointer-events-none absolute -top-8 z-20 -translate-x-1/2"
            style={{ left: `${pct}%` }}
          >
            <span className="block rounded-full border border-white/15 bg-black/85 px-2.5 py-1 font-mono text-[9.5px] font-light tabular tracking-[0.14em] text-white shadow-lg">
              {fmtTime(drag)}
            </span>
          </div>
        )}
      </div>
      <div className="mt-2.5 flex items-center justify-between font-mono text-[9px] font-light tabular tracking-[0.2em] text-frost/35">
        {drag != null ? (
          <span className="text-glow/90">
            {engine.syncOn ? `release → the room plays from ${fmtTime(drag)}` : `release → the preview plays from ${fmtTime(drag)}`}
          </span>
        ) : (
          <span>{hasTrack && progress.current > 0 ? fmtTime(progress.current) : "0:00"}</span>
        )}
        <span className="flex items-center gap-2">
          {busySeek && <span className="inline-block h-2.5 w-2.5 animate-spin rounded-full border-[1.5px] border-white/25 border-t-glow" />}
          <span className="hidden sm:inline text-frost/25">
            {engine.syncOn ? "drag the bar — the room plays from there" : "drag the bar — the preview plays from there"}
          </span>
          <span>{dur > 0 ? fmtTime(dur) : "--:--"}</span>
        </span>
      </div>
    </div>
  );
}

/* ── the expanded card face ── */
function CardFace({
  engine,
  hostRef,
  onClose,
  transport = false,
  seekable = false,
  footerLeft,
  footerRight,
}: {
  engine: Engine;
  hostRef: React.RefObject<HTMLDivElement | null>;
  /** the collapse button — the admin studio card has no collapse */
  onClose?: () => void;
  /** the full transport (restart · play · skip) — THE ADMIN STUDIO CARD
      ONLY; visitors get the mute/unmute speaker (the owner's spec). */
  transport?: boolean;
  /** v2.9.15.34 — the progress rail is DRAGGABLE. v2.9.15.37 — on the
      studio it seeks the LOCAL preview; a radio-follow engine would
      publish the spot to the room. THE ADMIN STUDIO CARD ONLY. */
  seekable?: boolean;
  /** v2.9.15.37 — footer copy override (the studio card says preview). */
  footerLeft?: string;
  footerRight?: string;
}) {
  const { confirmed, phase, progress } = engine;
  const hasTrack = !!confirmed;
  const playing = phase === "playing";
  const busy = phase === "loading";
  const halted = phase === "halted";
  const showChip = engine.mutedNow && !busy;

  return (
    <div className="flex h-full flex-col p-4">
      <Artwork engine={engine} hostRef={hostRef}>
        {/* artwork controls — z-10 so they stay ABOVE the live video: the
            owner caught the video face hiding its own close/cover buttons */}
        <div className="absolute right-2.5 top-2.5 z-10 flex gap-1.5">
          {onClose && (
            <button
              onClick={onClose}
              aria-label="Collapse the player"
              className="grid h-7 w-7 place-items-center rounded-full border border-white/15 bg-white/10 text-white backdrop-blur-md transition hover:bg-white/20 active:scale-90"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          {hasTrack && (
            <button
              onClick={() => engine.setShowVideo(!engine.showVideo)}
              aria-label={engine.showVideo ? "Show cover art" : "Show video"}
              title={engine.showVideo ? "Show cover art" : "Show video"}
              className="grid h-7 w-7 place-items-center rounded-full border border-white/15 bg-white/10 text-white backdrop-blur-md transition hover:bg-white/20 active:scale-90"
            >
              {engine.showVideo ? <ImageIcon className="h-3.5 w-3.5" /> : <Video className="h-3.5 w-3.5" />}
            </button>
          )}
        </div>

        {/* status badge */}
        <div className="absolute left-2.5 top-2.5 z-10 flex items-center gap-1.5 rounded-full border border-white/15 bg-black/40 px-2.5 py-1 backdrop-blur-md">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              playing ? "bg-white stc-soft-pulse" : busy ? "bg-glow stc-soft-pulse" : halted || engine.radioHeld ? "bg-glow" : "bg-white/35"
            }`}
          />
          <span className="font-mono text-[8.5px] font-light uppercase tracking-[0.24em] text-white/85">
            {halted
              ? "held"
              : busy || engine.syncing
                ? "syncing"
                : engine.standby
                  ? "standby"
                  : playing
                    ? "live"
                    : engine.radioHeld
                      ? "held"
                      : "ready"}
          </span>
        </div>

        {/* tap for sound */}
        {showChip && (
          <button
            onClick={engine.unmute}
            className="absolute bottom-2.5 left-2.5 z-10 flex items-center gap-1.5 rounded-full border border-white/15 bg-white/12 px-3 py-1.5 text-[11px] font-medium text-white backdrop-blur-md transition active:scale-95"
          >
            <VolumeX className="h-3.5 w-3.5" />
            Tap for sound
          </button>
        )}

        {/* the rare safe-halt recovery — not a transport control, just the
            way back into the room after 4 consecutive dead tracks */}
        {halted && (
          <button
            onClick={() => void engine.start()}
            className="absolute bottom-2.5 right-2.5 z-10 flex items-center gap-1.5 rounded-full border border-glow/40 bg-glow/15 px-3 py-1.5 text-[11px] font-medium text-glow backdrop-blur-md transition active:scale-95"
          >
            <Play className="h-3.5 w-3.5" />
            Tap to resume
          </button>
        )}
      </Artwork>

      {/* title + the ONE visitor control */}
      <div className="mt-4 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h3
            className={`font-display text-[16px] font-light leading-tight tracking-[0.02em] text-white ${
              busy ? "opacity-60" : ""
            }`}
          >
            <MarqueeText text={hasTrack ? confirmed.title : "Pre-Launch Radio"} />
          </h3>
          <p className="mt-1 flex items-center gap-1.5 truncate font-mono text-[9.5px] font-light uppercase tracking-[0.16em] text-frost/40">
            {!hasTrack && engine.syncing
              ? "syncing to the live radio…"
              : !hasTrack && engine.standby
                ? "standing by — nothing published"
                : hasTrack
                  ? confirmed.artist
                  : "streaming for everyone"}
            {(busy || engine.syncing) && (
              <span className="h-2 w-2 shrink-0 animate-spin rounded-full border-[1.5px] border-white/20 border-t-glow" />
            )}
          </p>
        </div>
        {transport ? <ControlPill engine={engine} hasTrack={hasTrack} /> : <SoundButton engine={engine} />}
      </div>

      {/* hairline progress rail — DRAGGABLE + PUBLISHES on the admin
          studio card (v2.9.15.34): the owner adjusts WHERE the song should
          play and every listener lands there */}
      <SeekRail engine={engine} seekable={seekable} halted={halted} hasTrack={hasTrack} />

      {/* footer */}
      <div className="mt-auto flex items-center gap-1.5 pt-3 font-mono text-[8.5px] font-light uppercase tracking-[0.26em] text-frost/25">
        <Lock className="h-2.5 w-2.5" />
        <span>{footerLeft ?? "queue sealed"}</span>
        <span className="ml-auto flex items-center gap-1.5 normal-case tracking-normal text-frost/25">
          <VolumeX className="h-3 w-3" />
          <span>{footerRight ?? "no previews"}</span>
        </span>
      </div>
    </div>
  );
}

/* ── the compact pill face ── */
function PillFace({ engine, onOpen }: { engine: Engine; onOpen: () => void }) {
  const { confirmed, phase } = engine;
  const hasTrack = !!confirmed;
  const playing = phase === "playing";
  const busy = phase === "loading";
  const halted = phase === "halted";

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
      aria-label="Open the pre-launch radio player"
      className="flex h-full w-full cursor-pointer items-center gap-3 px-2.5 text-left outline-none focus-visible:ring-1 focus-visible:ring-glow/60"
    >
      <span className="relative h-[44px] w-[44px] shrink-0 overflow-hidden rounded-[12px] bg-white/[0.05] ring-1 ring-white/12">
        {hasTrack ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={confirmed.thumb} alt="" draggable={false} className="h-full w-full object-cover" />
        ) : (
          <span
            className="grid h-full w-full place-items-center"
            style={{
              background: "radial-gradient(circle at 50% 45%, rgba(27,70,200,0.6) 0%, rgba(4,10,30,0.9) 75%)",
            }}
          >
            <span
              className={`block h-5 w-5 rounded-full border border-white/30 ${
                playing ? "stc-spin-slow" : ""
              }`}
              style={{
                background:
                  "conic-gradient(from 0deg, rgba(255,255,255,0.2), rgba(255,255,255,0.03), rgba(255,255,255,0.2))",
              }}
            />
          </span>
        )}
      </span>

      <span className="min-w-0 flex-1">
        <span className="block font-display text-[13.5px] font-light leading-tight tracking-[0.02em] text-white">
          <MarqueeText text={hasTrack ? confirmed.title : "Pre-Launch Radio"} />
        </span>
        <span className="mt-[3px] flex items-center gap-1.5">
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
              playing ? "bg-white" : busy ? "bg-glow stc-soft-pulse" : halted ? "bg-glow" : "bg-white/30"
            }`}
          />
          <span className="truncate font-mono text-[9px] font-light uppercase tracking-[0.16em] text-frost/40">
            {busy || engine.syncing
              ? "syncing…"
              : engine.standby
                ? "standby"
                : halted
                  ? "stream held"
                  : engine.radioHeld
                    ? "radio held"
                    : hasTrack
                      ? confirmed.artist
                      : "tap to open"}
          </span>
        </span>
      </span>

      <Equalizer active={playing} />

      <span className="shrink-0">
        <SoundButton engine={engine} size="sm" />
      </span>

      {(busy || engine.syncing) && (
        <span className="pointer-events-none absolute inset-x-4 bottom-0 h-[1px] overflow-hidden rounded-full">
          <span
            className="absolute inset-y-0 w-1/3 bg-white/70"
            style={{ animation: "stcShimmer 1.1s linear infinite", boxShadow: "0 0 8px rgba(190,215,255,0.8)" }}
          />
        </span>
      )}
    </div>
  );
}

/* ═════════════════════════════════════════════════════════════════════════
   THE TEST PANEL BODY — lives in the ADMIN music studio
   (Admin → Preloaders → Launch music). v2.9.15.32: the owner moved it OFF
   the public page entirely — visitors never see ANY of this.
   ═════════════════════════════════════════════════════════════════════════ */

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h4 className="mb-2.5 font-mono text-[8.5px] font-light uppercase tracking-[0.26em] text-frost/30">
      {children}
    </h4>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone: "ok" | "warn" | "bad" | "neutral" }) {
  return (
    <div className="rounded-xl border border-white/8 bg-white/[0.03] px-2.5 py-1.5">
      <p className="font-mono text-[8px] font-light uppercase tracking-[0.2em] text-frost/30">{label}</p>
      <p
        className={`mt-1 font-mono text-[10.5px] font-light tabular ${
          tone === "ok"
            ? "text-emerald-300"
            : tone === "warn"
              ? "text-amber-300"
              : tone === "bad"
                ? "text-rose-300"
                : "text-white/75"
        }`}
      >
        {value}
      </p>
    </div>
  );
}

const chipCls =
  "inline-flex items-center gap-1 rounded-full border px-2 py-[3px] font-mono text-[8.5px] font-light uppercase tracking-[0.14em] transition";
const btnCls =
  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[10px] font-light tracking-[0.08em] transition active:scale-[0.97] disabled:opacity-40";

export function MusicTestSections({ engine }: { engine: RadioEngine }) {
  /* v2.9.15.37 — the studio is a PREVIEW: queue-row picks play HERE only —
     no desk write, no room move (the owner's limits rule). A radio-follow
     engine (none in the studio anymore) would still publish via the desk. */
  const [slotErr, setSlotErr] = useState<string | null>(null);
  const playSlot = useCallback(
    async (_index: number, videoId: string) => {
      setSlotErr(null);
      if (engine.syncOn) {
        const ok = await postRadioDesk({ action: "seek", videoId, offset: 0 });
        if (!ok) {
          setSlotErr(
            `“${videoId}” is not in the published playlist — publish the playlist first (injected test rows never move the room)`,
          );
          return;
        }
        await engine.resyncNow();
        return;
      }
      const idx = engine.queue.findIndex((t) => t.videoId === videoId);
      if (idx < 0) {
        setSlotErr("that row is not in the current preview queue");
        return;
      }
      engine.previewSlot(idx);
    },
    [engine],
  );

  return (
    <div className="space-y-6">
      {/* header — the panel lives in the ADMIN music studio only */}
      <div className="flex items-center gap-3 border-b border-white/8 pb-3.5">
        <span className="grid h-8 w-8 place-items-center rounded-full border border-white/12 bg-white/[0.06] text-glow">
          <FlaskConical className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="font-display text-[12px] font-light tracking-[0.24em] text-white/85">TEST PANEL</p>
          <p className="mt-1 font-mono text-[8px] font-light tracking-[0.24em] text-frost/30">
            ADMIN ONLY · LIVES HERE — NEVER ON THE PUBLIC PAGE
          </p>
        </div>
      </div>

      <div className="space-y-6">
          {/* telemetry */}
          <section>
            <SectionTitle>Engine telemetry</SectionTitle>
            <div className="grid grid-cols-2 gap-1.5">
              <Stat
                label="phase"
                value={engine.phase}
                tone={engine.phase === "playing" ? "ok" : engine.phase === "halted" ? "bad" : "neutral"}
              />
              <Stat label="yt state" value={engine.playerState} tone="neutral" />
              <Stat
                label="auto-skips"
                value={`${engine.consecutive}/4`}
                tone={engine.consecutive === 0 ? "ok" : engine.consecutive >= 3 ? "bad" : "warn"}
              />
              <Stat
                label="backend"
                value={engine.simulated ? "simulated" : engine.apiFailed ? "offline" : "youtube"}
                tone={engine.simulated ? "warn" : engine.apiFailed ? "bad" : "ok"}
              />
              <Stat label="cursor" value={`${engine.cursor + 1}/${engine.queue.length}`} tone="neutral" />
              <Stat
                label="failed ids"
                value={String(engine.failedIds.length)}
                tone={engine.failedIds.length ? "warn" : "ok"}
              />
              <Stat label="played" value={String(engine.plays)} tone="neutral" />
              <Stat label="skips total" value={String(engine.skips)} tone="neutral" />
              <Stat
                label="radio sync"
                value={engine.syncLabel}
                tone={engine.syncLabel.includes("global") ? "ok" : "warn"}
              />
              <Stat
                label={engine.syncOn ? "the room" : "player"}
                value={
                  engine.syncOn
                    ? engine.roomHalted
                      ? "auto-halted (skip cap)"
                      : engine.radioHeld
                        ? "held by the desk"
                        : engine.phase === "playing"
                          ? "on air"
                          : engine.phase
                    : "preview (local)"
                }
                tone={
                  !engine.syncOn
                    ? "neutral"
                    : engine.roomHalted
                      ? "bad"
                      : engine.radioHeld
                        ? "warn"
                        : engine.phase === "playing"
                          ? "ok"
                          : "neutral"
                }
              />
              <Stat
                label="room skips"
                value={engine.syncOn ? `${engine.roomSkips}/4` : "n/a"}
                tone={engine.syncOn ? (engine.roomSkips === 0 ? "ok" : engine.roomSkips >= 3 ? "bad" : "warn") : "neutral"}
              />
            </div>
            <p className="mt-2.5 rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2 font-mono text-[9.5px] font-light tracking-[0.06em] text-frost/45">
              {engine.note}
            </p>
          </section>

          {/* inject */}
          <section>
            <SectionTitle>Inject failure mid-playback / mid-queue</SectionTitle>
            <p className="mb-2 font-mono text-[8.5px] font-light leading-relaxed tracking-[0.14em] text-frost/30">
              injected rows stay STUDIO-LOCAL (the radio never sees them) —
              they exercise the engine&apos;s failure paths here; a real radio
              track failing skips the WHOLE ROOM on the server
            </p>
            <div className="flex flex-wrap gap-1.5">
              {BROKEN_PRESETS.map((p) => (
                <button
                  key={p.key}
                  onClick={() => engine.insert({ videoId: p.videoId, title: p.key, artist: "", thumb: "", label: `INJECTED · ${p.key}` }, "next")}
                  title={p.note}
                  className={`${btnCls} border-rose-300/25 bg-rose-400/10 text-rose-200 hover:bg-rose-400/20`}
                >
                  + {p.key} → next
                </button>
              ))}
              <button
                onClick={() =>
                  engine.insert(
                    { videoId: "LXb3EKWsInQ", title: "slow (timeout test)", artist: "", thumb: "", stallMs: 9000 },
                    "next",
                  )
                }
                title="Delays readiness past the 4.5s + 3.5s budgets → exercises the timeout fallback"
                className={`${btnCls} border-amber-300/25 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20`}
              >
                + slow (stall 9s) → next
              </button>
              <button
                onClick={() => engine.insert({ videoId: "vvvvvvvvvvv", title: "forced-broken", artist: "", thumb: "", broken: true }, "next")}
                className={`${btnCls} border-glow/30 bg-glow/10 text-glow hover:bg-glow/20`}
              >
                force-broken → next
              </button>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <button
                onClick={() => engine.breakNow({ videoId: "aaaaaaaaaaa", title: "live slot swap", artist: "", thumb: "" })}
                className={`${btnCls} border-white/12 bg-white/[0.05] text-frost/70 hover:bg-white/[0.12]`}
              >
                swap live slot → dead id
              </button>
              <button
                onClick={engine.forceFailCurrent}
                className={`${btnCls} border-white/12 bg-white/[0.05] text-frost/70 hover:bg-white/[0.12]`}
              >
                force-fail current slot
              </button>
            </div>
          </section>

          {/* internal queue */}
          <section>
            <SectionTitle>Internal queue · admin eyes only</SectionTitle>
            <div className="space-y-1">
              {engine.queue.map((t, i) => {
                const failed = engine.failedIds.includes(t.videoId);
                const live = i === engine.cursor;
                return (
                  <button
                    key={`${t.videoId}-${i}`}
                    type="button"
                    onClick={() => void playSlot(i, t.videoId)}
                    title="Preview this row here — the room only moves on Publish"
                    aria-label={`Preview slot ${i + 1} here: ${t.label ?? t.title}`}
                    className={`group flex w-full items-center gap-3 rounded-2xl border px-2.5 py-2 text-left transition active:scale-[0.99] ${
                      live ? "border-glow/35 bg-glow/10" : "border-white/8 bg-white/[0.03] hover:border-glow/30 hover:bg-glow/[0.07]"
                    } ${failed ? "opacity-45" : "cursor-pointer"}`}
                  >
                    <span className="w-5 shrink-0 font-mono text-[9.5px] font-light tabular text-frost/35">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={t.thumb || thumbUrl(t.videoId)}
                      alt=""
                      className="h-7 w-7 shrink-0 rounded-lg object-cover ring-1 ring-white/12"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-[11.5px] font-light tracking-[0.05em] text-white/75">
                        {t.label ?? t.title}
                      </p>
                      <p className="truncate font-mono text-[8.5px] font-light text-frost/30">
                        {t.videoId}
                        {t.stallMs ? ` · stall ${t.stallMs}ms` : ""}
                        {t.broken ? " · forced-broken" : ""}
                      </p>
                    </div>
                    {live ? (
                      <span className={`${chipCls} border-glow/30 bg-glow/12 text-glow`}>
                        {engine.phase === "playing" ? "live" : "cursor"}
                      </span>
                    ) : (
                      <span
                        className={`${chipCls} border-white/15 bg-white/[0.06] text-frost/50 opacity-0 transition group-hover:opacity-100`}
                      >
                        <Play className="h-2.5 w-2.5" /> preview
                      </span>
                    )}
                    {failed && <span className={`${chipCls} border-rose-300/30 bg-rose-400/10 text-rose-200`}>flagged</span>}
                  </button>
                );
              })}
            </div>
            <p className="mt-2.5 font-mono text-[8.5px] font-light tracking-[0.16em] text-frost/25">
              click a row — it plays HERE in the studio only (zero radio
              writes — the room follows Publish)
            </p>
            <p className="mt-1.5 flex items-center gap-1.5 font-mono text-[8.5px] font-light tracking-[0.16em] text-frost/25">
              <Lock className="h-3 w-3" /> the visitor ui never receives this
              list — the radio API answers with the live track only
            </p>
            {slotErr && <p className="mt-1.5 font-mono text-[9.5px] font-light tracking-[0.05em] text-rose-300">{slotErr}</p>}
          </section>

          {/* log */}
          <section>
            <SectionTitle>Engine log</SectionTitle>
            <div className="stc-thin-scroll max-h-52 space-y-1 overflow-y-auto rounded-2xl border border-white/8 bg-black/45 p-2.5">
              {engine.logs.length === 0 && (
                <p className="px-1 py-2 font-mono text-[9.5px] font-light text-frost/25">no events yet</p>
              )}
              {engine.logs.map((l) => (
                <div key={l.key} className="flex gap-2 font-mono text-[9px] font-light leading-relaxed">
                  <span className="shrink-0 text-frost/25">{l.at}</span>
                  <span
                    className={`shrink-0 uppercase ${
                      l.kind === "ok"
                        ? "text-emerald-300"
                        : l.kind === "warn"
                          ? "text-amber-300"
                          : l.kind === "error"
                            ? "text-rose-300"
                            : "text-sky-300"
                    }`}
                  >
                    {l.kind}
                  </span>
                  <span className="shrink-0 text-glow/80">{l.code}</span>
                  <span className="min-w-0 text-frost/45">{l.detail}</span>
                </div>
              ))}
            </div>
          </section>

          {/* controls */}
          <section className="flex flex-wrap gap-1.5 pb-1">
            {engine.syncOn && (
              <button
                onClick={() => void engine.resyncNow()}
                className={`${btnCls} border-sky-300/25 bg-sky-400/10 text-sky-200 hover:bg-sky-400/20`}
              >
                re-sync to the radio
              </button>
            )}
            <button
              onClick={engine.resetSkipCap}
              className={`${btnCls} border-emerald-300/25 bg-emerald-400/10 text-emerald-200 hover:bg-emerald-400/20`}
            >
              <Zap className="h-3 w-3" /> reset skip cap
            </button>
            <button
              onClick={engine.clearFailed}
              className={`${btnCls} border-white/12 bg-white/[0.05] text-frost/70 hover:bg-white/[0.12]`}
            >
              clear failure flags
            </button>
            <button
              onClick={() => engine.setSimulatedMode(!engine.simulated)}
              className={`${btnCls} ${
                engine.simulated
                  ? "border-amber-300/30 bg-amber-400/12 text-amber-200"
                  : "border-white/12 bg-white/[0.05] text-frost/70 hover:bg-white/[0.12]"
              }`}
            >
              simulated audio: {engine.simulated ? "on" : "off"}
            </button>
            <button
              onClick={engine.resetPlaylist}
              className={`${btnCls} border-white/12 bg-white/[0.05] text-frost/70 hover:bg-white/[0.12]`}
            >
              <RotateCcw className="h-3 w-3" /> restore playlist
            </button>
          </section>
      </div>
    </div>
  );
}

/* ═════════════════════════════════════════════════════════════════════════
   THE ADMIN STUDIO CARD — the same card face, inline on the admin page,
   with the full transport. v2.9.15.37 — it is a PREVIEW: every transport
   move (play/pause/skip/restart/rail/rows) stays LOCAL; the room only
   moves on Publish or the desk's explicit global controls.
   ═════════════════════════════════════════════════════════════════════════ */

export function MusicStudioCard({
  engine,
  hostRef,
}: {
  engine: RadioEngine;
  hostRef: React.RefObject<HTMLDivElement | null>;
}) {
  return (
    <div
      className="stc-glass-strong stc-float-shadow shrink-0 overflow-hidden rounded-[22px]"
      style={{ width: `min(${EXPANDED_W}px, 100%)`, height: EXPANDED_H }}
    >
      {/* v2.9.15.37 — the rail seeks the LOCAL preview; publish above moves
          the room onto the playlist */}
      <CardFace
        engine={engine}
        hostRef={hostRef}
        transport
        seekable
        footerLeft="studio preview — local only"
        footerRight="the room follows publish"
      />
    </div>
  );
}

/* ═════════════════════════════════════════════════════════════════════════
   THE STICKER ITSELF (public page — visitors get mute/unmute ONLY)
   ═════════════════════════════════════════════════════════════════════════ */

export function LaunchMusicPlayer({
  settings,
  fadeOut,
  deferSound,
  onEngine,
}: {
  settings: MusicSettings;
  /** true the moment the countdown hits zero — the music FADES OUT
      smoothly, the sticker melts away, then the Explore pill takes the
      stage exactly as before. */
  fadeOut: boolean;
  /** v2.9.15.33 — the WELCOME GATE: while true the engine never fights
      for sound; the gate's Enter press calls engine.enterSound() itself. */
  deferSound?: boolean;
  /** v2.9.15.33 — hands the live engine up (the countdown page wires the
      Enter press to engine.enterSound()). */
  onEngine?: (engine: RadioEngine) => void;
}) {
  if (settings.enabled !== "true") return null;

  /* v2.9.15.36 — THE QUEUE NEVER REACHES THE PUBLIC PAGE: the owner's
     rule "front-end ekata mullu playlist queue ekama ho anith sinduwa
     kumakda kiyana eka kalin yannanna epa" now holds on the WIRE too —
     the public engine boots empty and the radio API answers with the
     active track ONLY. The full playlist exists solely inside the
     admin studio (the desk's own list for the queue view + seeks). */
  return (
    <LaunchMusicPlayerLive
      settings={{ ...settings, playlist: "[]" }}
      fadeOut={fadeOut}
      deferSound={deferSound}
      onEngine={onEngine}
    />
  );
}

function LaunchMusicPlayerLive({
  settings,
  fadeOut,
  deferSound,
  onEngine,
}: {
  settings: MusicSettings;
  fadeOut: boolean;
  deferSound?: boolean;
  onEngine?: (engine: RadioEngine) => void;
}) {
  const tracks = useMemo(() => parseMusicPlaylist(settings.playlist), [settings.playlist]);
  const soundWanted = settings.muted !== "true";

  const hostRef = useRef<HTMLDivElement | null>(null);
  const [expanded, setExpanded] = useState(false);
  /** after the fade the sticker leaves the DOM entirely */
  const [gone, setGone] = useState(false);

  /* conditional-hook guard: settings.enabled is stable per mount, and the
     enabled gate lives above this component — hooks below are unconditional. */
  const volume = useMemo(() => {
    const n = Number(settings.volume);
    return Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : 80;
  }, [settings.volume]);

  /* the engine (hooks always run — the gate is the parent's job) */
  const engine = useRadioEngine({ tracks, volume, soundWanted, sync: true, deferSound, hostRef });

  /* v2.9.15.33 — hand the live engine up so the countdown page's welcome
     gate can call engine.enterSound() on the Enter press. */
  useEffect(() => {
    onEngine?.(engine);
  });

  /* the owner's finale: the music fades out smoothly, the sticker melts
     away, and the Explore pill shows for the remaining time as before. */
  useEffect(() => {
    if (!fadeOut) return;
    engine.fadeOutAndStop(2600);
    const t = window.setTimeout(() => setGone(true), 3400);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fadeOut]);

  const open = () => {
    setExpanded(true);
    if (engine.phase === "idle" || engine.phase === "halted") void engine.start();
  };

  if (gone) return null;

  return (
    /* ── the sticker ── v2.9.15.35 — on MOBILE the pill sits horizontally
       CENTERED at its bottom seat (the owner: "mini player eka mobile
       version waladi oya thiyana thanama horizontal center karanna");
       desktop keeps the bottom-right corner. */
    <div
      className={`pointer-events-none absolute bottom-4 left-1/2 z-30 -translate-x-1/2 transition-all duration-1000 ease-out sm:bottom-6 sm:left-auto sm:right-6 sm:translate-x-0 ${
        fadeOut ? "translate-y-10 scale-[0.94] opacity-0" : "opacity-100"
      }`}
    >
      <div
        className="stc-radio-morph pointer-events-auto relative overflow-hidden rounded-[22px] stc-glass-strong stc-float-shadow"
        style={{
          width: expanded ? `min(${EXPANDED_W}px, calc(100vw - 2rem))` : `min(${COLLAPSED_W}px, calc(100vw - 2rem))`,
          height: expanded ? `min(${EXPANDED_H}px, calc(100dvh - 2rem))` : `${COLLAPSED_H}px`,
        }}
      >
        {/* expanded face — always mounted, crossfades */}
        <div
          className={`absolute inset-x-0 bottom-0 transition-all duration-[400ms] ease-out ${
            expanded ? "opacity-100 delay-[110ms]" : "pointer-events-none scale-[0.97] opacity-0"
          }`}
          style={{ height: EXPANDED_H }}
        >
          <CardFace engine={engine} hostRef={hostRef} onClose={() => setExpanded(false)} />
        </div>

        {/* collapsed pill face */}
        <div
          className={`absolute inset-x-0 bottom-0 h-[60px] transition-all duration-[300ms] ease-out ${
            expanded ? "pointer-events-none scale-[0.92] opacity-0" : "opacity-100"
          }`}
        >
          <PillFace engine={engine} onOpen={open} />
        </div>
      </div>
    </div>
  );
}
