"use client";

import { profile } from "@/data/profile";
import type { AppId } from "@/os/apps";

import { useDesktop } from "../DesktopProvider";
import { WelcomePortrait } from "./WelcomePortrait";

/**
 * WELCOME — the first window, and the boot cinematic's destination.
 *
 * A short personal introduction: the operating system around it already
 * says "technical", so this window stays quiet — one name, one title, two
 * sentences, one clear next step.
 *
 * The `data-boot-target` hooks (meta / name / title / intro / actions) are
 * the ones the boot animation reassembles into; its configuration is
 * untouched. Every word comes from `profile.welcome` in `data/profile.ts`.
 *
 * Layout follows the window's width (container queries), not the
 * viewport's: two columns when there is room, otherwise one column with a
 * small portrait beside the name.
 */

/** Each block rises in a little after the one before it (CSS: welcome-in). */
const rise = (i: number) => ({ "--welcome-i": i }) as React.CSSProperties;

export function Welcome() {
  const desktop = useDesktop();
  const w = profile.welcome;

  const open = (id: AppId) => (e: React.MouseEvent<HTMLElement>) => {
    e.preventDefault();
    desktop.launch(id, { opener: e.currentTarget });
  };

  return (
    <div className="welcome flex min-h-full flex-col px-6 pb-5 pt-7 @[34rem]:px-10 @[34rem]:pt-8">
      <div className="grid flex-1 items-center gap-x-8 pb-[14vh] @[34rem]:pb-0 @[34rem]:grid-cols-[minmax(0,1fr)_11rem] @[44rem]:grid-cols-[minmax(0,1fr)_12.5rem]">
        <div className="min-w-0">
          <div className="flex items-end justify-between gap-5">
            <div className="min-w-0">
              <p data-boot-target="meta" className="welcome-in font-mono text-[12px] text-fg-muted" style={rise(0)}>
                {w.greeting}
              </p>
              <h1
                data-boot-target="name"
                className="welcome-in mt-2 font-sans text-[1.9rem] font-semibold leading-[1.1] tracking-[-0.02em] text-fg @[26rem]:text-[2.15rem] @[44rem]:text-[2.4rem]"
                style={rise(1)}
              >
                {w.name}
              </h1>
            </div>
            {/* Narrow window: the portrait sits beside the name, small. */}
            <WelcomePortrait className="welcome-in w-[5.25rem] shrink-0 @[34rem]:hidden" style={rise(2)} />
          </div>

          <p data-boot-target="title" className="welcome-in mt-2.5 font-mono text-[14px] text-term-green" style={rise(1)}>
            {profile.primaryTitle}
          </p>

          <div data-boot-target="intro" className="welcome-in mt-6 max-w-[30rem] space-y-3 font-sans" style={rise(2)}>
            <p className="text-[15.5px] leading-[1.6] text-fg/90 @[44rem]:text-[16px]">{w.intro}</p>
            <p className="text-[14px] leading-[1.6] text-fg-secondary">{w.detail}</p>
          </div>

          <div data-boot-target="actions" className="welcome-in mt-8 flex flex-wrap items-center gap-x-6 gap-y-3" style={rise(3)}>
            <button
              type="button"
              onClick={open("projects")}
              className="group inline-flex min-h-11 items-center gap-2 border border-term-green/40 bg-term-green/[0.07] px-4 font-mono text-[13px] text-term-green transition-colors duration-200 hover:border-term-green/70 hover:bg-term-green/[0.12]"
            >
              Explore my work
              <span aria-hidden className="transition-transform duration-200 group-hover:translate-x-0.5">
                →
              </span>
            </button>
            <button
              type="button"
              onClick={open("about")}
              className="inline-flex min-h-11 items-center font-mono text-[13px] text-fg-secondary underline decoration-line-strong underline-offset-[6px] transition-colors duration-200 hover:text-fg hover:decoration-fg-muted"
            >
              About me
            </button>
          </div>
        </div>

        <WelcomePortrait className="welcome-in hidden w-full self-center @[34rem]:block" style={rise(2)} />
      </div>

      <footer
        className="welcome-in mt-7 flex items-center justify-between gap-4 font-mono text-[11.5px] text-fg-muted"
        style={rise(4)}
      >
        <span data-boot-target="meta">{profile.location}</span>
        <span className="flex gap-1">
          <a
            href={profile.resumeUrl}
            onClick={open("resume")}
            className="inline-flex min-h-11 items-center px-2 transition-colors duration-200 hover:text-fg"
          >
            Resume ↗
          </a>
          <button
            type="button"
            onClick={open("contact")}
            className="-mr-2 inline-flex min-h-11 items-center px-2 transition-colors duration-200 hover:text-fg"
          >
            Contact ↗
          </button>
        </span>
      </footer>
    </div>
  );
}
