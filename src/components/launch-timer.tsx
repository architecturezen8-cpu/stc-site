"use client";

/* v2.9.15.26 — LAUNCH COUNTDOWN TIMER, THE OWNER'S THIRD PASS (owner:
   "project buy kiyana eka black screen ekene watenna one") — the finale
   rebuilt to match the admin onboarding's Stage-3 outro EXACTLY: the
   click floods the WHOLE stage to pure black first (the liquid canvas,
   vignette and grain all drown under a full-screen black veil), THEN the
   maker's credit settles in ON the black in the same two-line dress as
   the admin outro ("Project by" micro-caps over the display-font name),
   holds ~3 s, and the black lifts away into the preloader's hands.

   v2.9.15.24 — the owner's second pass:

   1. THE CREST DISC — above the admin's message line sits the preloader's
      Stage-2 white circle with the school logo inside (same radial disc,
      halo, static ring, sheen, pool and breathe, scaled a touch smaller),
      so the countdown opens with the school's face, not just words.
   2. THE EXPLORE GATE — the clock no longer auto-plays the finale when it
      zeros; it rests at 00·00·00·00 and a preloader-styled "Explore" pill
      (the Skip button's DNA: hairline border, uppercase micro-tracking,
      hover line that grows) rises beneath the clock with a soft breathing
      halo. The launch waits for the visitor.
   3. THE CLICK SEQUENCE — one click melts the countdown stage away,
      floods everything black, plays the credit, hands off
      (`stc:launch-done`) to the SitePreloader.

   v2.9.15.23 — the original countdown: a full-screen preloader-styled
   clock (Admin → Preloaders → Launch timer) in the cinematic opening's
   visual language — liquid navy canvas + vignette + grain, the admin's
   message line, a letter-wake title and a big Days/Hours/Minutes/Seconds
   clock, playing on EVERY public page via the same before-first-paint
   contract as the preloader (head bootstrap adds `stc-launch-live`:
   black stage + hidden document + 9 s mount failsafe); studios and
   maintenance never show it.

   The SitePreloader gate holds its own decision until this handoff. */

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import PreloaderFluidBackdrop from "@/components/preloader-fluid-backdrop";
import { LaunchMusicPlayer, type RadioEngine } from "@/components/launch-music-player";

export type LaunchTimerSettings = {
  enabled: string;
  at: string;
  title: string;
  message: string;
  credit: string;
  /** v2.9.15.24 — the school crest shown inside the white disc (the same
      published logo the cinematic preloader's Stage 2 uses). */
  logo: string;
  /** v2.9.15.29 — the launch music player rides the same settings contract
      (Admin → Preloaders → Launch music). */
  musicEnabled: string;
  musicPlaylist: string;
  musicVolume: string;
  musicMuted: string;
  musicDebug: string;
  /** v2.9.15.33 — the WELCOME GATE: "true" = the countdown page first
      shows Welcome with an Enter button; the Enter press is the visitor's
      first real gesture, so the radio fades in right there (browsers
      refuse to autoplay sound, but never a click). "false" = the old
      first-tap-anywhere behaviour. */
  musicWelcome: string;
};

export const LAUNCH_DONE_EVENT = "stc:launch-done";
const LIVE_CLASS = "stc-launch-live";
const Poppins = "var(--font-poppins), var(--font-display), sans-serif";

declare global {
  interface Window {
    __stcLaunchMounted?: boolean;
  }
}

/* counting → the clock runs; awaiting → zeros on stage + the Explore pill
   waits for the visitor; finale → the click sequence (black flood →
   credit on the black → lift → handoff); gone → unmounted. */
type Phase = "pending" | "counting" | "awaiting" | "finale" | "gone";

