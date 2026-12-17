"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import { createPortal } from "react-dom";

import { BinaryParticleEngine } from "@/components/boot/BinaryParticleEngine";
import {
  defaultPreset,
  isPresetName,
  resolveBootConfig,
  type BootConfig,
  type PresetName,
  type QualityProfile,
} from "@/components/boot/boot-transition.config";
import { buildLandingTargets } from "@/components/boot/landing-targets";
import type { BootPhase } from "@/components/boot/phases";
import {
  SESSION_KEY,
  isPreviewRequest,
  isTuneRequest,
  presetParam,
  previewAllowed,
  shouldBoot,
} from "@/components/boot/session";
import type { TuningPanelProps } from "@/components/boot/TuningPanel";
import {
  measureCarets,
  measureChars,
} from "@/components/boot/TextCoordinateExtractor";
import { promptUser } from "@/data/profile";

const COMMAND = "./start";

const STEPS = [
  "profile",
  "projects",
  "experience",
  "engineering_stack",
] as const;

/** Sequence timings, in ms. Unchanged up to READY_AT. */
const PROMPT_HOLD = 850; // blank screen — just the prompt and a caret
const TYPE_SPEED = 75; // per character of `./start`
const AFTER_TYPE = 280; // beat after the command lands, before output
const STEP_MS = 120; // per `[✓] … OK` line
const BEFORE_READY = 200;
const BEFORE_LAUNCH = 260; // "System ready." → "Launching interface..."

const TYPE_END = PROMPT_HOLD + COMMAND.length * TYPE_SPEED;
const OUTPUT_AT = TYPE_END + AFTER_TYPE;
const STEPS_END = OUTPUT_AT + STEPS.length * STEP_MS;
const READY_AT = STEPS_END + BEFORE_READY;
const LAUNCH_AT = READY_AT + BEFORE_LAUNCH;

/** Fonts normally resolve long before this; never wait longer for them. */
const FONT_WAIT_MS = 400;

function setPhaseAttr(phase: BootPhase | null) {
  const root = document.documentElement;
  if (phase) root.dataset.bootPhase = phase;
  else delete root.dataset.bootPhase;
}

/** The interface beneath — the KARIM.OS desktop, or the classic app shell —
 *  inert while it is covered, so focus cannot wander into controls the
 *  visitor cannot see yet. */
function setShellInert(inert: boolean) {
  document
    .querySelectorAll<HTMLElement>("[data-desktop-root], .terminal-shell")
    .forEach((shell) => {
      if (inert) shell.setAttribute("inert", "");
      else shell.removeAttribute("inert");
    });
}

/**
 * Boot sequence, shown once per session over the top of the already-rendered
 * page: a bare prompt, then `./start` typed out, then the init output — and
 * then the cinematic: the terminal text decomposes into its UTF-8 bits, the
 * bits flow out across the viewport, and reorganise into the landing page,
 * which is revealed character by character exactly where they settle.
 *
 * The page beneath is fully server-rendered before this mounts, so the overlay
 * never gates content for crawlers or assistive tech — it is `aria-hidden`
 * throughout. Anyone with reduced motion enabled never sees it at all, and any
 * key (Escape included) or click dismisses it instantly.
 *
 * Fail-safes, outermost first: the inline <head> script's own timeout; a
 * watchdog that force-completes the cinematic; and a try/catch around every
 * animation frame that reveals the page on any error.
 *
 * `run` replays the sequence on demand (KARIM.OS `reboot`): each new value
 * plays it once more, whatever the session flag says. 0 means "first visit
 * policy only". Reduced motion still wins — a reboot then simply resets.
 */
