"use client";

import { useLayoutEffect, useRef, useState } from "react";

import { profile } from "@/data/profile";
import type { AppId } from "@/os/apps";
import { INTRO, INTRO_KEY, introMode, type IntroMode } from "@/os/welcome-intro";

import { useDesktop } from "../DesktopProvider";
import { CraneLogo, type CraneState } from "./CraneLogo";

/**
 * WELCOME — the first window, and the boot cinematic's destination.
 *
 * An identity screen, not a hero: the crane, `~ $ whoami`, the name, the
 * title, two ways in, and a quiet footer. One centred column, monospace
 * throughout (the Terminal's own `--font-mono`), hierarchy from size,
 * weight and colour only. Every word comes from `profile.welcome`.
 *
 * The `data-boot-target` hooks (name / title / intro = `whoami` / actions /
 * meta = footer) are the ones
 * the boot animation reassembles into; its configuration is untouched.
 *
 * Opening sequence (os/welcome-intro.ts): once per browser session; the
 * server-rendered markup is always the final state, so crawlers, the boot
 * cinematic and reduced motion all see it settled. The sequence is CSS
 * (`.welcome[data-intro]` in globals.css) plus one short canvas run for the
 * crane; nothing loops afterwards. Elements only fade, so nothing moves.
 */

type Phase = { mode: IntroMode; crane: CraneState };
const SETTLED: Phase = { mode: "none", crane: "final" };

const delay = (ms: number) => ({ "--d": `${ms}ms` }) as React.CSSProperties;

function readPlayed(): boolean {
  try {
    return window.sessionStorage.getItem(INTRO_KEY) === "1";
  } catch {
    return true; // storage blocked: never replay on every open
  }
}

function markPlayed() {
  try {
    window.sessionStorage.setItem(INTRO_KEY, "1");
  } catch {
    /* storage blocked */
  }
}

export function Welcome() {
  const desktop = useDesktop();
  const w = profile.welcome;
  const [phase, setPhase] = useState<Phase>(SETTLED);

  // Decide before the first client paint, so a fresh window never flashes
  // its final state first.
  // Decided once per mount: the effect may run twice (Strict Mode), and the
  // second run must not read the flag the first one just wrote.
  const decided = useRef<IntroMode | null>(null);

  useLayoutEffect(() => {
    const root = document.documentElement;
    if (decided.current === null) {
      decided.current = introMode({
        reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        played: readPlayed(),
        booting: root.classList.contains("booting"),
      });
      if (decided.current !== "none") markPlayed();
    }
    const mode = decided.current;
    if (mode === "none") return;
    // Browser-only state (session flag, motion preference, boot cover): the
    // server markup must be the settled state, so the switch happens here,
    // once, before the first client paint.
    setPhase({ mode, crane: mode === "full" || !root.classList.contains("booting") ? "reveal" : "hidden" });
    if (mode === "full" || !root.classList.contains("booting")) return;
    // Under the boot cinematic: hold the crane until the boot uncovers the
    // page, then let it materialise.
    const observer = new MutationObserver(() => {
      if (root.classList.contains("booting")) return;
      observer.disconnect();
      setPhase({ mode, crane: "reveal" });
    });
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  const open = (id: AppId) => (e: React.MouseEvent<HTMLElement>) => {
    e.preventDefault();
    desktop.launch(id, { opener: e.currentTarget });
  };

  const full = phase.mode === "full" ? "full" : undefined;
  const typeMs = w.command.length * INTRO.keyMs;

  return (
    <div
      className="welcome flex min-h-full flex-col px-6 pb-4 pt-6 font-mono @[34rem]:px-8"
      data-intro={full}
      style={{ "--type-ms": `${typeMs}ms`, "--keys": w.command.length } as React.CSSProperties}
    >
      <div className="flex flex-1 items-center justify-center py-6">
        <div className="flex w-full max-w-[26rem] flex-col items-center text-center">
          <CraneLogo state={phase.crane} className="w-[7.5rem] @[34rem]:w-[8.5rem] @[52rem]:w-[9.5rem]" />

          <p
            data-boot-target="intro"
            className="mt-7 text-[12.5px] text-fg-muted @[34rem]:mt-8 @[34rem]:text-[13px]"
          >
            {/* The ghost reserves the final width, so typing never shifts the centred line. */}
            <span className="inline-grid">
              <span aria-hidden className="invisible col-start-1 row-start-1 whitespace-pre">
                {w.prompt} {w.command}
              </span>
              <span className="col-start-1 row-start-1 whitespace-pre text-left">
                <span className="welcome-step" style={delay(INTRO.prompt)}>
                  {w.prompt}{" "}
                </span>
                <span className="relative inline-block">
                  <span className="welcome-typed" style={delay(INTRO.typeFrom)}>
                    {w.command}
                  </span>
                  <span className="welcome-caret" />
                </span>
              </span>
            </span>
          </p>

          <h1
            data-boot-target="name"
            className="welcome-step mt-3 text-[1.45rem] font-semibold leading-[1.2] tracking-[-0.01em] text-fg @[34rem]:text-[1.7rem] @[52rem]:text-[1.85rem]"
            style={delay(INTRO.name)}
          >
            {w.name}
          </h1>

          <p
            data-boot-target="title"
            className="welcome-step mt-2 text-[13.5px] text-term-green @[34rem]:text-[14px]"
            style={delay(INTRO.title)}
          >
            {w.title}
          </p>

          <div
            data-boot-target="actions"
            className="welcome-step mt-7 flex flex-wrap items-center justify-center gap-x-7 gap-y-1 text-[13px] @[34rem]:mt-8"
            style={delay(INTRO.actions)}
          >
            <button
              type="button"
              onClick={open("projects")}
              className="group inline-flex min-h-11 items-center gap-2 px-1 text-term-green underline decoration-transparent underline-offset-[6px] transition-colors duration-200 hover:decoration-term-green/60"
            >
              {w.primary}
              <span aria-hidden className="transition-transform duration-200 group-hover:translate-x-0.5">
                →
              </span>
            </button>
            <button
              type="button"
              onClick={open("about")}
              className="inline-flex min-h-11 items-center px-1 text-fg-secondary underline decoration-transparent underline-offset-[6px] transition-colors duration-200 hover:text-fg hover:decoration-fg-muted"
            >
              {w.secondary}
            </button>
          </div>
        </div>
      </div>

      <footer
        data-boot-target="meta"
        className="welcome-step flex items-center justify-between gap-4 text-[11.5px] text-fg-muted"
        style={delay(INTRO.footer)}
      >
        <span>{w.footer}</span>
        <span className="inline-flex items-center gap-2">
          {w.session}
          <span aria-hidden className="welcome-step text-[9px] leading-none text-term-green" style={delay(INTRO.dot)}>
            ●
          </span>
        </span>
      </footer>
    </div>
  );
}
