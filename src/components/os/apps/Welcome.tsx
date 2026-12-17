"use client";

import { Status } from "@/components/ui/Status";
import { profile } from "@/data/profile";
import { asset } from "@/lib/site";
import type { AppId } from "@/os/apps";
import { cn } from "@/lib/utils";

import { useDesktop } from "../DesktopProvider";

/**
 * WELCOME — the first window, and the boot cinematic's destination.
 *
 * The `data-boot-target` hooks are the ones the original landing hero used
 * (meta / name / title / intro / actions), so the binary flow reassembles
 * into this window with the animation's configuration untouched. All text
 * comes from `data/profile.ts`.
 */

const action =
  "inline-flex items-center justify-center border px-3.5 py-2 font-mono text-[11px] tracking-wide transition-colors duration-150";

export function Welcome() {
  const desktop = useDesktop();

  const open = (id: AppId) => (e: React.MouseEvent<HTMLButtonElement>) =>
    desktop.launch(id, { opener: e.currentTarget });

  return (
    <div className="px-6 pb-6 pt-7 @[46rem]:px-9 @[46rem]:pb-7 @[46rem]:pt-8">
      {/* Wide window: identity on the left, portrait on the right. Narrow
          window (or phone): one column, no portrait — the name leads. Laid
          out by the window's width (container query), not the viewport's. */}
      <div className="grid gap-x-9 @[46rem]:grid-cols-[minmax(0,1fr)_13.5rem]">
        <div className="min-w-0">
          <p data-boot-target="meta" className="font-mono text-[10px] tracking-[0.2em] text-fg-muted @[46rem]:text-[11px]">
            {profile.degree.toUpperCase()} — {profile.university.toUpperCase()}
          </p>

          <h1
            data-boot-target="name"
            className="mt-4 font-mono text-[2.4rem] font-bold leading-[1.02] tracking-tight text-fg @[30rem]:text-[2.9rem] @[46rem]:text-[3.1rem]"
          >
            ABDALKARIM
            <br />
            DWIKAT
          </h1>

          <p data-boot-target="title" className="mt-4 font-mono text-lg text-term-green @[46rem]:text-xl">
            {profile.primaryTitle}
          </p>

          <p data-boot-target="meta" className="mt-2 font-mono text-[11px] leading-5 text-fg-muted @[46rem]:text-[12px]">
            {profile.domains.join(" · ")}
          </p>

          <p data-boot-target="intro" className="prose-body mt-5 max-w-[34rem] text-[14px] @[46rem]:text-[15px]">
            {profile.heroStatement}
          </p>

          <div data-boot-target="actions" className="mt-6 grid grid-cols-2 gap-2 @[30rem]:flex @[30rem]:flex-wrap">
            <button
              type="button"
              onClick={open("projects")}
              className={cn(action, "border-term-green/50 bg-term-green/10 text-term-green hover:border-term-green hover:bg-term-green/20")}
            >
              [ VIEW PROJECTS ]
            </button>
            <button type="button" onClick={open("resume")} className={cn(action, "border-line bg-elevated text-fg hover:border-line-strong")}>
              [ VIEW RESUME ]
            </button>
            <button type="button" onClick={open("about")} className={cn(action, "border-line bg-elevated text-fg hover:border-line-strong")}>
              [ ABOUT ME ]
            </button>
            <button type="button" onClick={open("contact")} className={cn(action, "border-line bg-elevated text-fg hover:border-line-strong")}>
              [ CONTACT ]
            </button>
          </div>
        </div>

        {/* The published terminal-art portrait (the same asset as the About
            page). The interactive 3D ASCII portrait takes this slot once a
            real facial reconstruction is approved. */}
        <figure className="hidden @[46rem]:block">
          <div className="relative aspect-[2/3] w-full overflow-hidden border border-line bg-bg">
            {/* eslint-disable-next-line @next/next/no-img-element -- static
                export: no optimiser, and the file is already a sized webp */}
            <img
              src={asset("/karim-terminal.webp")}
              alt="Portrait of Abdalkarim Dwikat rendered as phosphor-green terminal art"
              width={480}
              height={720}
              decoding="async"
              className="h-full w-full object-cover"
            />
          </div>
          <figcaption className="mt-2 flex items-center justify-between font-mono text-[10px] text-fg-muted">
            <span>~/karim.png</span>
            <span>{profile.location.split(",")[0]}</span>
          </figcaption>
        </figure>
      </div>

      <div className="mt-7 border-t border-line pt-5">
        {/* Two versions chosen by CSS, not JS, so server and client markup
            always match. The compact breakpoint mirrors COMPACT_BREAKPOINT. */}
        <p className="prose-body hidden text-[13px] md:block">
          This is a working desktop. Open anything from the icons on the left or the taskbar, or press{" "}
          <kbd className="border border-line px-1 font-mono text-[11px] text-fg-secondary">⌘K</kbd> to search.
          Windows drag by their title bar, resize from their edges and snap to the screen sides. Close this
          window whenever you like.
        </p>
        <p className="prose-body text-[13px] md:hidden">
          This is a working desktop. Close this window to see the apps, tap one to open it, and use{" "}
          <span className="font-mono text-[12px] text-fg-secondary">‹</span> to come back. Search is the
          magnifier in the top bar.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1.5">
          <Status label={profile.status.toUpperCase()} pulse className="text-[11px]" />
          <span className="font-mono text-[11px] text-fg-muted">{profile.location}</span>
        </div>
      </div>
    </div>
  );
}