export function LaunchTimer({ settings }: { settings: LaunchTimerSettings }) {
  const pathname = usePathname();
  const [phase, setPhase] = useState<Phase>("pending");
  const [remaining, setRemaining] = useState(0);
  /* v2.9.15.26 — finale beats: creditIn settles the credit onto the
     black (900 ms in), outroOut lifts the whole black screen away
     (1200 ms) before the handoff releases the document. */
  const [creditIn, setCreditIn] = useState(false);
  const [outroOut, setOutroOut] = useState(false);
  const targetRef = useRef(0);

  /* v2.9.15.33 — THE WELCOME GATE — the owner's autoplay trick: the
     countdown page first shows "Welcome" in the middle of the same
     background, then (1 s later) the Enter button rises under it. The
     YouTube radio boots muted and streaming underneath the gate, so the
     Enter press — the visitor's first real click — unmutes it in place:
     the sound fades in at the exact global spot, no reload, no restart.
     Admin can switch the whole gate off (then the old first-tap-anywhere
     behaviour returns). */
  const welcomeGate = settings.musicEnabled === "true" && settings.musicWelcome === "true";
  const [entered, setEntered] = useState(false);
  const showWelcome = welcomeGate && !entered;
  const musicEngineRef = useRef<RadioEngine | null>(null);

  const enterSite = useCallback(() => {
    setEntered(true);
    musicEngineRef.current?.enterSound();
  }, []);

  /* Mount decision — mirror the preloader's skip rules (studios and the
     maintenance screen never show the countdown; disabled settings or a
     missing/past target simply stay gone). Resolves in a timeout callback
     (same as the preloader gate) so the effect body never sets state
     synchronously. */
  useEffect(() => {
    if (phase !== "pending") return;
    const timer = window.setTimeout(() => {
      const skip =
        pathname.startsWith("/admin") ||
        pathname.startsWith("/lms-admin") ||
        pathname.startsWith("/maintenance") ||
        settings.enabled !== "true" ||
        !document.documentElement.classList.contains(LIVE_CLASS);
      if (skip) {
        setPhase("gone");
        return;
      }
      const target = Date.parse(settings.at);
      if (!Number.isFinite(target)) {
        setPhase("gone");
        return;
      }
      targetRef.current = target;
      try {
        window.__stcLaunchMounted = true;
      } catch {
        /* never fatal */
      }
      setRemaining(Math.max(0, target - Date.now()));
      setPhase("counting");
    }, 0);
    return () => window.clearTimeout(timer);
  }, [phase, pathname, settings.enabled, settings.at]);

  /* The clock — a single interval re-reading the target; zero flips the
     screen into the AWAITING phase (v2.9.15.24): the clock rests at zeros
     and the Explore pill rises — the finale only plays when it's clicked. */
  useEffect(() => {
    if (phase !== "counting") return;
    const tick = () => {
      const left = targetRef.current - Date.now();
      if (left <= 0) {
        setRemaining(0);
        setPhase("awaiting");
      } else {
        setRemaining(left);
      }
    };
    tick();
    const iv = window.setInterval(tick, 500);
    return () => window.clearInterval(iv);
  }, [phase]);

  /* Handoff — release the document to the cinematic preloader. Removing
     the live class is what un-hides the body; the SitePreloader is
     listening for the event and starts its own opening right after. */
  const finish = useCallback(() => {
    try {
      document.documentElement.classList.remove(LIVE_CLASS);
      window.__stcLaunchMounted = undefined;
      window.dispatchEvent(new CustomEvent(LAUNCH_DONE_EVENT));
    } catch {
      /* never fatal */
    }
    setPhase("gone");
  }, []);

  /* v2.9.15.26 — the Explore click: the countdown stage melts away (the
     .lch-count-out 620 ms fade) while a full-screen black veil floods
     over EVERYTHING (the liquid canvas included) in 700 ms; on the settled
     black the credit blur-fades in at 900 ms (fully in ~1.8 s), holds
     ~3 s, then the whole black lifts away (1200 ms) and the handoff
     releases the document to the preloader. */
  const enterFinale = useCallback(() => setPhase("finale"), []);

  /* Finale timeline — starts from the CLICK: black floods (0–700 ms),
     credit in at 900 ms (fully in ~1.8 s), black starts lifting at
     4.8 s, handoff at 6.1 s — the credit holds ~3 s fully visible. */
  useEffect(() => {
    if (phase !== "finale") return;
    const t1 = window.setTimeout(() => setCreditIn(true), 900);
    const t2 = window.setTimeout(() => setOutroOut(true), 4800);
    const t3 = window.setTimeout(finish, 6100);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [phase, finish]);

  if (phase === "pending" || phase === "gone") return null;

  const total = Math.max(0, remaining);
  const cells: Array<[string, number]> = [
    ["Days", Math.floor(total / 86_400_000)],
    ["Hours", Math.floor(total / 3_600_000) % 24],
    ["Minutes", Math.floor(total / 60_000) % 60],
    ["Seconds", Math.floor(total / 1000) % 60],
  ];

  /* The preloader's Stage-2 disc, scaled a touch smaller for its new seat
     above the message line. */
  const DISC = "clamp(92px, 12.5vw, 118px)";
  const RING = "clamp(104px, 14.2vw, 134px)";
  const HALO = "clamp(130px, 17.8vw, 168px)";
  const CREST = "64%";

  const crest = settings.logo ? (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={settings.logo}
      alt=""
      className="relative object-contain"
      style={{ width: CREST, height: CREST }}
    />
  ) : (
    <svg
      viewBox="0 0 64 64"
      className="relative"
      style={{ width: CREST, height: CREST }}
      fill="none"
      stroke="#071230"
      strokeWidth="2.4"
      aria-hidden="true"
    >
      <path d="M32 6 L54 16 V34 C54 47 44 55 32 58 C20 55 10 47 10 34 V16 Z" />
      <path d="M32 18 L43 23 V33 C43 40 38 44.5 32 46.5 C26 44.5 21 40 21 33 V23 Z" fill="#071230" opacity=".92" />
      <path d="M32 6 V58" stroke="rgba(7,18,48,.25)" strokeWidth="1" />
    </svg>
  );

  /* v2.9.15.26 — the admin's credit string, split into the admin outro's
     two-line dress: "Project by Sasika Randunuge" → "Project by" (the
     micro-caps line) + "Sasika Randunuge" (the display-font line). */
  const rawCredit = (settings.credit || "Project by Sasika Randunuge").trim();
  const creditMatch = rawCredit.match(/^(.+?\sby\s+)(.+)$/i);
  const creditPrefix = creditMatch ? creditMatch[1].trim() : "";
  const creditName = creditMatch ? creditMatch[2].trim() : rawCredit;

  /* Title letters stagger in like the preloader's motto — spaces ride
     along without consuming a delay slot. */
  let letterIdx = 0;
  const titleChars = [...(settings.title.trim() || "Launching Soon")].map(
    (ch) => {
      if (ch === " ") return { ch: "\u00A0", delay: -1 };
      return { ch, delay: 1000 + letterIdx++ * 90 };
    },
  );

  return (
    <div
      data-lch-root=""
      className="fixed inset-0 z-[999999] overflow-hidden"
      role="timer"
      aria-label={`${settings.message} ${settings.title}`}
    >
      <PreloaderFluidBackdrop blur={44} />
      <div className="spo-vignette" />
      <div className="spo-grain" />

      {/* v2.9.15.29 — the launch music player: a YouTube playlist in the
          bottom-right corner (mini bar → click for the full card). Rendered
          in ONE stable position for every phase so the iframe never reloads;
          v2.9.15.32 — the moment the countdown hits zero (awaiting) the
          music FADES OUT smoothly and the sticker melts away, then the
          Explore pill takes the stage as before. v2.9.15.33 — while the
          welcome gate is up the sticker hides (it stays mounted and
          streaming underneath) and the engine holds its sound for the
          Enter press. */}
      {settings.musicEnabled === "true" && (
        <div
          className={`transition-opacity duration-700 ${
            showWelcome ? "pointer-events-none opacity-0" : "opacity-100"
          }`}
        >
          <LaunchMusicPlayer
            settings={{
              enabled: settings.musicEnabled,
              playlist: settings.musicPlaylist,
              volume: settings.musicVolume,
              muted: settings.musicMuted,
              welcome: settings.musicWelcome,
            }}
            fadeOut={phase === "awaiting" || phase === "finale"}
            deferSound={showWelcome}
            onEngine={(e) => {
              musicEngineRef.current = e;
            }}
          />
        </div>
      )}

      <div
        className={`relative grid min-h-full place-items-center px-4 text-center transition-opacity duration-700 ${
          showWelcome ? "pointer-events-none opacity-0" : "opacity-100"
        }`}
      >
        {/* Countdown stage — melts away on the Explore click */}
        <div
          className={`lch-content flex flex-col items-center ${
            phase === "finale" ? "lch-count-out" : ""
          }`}
        >
          {/* v2.9.15.24 — the white circle with our school logo, the
              preloader's Stage-2 disc (halo + static ring + sheen + pool +
              breathe), seated above the message line */}
          <div className="lch-crest relative grid place-items-center mb-6 sm:mb-8" aria-hidden="true">
            {/* faint halo sitting behind the disc, pulsing with it */}
            <div
              className="absolute rounded-full"
              style={{
                width: HALO,
                height: HALO,
                background:
                  "radial-gradient(circle, rgba(190,215,255,0.24), rgba(90,140,235,0.10) 46%, transparent 74%)",
                filter: "blur(22px)",
                animation: "spoHalo 6s ease-in-out infinite",
              }}
            />
            {/* faint static ring so the disc has something to breathe against */}
            <span
              className="absolute rounded-full border border-white/[0.13]"
              style={{ width: RING, height: RING }}
            />
            {/* the disc */}
            <div
              className="relative grid place-items-center overflow-hidden rounded-full"
              style={{
                width: DISC,
                height: DISC,
                background:
                  "radial-gradient(circle at 50% 24%, #ffffff, #eef3fb 52%, #dde6f4 100%)",
                boxShadow:
                  "0 0 52px rgba(190,215,255,0.34), 0 10px 42px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.95)",
                animation: "spoBreathe 6s ease-in-out infinite",
              }}
            >
              {/* light band gliding across the face — sits UNDER the crest */}
              <span
                className="pointer-events-none absolute inset-y-0 left-0 w-[62%]"
                aria-hidden="true"
                style={{
                  background:
                    "linear-gradient(90deg, transparent, rgba(255,255,255,0.92) 46%, rgba(255,255,255,0.92) 54%, transparent)",
                  filter: "blur(10px)",
                  transform: "skewX(-14deg) translateX(-120%)",
                  animation: "spoSheen 5s cubic-bezier(0.5,0,0.3,1) infinite 600ms",
                }}
              />
              {/* a whisper of blue rising from the bottom, gives the disc volume */}
              <span
                className="pointer-events-none absolute inset-0"
                aria-hidden="true"
                style={{
                  background:
                    "radial-gradient(circle at 50% 118%, rgba(120,165,235,0.34), transparent 58%)",
                  animation: "spoPool 6s ease-in-out infinite",
                }}
              />
              {crest}
            </div>
          </div>

          {settings.message.trim() && (
            <p
              className="lch-msg text-[10px] font-light uppercase tracking-[0.42em] text-white/45 sm:text-[11px]"
              style={{ fontFamily: Poppins }}
            >
              {settings.message.trim()}
            </p>
          )}

          <h1
            className="mt-5 select-none text-[clamp(1.9rem,6vw,3.6rem)] font-light leading-tight text-white sm:mt-6"
            style={{ fontFamily: Poppins, letterSpacing: "0.02em" }}
            aria-hidden="true"
          >
            {titleChars.map((c, i) => (
              <span
                key={i}
                className="lch-letter"
                style={c.delay >= 0 ? { animationDelay: `${c.delay}ms` } : undefined}
              >
                {c.ch}
              </span>
            ))}
          </h1>

          <div
            className="mt-6 flex items-start justify-center gap-2 sm:mt-10 sm:gap-5"
            aria-hidden="true"
          >
            {cells.map(([label, value], i) => (
              <div key={label} className="flex items-start">
                {i > 0 && (
                  <span className="mr-2 mt-[0.55em] h-px w-3 bg-white/15 sm:mr-5 sm:w-6" aria-hidden="true" />
                )}
                <div className="lch-cell flex flex-col items-center" style={{ animationDelay: `${950 + i * 120}ms` }}>
                  <span
                    key={value}
                    className="lch-digit text-[clamp(2.1rem,9vw,4.6rem)] font-extralight leading-none text-white"
                    style={{ fontFamily: Poppins, fontVariantNumeric: "tabular-nums" }}
                  >
                    {String(value).padStart(2, "0")}
                  </span>
                  <span className="mt-3 text-[8px] font-light uppercase tracking-[0.3em] text-white/40 sm:mt-4 sm:text-[9px]">
                    {label}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* v2.9.15.24 — the Explore gate: rises once the clock rests at
              zeros, the Skip button's DNA (hairline border, micro-tracking
              uppercase, hover line that grows) with the opening's breathing
              halo behind it. The click starts the finale. */}
          {phase === "awaiting" && (
            <div className="lch-explore relative mt-9 flex flex-col items-center sm:mt-11">
              {/* soft breathing glow behind the pill — the opening's halo family */}
              <span
                className="pointer-events-none absolute -inset-9 rounded-full"
                aria-hidden="true"
                style={{
                  background:
                    "radial-gradient(ellipse, rgba(190,215,255,0.14), rgba(90,140,235,0.06) 48%, transparent 74%)",
                  filter: "blur(18px)",
                  animation: "spoHalo 6s ease-in-out infinite",
                }}
              />
              <button
                type="button"
                onClick={enterFinale}
                className="group relative inline-flex items-center gap-3.5 rounded-full border border-white/20 bg-white/[0.05] px-10 py-4 text-[10px] font-light uppercase tracking-[0.42em] text-white/80 transition-all duration-500 hover:border-white/60 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 active:scale-[0.97] sm:text-[11px]"
                style={{ fontFamily: Poppins }}
                aria-label="Explore the website"
              >
                <span style={{ marginRight: "-0.42em" }}>Explore</span>
                <span
                  className="h-[1px] w-5 bg-current opacity-60 transition-all duration-500 group-hover:w-9 group-hover:opacity-100"
                  aria-hidden="true"
                />
              </button>
            </div>
          )}
        </div>

        {/* v2.9.15.26 — the finale, the admin outro's Stage-3 DNA: a
            full-screen PURE BLACK veil floods over the whole stage (the
            liquid canvas drowns under it), then the maker's credit
            settles in ON the black in the two-line dress — "Project by"
            micro-caps over the display-font name — holds ~3 s and the
            black lifts away into the preloader's hands. The admin's
            credit string splits on " by " ("Project by Sasika Randunuge"
            → the same two lines as the admin outro); a custom line
            without " by " renders whole as the big name line. */}
        {phase === "finale" && (
          <div
            aria-label="Project credit"
            className={`absolute inset-0 grid place-items-center bg-black transition-opacity ease-out ${
              outroOut ? "opacity-0 duration-[1200ms]" : "opacity-100 duration-700"
            }`}
          >
            <div className="flex w-full flex-col items-center px-6 text-center">
              <div
                className={`transition-all duration-[900ms] ease-out ${
                  creditIn
                    ? "translate-y-0 opacity-100 blur-0"
                    : "translate-y-2 opacity-0 blur-md"
                }`}
              >
                {creditPrefix && (
                  <p className="text-[10px] font-semibold uppercase tracking-[0.42em] text-white/40">
                    {creditPrefix}
                  </p>
                )}
                <p
                  className={`${
                    creditPrefix ? "mt-3" : ""
                  } max-w-xl font-display text-3xl font-semibold tracking-[-0.01em] text-white sm:text-4xl`}
                >
                  {creditName}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* v2.9.15.33 — THE WELCOME GATE — the same liquid background, the
          word "Welcome" in the middle, and (1 s later) the Enter button
          rising beneath it. The Enter press lifts the gate: the countdown
          takes the stage and the radio — already streaming muted at the
          global spot underneath — fades in for the visitor. */}
      {welcomeGate && (
        <div
          role="dialog"
          aria-label="Welcome — enter the countdown"
          aria-hidden={!showWelcome}
          className={`absolute inset-0 z-40 flex flex-col items-center justify-center px-6 text-center transition-opacity duration-700 ${
            showWelcome ? "opacity-100" : "pointer-events-none invisible opacity-0"
          }`}
        >
          <p
            className="lch-letter select-none font-display text-[clamp(2.4rem,8vw,4.6rem)] font-light leading-tight text-white"
            style={{ fontFamily: Poppins, letterSpacing: "0.04em", animationDelay: "250ms" }}
          >
            Welcome
          </p>
          <p
            className="lch-msg mt-4 text-[10px] font-light uppercase tracking-[0.42em] text-white/40 sm:text-[11px]"
            style={{ fontFamily: Poppins }}
          >
            {settings.message.trim() || "the site opens soon"}
          </p>
          <div className="lch-explore relative mt-11 flex flex-col items-center">
            {/* soft breathing glow behind the pill — the opening's halo family */}
            <span
              className="pointer-events-none absolute -inset-9 rounded-full"
              aria-hidden="true"
              style={{
                background:
                  "radial-gradient(ellipse, rgba(190,215,255,0.14), rgba(90,140,235,0.06) 48%, transparent 74%)",
                filter: "blur(18px)",
                animation: "spoHalo 6s ease-in-out infinite",
              }}
            />
            <button
              type="button"
              onClick={enterSite}
              className="group relative inline-flex items-center gap-3.5 rounded-full border border-white/20 bg-white/[0.05] px-10 py-4 text-[10px] font-light uppercase tracking-[0.42em] text-white/80 transition-all duration-500 hover:border-white/60 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 active:scale-[0.97] sm:text-[11px]"
              style={{ fontFamily: Poppins, animationDelay: "1050ms" }}
              aria-label="Enter the countdown"
            >
              <span style={{ marginRight: "-0.42em" }}>Enter</span>
              <span
                className="h-[1px] w-5 bg-current opacity-60 transition-all duration-500 group-hover:w-9 group-hover:opacity-100"
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