export function BootOverlay({ run = 0 }: { run?: number } = {}) {
  const reduceMotion = useReducedMotion();

  const [visible, setVisible] = useState(false);
  const [typed, setTyped] = useState(0);
  const [showOutput, setShowOutput] = useState(false);
  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [fastExit, setFastExit] = useState(true);
  // The overlay is portalled to <body> so the inert app shell cannot swallow
  // it. Nothing is portalled until the first client tick, keeping hydration
  // identical to the server render.
  const [portalReady, setPortalReady] = useState(false);
  // Review-only tuning panel (lazy-loaded; compiled out of normal builds).
  const [Panel, setPanel] = useState<ComponentType<TuningPanelProps> | null>(null);
  const [panelTarget, setPanelTarget] = useState<{ engine: BinaryParticleEngine; preset: PresetName } | null>(null);

  const overlayRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLCanvasElement>(null);
  const frontRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<BinaryParticleEngine | null>(null);
  const doneRef = useRef(false);
  const tuneRef = useRef(false);
  const profileRef = useRef<QualityProfile | null>(null);

  /** The single exit path: natural completion, skip, resize, error and
   *  watchdog all end here, so cleanup can never be half-done. */
  const finish = useCallback((reason: "complete" | "skip") => {
    if (doneRef.current) return;
    doneRef.current = true;
    try {
      sessionStorage.setItem(SESSION_KEY, "1");
    } catch {
      /* storage disabled — the boot simply replays next time */
    }
    const engine = engineRef.current;
    engineRef.current = null;
    // Review builds expose frame timings for profiling.
    if (previewAllowed && engine) {
      (window as unknown as { __bootStats?: unknown }).__bootStats = engine.stats;
    }
    engine?.dispose();
    // No invisible layer may ever sit over the page.
    if (overlayRef.current) overlayRef.current.style.pointerEvents = "none";
    // Drop the pre-paint cover painted by the inline <head> script.
    document.documentElement.classList.remove("booting");
    setShellInert(false);
    setPhaseAttr("complete");
    setFastExit(reason === "complete");
    setVisible(false);
  }, []);

  const skip = useCallback(() => finish("skip"), [finish]);

  const buildTargets = useCallback(
    (cfg: BootConfig) => buildLandingTargets(cfg, profileRef.current?.strokeStep ?? 0.085),
    [],
  );

  useEffect(() => {
    if (reduceMotion) return;
    // The "already booted" flag is written when the sequence ENDS, not when it
    // starts. Strict Mode invokes this effect twice in development — mount,
    // cleanup, remount — and marking it up front would make the second pass
    // bail on a flag the first pass had just written, so the boot would never
    // play at all.
    let alreadyBooted = false;
    try {
      alreadyBooted = !!sessionStorage.getItem(SESSION_KEY);
    } catch {
      /* treat as not booted */
    }
    const search = window.location.search;
    const preview = isPreviewRequest(search, previewAllowed);
    const forced = run > 0;
    if (!shouldBoot({ reducedMotion: !!reduceMotion, alreadyBooted, preview: preview || forced })) return;

    const requested = presetParam(search, previewAllowed);
    const preset: PresetName = isPresetName(requested) ? requested : defaultPreset;
    const config: BootConfig = resolveBootConfig(preset);
    const tune = isTuneRequest(search, previewAllowed);
    tuneRef.current = tune;
    const cinematicAt = LAUNCH_AT + config.timeline.launchHold;

    doneRef.current = false;
    let cancelled = false;

    // The env test is written inline (not via `previewAllowed`) so the bundler
    // sees a literal `false` in production and drops the panel chunk entirely.
    if (
      (process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_BOOT_PREVIEW === "1") &&
      tune
    ) {
      import("@/components/boot/TuningPanel").then((m) => {
        if (!cancelled) setPanel(() => m.TuningPanel);
      });
    }

    // Every state change is scheduled, never set in the effect body, so this
    // effect cannot trigger a cascading render.
    const timers: ReturnType<typeof setTimeout>[] = [
      setTimeout(() => {
        // A replay starts from the bare prompt again.
        setTyped(0);
        setShowOutput(false);
        setStep(0);
        setReady(false);
        setLaunching(false);
        setPortalReady(true);
        setVisible(true);
        setShellInert(true);
        setPhaseAttr("initializing");
      }, 0),
    ];

    // Type the command one character at a time.
    for (let i = 1; i <= COMMAND.length; i += 1) {
      timers.push(
        setTimeout(() => setTyped(i), PROMPT_HOLD + i * TYPE_SPEED),
      );
    }

    timers.push(setTimeout(() => setShowOutput(true), OUTPUT_AT));

    STEPS.forEach((_, i) => {
      timers.push(setTimeout(() => setStep(i + 1), OUTPUT_AT + (i + 1) * STEP_MS));
    });

    timers.push(setTimeout(() => setReady(true), READY_AT));
    timers.push(
      setTimeout(() => {
        setLaunching(true);
        setPhaseAttr("ready");
      }, LAUNCH_AT),
    );

    const begin = async () => {
      // Positions must come from the real font, not its fallback.
      await Promise.race([
        document.fonts?.ready ?? Promise.resolve(),
        new Promise((r) => setTimeout(r, FONT_WAIT_MS)),
      ]);
      if (cancelled || doneRef.current) return;

      const terminal = terminalRef.current;
      const back = backRef.current;
      const front = frontRef.current;
      if (!terminal || !back || !front) {
        finish("skip");
        return;
      }

      const mobile =
        window.innerWidth < config.quality.mobileBreakpoint ||
        window.matchMedia("(pointer: coarse)").matches;
      const profile = mobile ? config.quality.mobile : config.quality.desktop;
      profileRef.current = profile;

      const source = [
        ...measureChars(terminal),
        ...measureCarets(terminal),
      ];
      const targets = buildLandingTargets(config, profile.strokeStep);
      const terminalStyle = getComputedStyle(terminal);

      const engine = new BinaryParticleEngine({
        back,
        front,
        source,
        targets,
        config,
        quality: profile,
        qualityName: mobile ? "mobile" : "desktop",
        seed: (Math.random() * 2 ** 31) | 0,
        fontFamily: terminalStyle.fontFamily,
        fontWeight: terminalStyle.fontWeight,
        hold: tune,
        onFirstFrame: () => {
          // Same frame the canvas first paints the text: hand over from the
          // DOM copy, which would otherwise show through underneath.
          terminal.style.visibility = "hidden";
          if (overlayRef.current) overlayRef.current.style.backgroundColor = "transparent";
        },
        onPhase: (phase) => {
          setPhaseAttr(phase);
          // The pre-paint cover sits beneath the opaque canvas, so it can go
          // any time before the reveal. Not in the handoff frame — dropping it
          // forces a full-page repaint — but once the text is in motion.
          if (phase === "detaching") document.documentElement.classList.remove("booting");
        },
        onComplete: () => finish("complete"),
        onError: (error) => {
          if (process.env.NODE_ENV !== "production") {
            console.error("[boot] cinematic failed, revealing page", error);
          }
          finish("skip");
        },
      });
      engineRef.current = engine;
      if (tune) setPanelTarget({ engine, preset });
      engine.start();
    };

    timers.push(
      setTimeout(() => {
        begin().catch((error) => {
          if (process.env.NODE_ENV !== "production") {
            console.error("[boot] could not start cinematic", error);
          }
          finish("skip");
        });
      }, cinematicAt),
    );

    // Watchdog: whatever happens, the page is usable by this point. (Not in
    // tuning mode, which deliberately holds the last frame.)
    if (!tune) timers.push(setTimeout(() => finish("skip"), cinematicAt + config.timeline.watchdog));

    // The `booting` cover is deliberately NOT cleared here. Strict Mode runs
    // this effect twice in development — mount, cleanup, remount — and dropping
    // the cover in the cleanup would expose the page for a frame before the
    // second pass shows the overlay, which is the exact flash this is meant to
    // prevent. `finish` clears it, and the inline script's timeout is the
    // backstop if the sequence somehow never finishes.
    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
      engineRef.current?.dispose();
      engineRef.current = null;
      setShellInert(false);
    };
  }, [reduceMotion, finish, run]);

  // Let any key or click skip the sequence (Escape included). While tuning,
  // only Escape does — the panel needs the pointer and keyboard.
  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (!tuneRef.current || e.key === "Escape") skip();
    };
    const onPointer = () => {
      if (!tuneRef.current) skip();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [visible, skip]);

  // A width change (rotation, window resize) invalidates every measured
  // position: finish cleanly instead of animating toward stale targets.
  // Height-only changes — mobile browser bars — just resize the canvases.
  useEffect(() => {
    if (!visible) return;
    let width = window.innerWidth;
    const onResize = () => {
      if (window.innerWidth !== width) {
        width = window.innerWidth;
        if (engineRef.current) finish("skip");
        return;
      }
      engineRef.current?.resize();
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", skip);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", skip);
    };
  }, [visible, finish, skip]);

  if (!portalReady) return null;

  return createPortal(
    <AnimatePresence>
      {visible ? (
        <motion.div
          ref={overlayRef}
          // Decorative: the same information is in the page beneath.
          aria-hidden="true"
          data-chrome="boot"
          className="fixed inset-0 z-[80] flex items-center justify-center overflow-hidden bg-bg px-6"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: fastExit ? 0.12 : 0.32, ease: "easeOut" }}
        >
          <canvas
            ref={backRef}
            className="pointer-events-none absolute inset-0 h-full w-full"
          />
          <canvas
            ref={frontRef}
            className="pointer-events-none absolute inset-0 h-full w-full"
          />

          {previewAllowed && Panel && panelTarget ? (
            <Panel
              engine={panelTarget.engine}
              initialPreset={panelTarget.preset}
              buildTargets={buildTargets}
              onFinish={skip}
            />
          ) : null}

          {/* Discreet skip affordance. Outside the measured terminal block, so
              it never becomes particles; gone before the cinematic starts. */}
          {!launching ? (
            <p className="pointer-events-none absolute bottom-5 right-6 font-mono text-[11px] text-fg-muted/70">
              press any key to skip
            </p>
          ) : null}

          {/* Fixed block height keeps the sequence from shifting as it grows. */}
          <div
            ref={terminalRef}
            className="relative h-[220px] w-full max-w-md font-mono text-[13px] leading-relaxed"
          >
            {/* Prompt + typed command */}
            <p>
              <span className="text-term-green">{promptUser}</span>
              <span className="text-fg-muted">:~$ </span>
              <span className="text-fg">{COMMAND.slice(0, typed)}</span>
              {!showOutput ? <span className="caret ml-0.5" /> : null}
            </p>

            {/* Init output */}
            <div
              className={
                showOutput
                  ? "opacity-100 transition-opacity duration-150"
                  : "opacity-0"
              }
            >
              <p className="mt-3 text-fg-muted">Initializing portfolio...</p>

              <ul className="mt-2 space-y-0.5">
                {STEPS.map((name, i) => (
                  <li
                    key={name}
                    className={
                      i < step
                        ? "flex justify-between text-fg-secondary"
                        : "flex justify-between text-transparent"
                    }
                  >
                    <span>
                      <span className={i < step ? "text-term-green" : ""}>
                        [✓]
                      </span>{" "}
                      {name}
                    </span>
                    <span className={i < step ? "text-term-green" : ""}>OK</span>
                  </li>
                ))}
              </ul>

              <p
                className={
                  ready
                    ? "mt-3 text-term-green opacity-100 transition-opacity duration-150"
                    : "mt-3 text-term-green opacity-0"
                }
              >
                System ready.
              </p>

              {/* The cinematic's trigger. Its caret is the last thing on
                  screen to decompose into bits. */}
              <p
                className={
                  launching
                    ? "text-fg opacity-100 transition-opacity duration-150"
                    : "text-fg opacity-0"
                }
              >
                Launching interface...{" "}
                {launching ? <span className="caret" /> : null}
              </p>
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
