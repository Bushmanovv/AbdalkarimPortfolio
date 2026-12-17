"use client";

import type { MouseEvent as ReactMouseEvent } from "react";

import { apps, pinnedApps, type AppId } from "@/os/apps";
import { visibleStack, type WindowState } from "@/os/window-manager";
import { cn } from "@/lib/utils";

import { useDesktop } from "./DesktopProvider";
import { OsIcon } from "./icons";

/**
 * Bottom taskbar: launcher, quick-launch pins, one button per window on the
 * active workspace, and "show desktop". `data-chrome="terminal"` keeps it the
 * boot cinematic's landing target for the bottom strip (it took the place of
 * the classic terminal panel there).
 */

const accentText = {
  green: "text-term-green",
  cyan: "text-term-cyan",
  purple: "text-term-purple",
  yellow: "text-term-yellow",
  neutral: "text-fg-secondary",
} as const;

const accentBg = {
  green: "bg-term-green",
  cyan: "bg-term-cyan",
  purple: "bg-term-purple",
  yellow: "bg-term-yellow",
  neutral: "bg-fg-muted",
} as const;

export function Taskbar() {
  const desktop = useDesktop();
  const { state } = desktop;
  const stack = visibleStack(state);
  // Taskbar order is launch order, not stacking order — buttons must not
  // jump around as focus changes.
  const windows = [...stack].sort((a, b) => Number(a.id.split("-").pop()) - Number(b.id.split("-").pop()));

  const onPin = (app: AppId, e: ReactMouseEvent<HTMLButtonElement>) => {
    const open = stack.filter((w) => w.app === app).sort((a, b) => b.z - a.z)[0];
    if (open) desktop.toggleMinimize(open.id);
    else desktop.launch(app, { opener: e.currentTarget });
  };

  const windowMenu = (win: WindowState, el: HTMLElement, x?: number, y?: number) => {
    const r = el.getBoundingClientRect();
    desktop.openMenu({
      x: x ?? r.left,
      y: y ?? r.top - 4,
      label: `${win.title} window`,
      returnFocus: el,
      items: [
        win.minimized
          ? { label: "Restore", onSelect: () => desktop.focus(win.id) }
          : { label: "Minimize", onSelect: () => desktop.minimize(win.id) },
        {
          label: win.mode === "maximized" ? "Restore size" : "Maximize",
          onSelect: () => desktop.toggleMaximize(win.id),
          disabled: desktop.compact,
        },
        "separator",
        { label: "Close", hint: "Alt W", onSelect: () => desktop.close(win.id) },
      ],
    });
  };

  return (
    <nav
      aria-label="Taskbar"
      data-chrome="terminal"
      className="fixed inset-x-0 bottom-0 z-20 flex h-11 items-center gap-1 border-t border-line bg-bg-secondary/95 px-2 font-mono text-[12px] backdrop-blur-sm"
    >
      <button
        type="button"
        aria-label="Applications"
        aria-haspopup="dialog"
        aria-expanded={desktop.launcherOpen}
        onClick={() => desktop.setLauncherOpen((v) => !v)}
        className={cn(
          "flex h-8 w-9 shrink-0 items-center justify-center border transition-colors",
          desktop.launcherOpen
            ? "border-term-green/50 bg-term-green/10 text-term-green"
            : "border-transparent text-fg-secondary hover:border-line hover:text-fg",
        )}
      >
        <OsIcon name="grid" size={16} />
      </button>

      <span aria-hidden="true" className="mx-1 h-5 w-px bg-line" />

      <ul className="flex shrink-0 items-center gap-0.5" aria-label="Pinned applications">
        {pinnedApps.map((id) => {
          const def = apps[id];
          const running = stack.some((w) => w.app === id);
          return (
            <li key={id}>
              <button
                type="button"
                aria-label={`${def.title}${running ? " (running)" : ""}`}
                title={def.title}
                onClick={(e) => onPin(id, e)}
                className="relative flex h-8 w-9 items-center justify-center text-fg-secondary transition-colors hover:bg-elevated hover:text-fg"
              >
                <OsIcon name={id} size={17} className={accentText[def.accent]} />
                {running ? (
                  <span aria-hidden="true" className={cn("absolute bottom-0.5 h-[2px] w-2", accentBg[def.accent])} />
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>

      <span aria-hidden="true" className="mx-1 h-5 w-px bg-line" />

      <ul className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto" aria-label="Open windows">
        {windows.map((win) => {
          const def = apps[win.app as AppId];
          const active = state.focused === win.id && !win.minimized;
          return (
            <li key={win.id} className="min-w-0">
              <button
                type="button"
                aria-pressed={active}
                aria-label={`${win.title}${win.minimized ? " (minimized)" : ""}`}
                onClick={() => desktop.toggleMinimize(win.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  windowMenu(win, e.currentTarget, e.clientX, e.clientY);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
                    e.preventDefault();
                    windowMenu(win, e.currentTarget);
                  }
                }}
                className={cn(
                  "relative flex h-8 max-w-[11rem] items-center gap-2 border px-2.5 transition-colors",
                  active
                    ? "border-line-strong bg-elevated text-fg"
                    : "border-transparent text-fg-secondary hover:border-line hover:text-fg",
                  win.minimized && "text-fg-muted",
                )}
              >
                <OsIcon name={def?.id ?? "welcome"} size={14} className={cn("shrink-0", accentText[def?.accent ?? "neutral"])} />
                <span className="truncate">{win.title}</span>
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute inset-x-2 bottom-0 h-[2px]",
                    active ? "bg-term-green" : win.minimized ? "bg-transparent" : "bg-line-strong",
                  )}
                />
              </button>
            </li>
          );
        })}
      </ul>

      <button
        type="button"
        aria-label="Show desktop"
        title="Show desktop"
        onClick={() => desktop.showDesktop()}
        className="flex h-8 w-9 shrink-0 items-center justify-center text-fg-muted transition-colors hover:bg-elevated hover:text-fg"
      >
        <OsIcon name="desktop" size={16} />
      </button>
    </nav>
  );
}
