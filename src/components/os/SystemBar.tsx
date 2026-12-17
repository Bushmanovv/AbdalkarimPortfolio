"use client";

import { useRouter } from "next/navigation";
import { useRef, useSyncExternalStore } from "react";

import { Status } from "@/components/ui/Status";
import { apps, type AppId } from "@/os/apps";
import { WORKSPACES } from "@/os/window-manager";
import { cn } from "@/lib/utils";

import { useDesktop } from "./DesktopProvider";
import { OsIcon } from "./icons";

/**
 * Top system bar: identity + system menu, the launcher, the focused app's
 * name, workspaces, search, status and the clock. `data-chrome="header"` is
 * the boot cinematic's landing target for this strip — the same hook the
 * classic header used, so the animation config is unchanged.
 */

/* ── clock ───────────────────────────────────────────────────────────────── */

/** Minute-resolution clock. The server snapshot is -1, so server and client
 *  agree on first render and the time appears after hydration without a
 *  layout shift (the slot has a fixed width). */
function subscribeMinute(onTick: () => void) {
  let timer = 0;
  const schedule = () => {
    timer = window.setTimeout(() => {
      onTick();
      schedule();
    }, 60_000 - (Date.now() % 60_000) + 20);
  };
  schedule();
  return () => window.clearTimeout(timer);
}

const minuteNow = () => Math.floor(Date.now() / 60_000);

function Clock() {
  const minute = useSyncExternalStore(subscribeMinute, minuteNow, () => -1);
  const at = new Date(Math.max(0, minute) * 60_000);
  const day =
    minute < 0
      ? ""
      : new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "2-digit", month: "short" })
          .format(at)
          .replace(",", "");
  const time =
    minute < 0
      ? ""
      : new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false }).format(at);
  return (
    <time
      className="inline-block min-w-[3rem] pr-1 text-right tabular-nums text-fg-secondary sm:min-w-[9rem]"
      dateTime={minute < 0 ? undefined : at.toISOString()}
    >
      <span className="hidden sm:inline">{day}&nbsp;&nbsp;</span>
      {time}
    </time>
  );
}

/* ── bar ─────────────────────────────────────────────────────────────────── */

export function SystemBar() {
  const desktop = useDesktop();
  const router = useRouter();
  const menuButton = useRef<HTMLButtonElement>(null);
  const { state } = desktop;
  const focusedWin = state.windows.find((w) => w.id === state.focused);
  const busy = new Set(state.windows.map((w) => w.workspace));

  const openSystemMenu = () => {
    const r = menuButton.current?.getBoundingClientRect();
    desktop.openMenu({
      x: r ? r.left : 8,
      y: r ? r.bottom + 4 : 36,
      label: "KARIM.OS",
      returnFocus: menuButton.current,
      items: [
        { label: "About KARIM.OS", onSelect: () => desktop.launch("welcome") },
        { label: "Applications…", hint: "⌘K", onSelect: () => desktop.setLauncherOpen(true) },
        "separator",
        { label: "Show desktop", onSelect: () => desktop.showDesktop() },
        { label: "Classic view", onSelect: () => router.push("/classic") },
        "separator",
        { label: "Reboot", onSelect: () => desktop.reboot() },
      ],
    });
  };

  return (
    <header
      data-chrome="header"
      className="fixed inset-x-0 top-0 z-20 flex h-8 items-center gap-1 border-b border-line bg-bg-secondary/95 px-2 font-mono text-[12px] backdrop-blur-sm"
    >
      <button
        ref={menuButton}
        type="button"
        aria-haspopup="menu"
        aria-expanded={desktop.menu?.label === "KARIM.OS"}
        onClick={openSystemMenu}
        className="flex h-6 items-center gap-2 px-2 text-fg transition-colors hover:bg-elevated"
      >
        <span aria-hidden="true" className="inline-block h-2 w-2 bg-term-green" />
        <span className="tracking-[0.14em]">KARIM.OS</span>
      </button>

      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={desktop.launcherOpen}
        onClick={() => desktop.setLauncherOpen((v) => !v)}
        className="h-6 px-2 text-fg-secondary transition-colors hover:bg-elevated hover:text-fg"
      >
        Applications
      </button>

      {focusedWin ? (
        <span className="ml-1 hidden min-w-0 items-center gap-1.5 border-l border-line pl-3 text-fg-secondary md:flex">
          <OsIcon name={apps[focusedWin.app as AppId]?.id ?? "welcome"} size={12} className="shrink-0 text-fg-muted" />
          <span className="truncate">{focusedWin.title}</span>
        </span>
      ) : null}

      <div className="ml-auto flex items-center gap-1">
        <nav aria-label="Workspaces" className="mr-2 hidden items-center gap-1 sm:flex">
          {Array.from({ length: WORKSPACES }, (_, i) => {
            const active = state.workspace === i;
            return (
              <button
                key={i}
                type="button"
                aria-label={`Workspace ${i + 1}${active ? " (current)" : ""}${busy.has(i) ? ", has windows" : ""}`}
                aria-current={active ? "true" : undefined}
                onClick={() => desktop.setWorkspace(i)}
                className={cn(
                  "relative flex h-5 w-5 items-center justify-center border text-[10px] transition-colors",
                  active
                    ? "border-term-green/50 bg-term-green/10 text-term-green"
                    : "border-line text-fg-muted hover:border-line-strong hover:text-fg",
                )}
              >
                {i + 1}
                {busy.has(i) && !active ? (
                  <span aria-hidden="true" className="absolute -bottom-[3px] h-[2px] w-2 bg-fg-muted" />
                ) : null}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => desktop.setLauncherOpen(true)}
          aria-label="Search applications and projects"
          className="flex h-6 items-center gap-2 px-2 text-fg-secondary transition-colors hover:bg-elevated hover:text-fg"
        >
          <OsIcon name="search" size={13} />
          <span className="hidden sm:inline">Search</span>
          <kbd className="hidden border border-line px-1 text-[10px] text-fg-muted sm:inline">⌘K</kbd>
        </button>

        <span aria-hidden="true" className="mx-1 hidden h-4 w-px bg-line md:block" />
        <Status label="ONLINE" pulse className="mx-2 hidden text-[11px] md:inline-flex" />
        <span aria-hidden="true" className="mx-1 hidden h-4 w-px bg-line sm:block" />

        <Clock />
      </div>
    </header>
  );
}
