"use client";

import { Status } from "@/components/ui/Status";
import { profile } from "@/data/profile";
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
    <div className="px-6 pb-6 pt-7 sm:px-9 sm:pb-8 sm:pt-9">
      <p data-boot-target="meta" className="font-mono text-[10px] tracking-[0.2em] text-fg-muted sm:text-[11px]">
        {profile.degree.toUpperCase()} — {profile.university.toUpperCase()}
      </p>

      <h1
        data-boot-target="name"
        className="mt-4 font-mono text-[2.5rem] font-bold leading-[1.02] tracking-tight text-fg sm:text-[3.25rem]"
      >
        ABDALKARIM
        <br />
        DWIKAT
      </h1>

      <p data-boot-target="title" className="mt-4 font-mono text-lg text-term-green sm:text-xl">
        {profile.primaryTitle}
      </p>

      <p data-boot-target="meta" className="mt-2 font-mono text-[11px] text-fg-muted sm:text-[12px]">
        {profile.domains.join(" · ")}
      </p>

      <p data-boot-target="intro" className="prose-body mt-5 max-w-[34rem] text-[14px] sm:text-[15px]">
        {profile.heroStatement}
      </p>

      <div data-boot-target="actions" className="mt-6 flex flex-wrap gap-2">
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
