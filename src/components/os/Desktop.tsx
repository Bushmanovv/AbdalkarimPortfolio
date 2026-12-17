"use client";

import { lazy, Suspense, useEffect } from "react";

import { BootOverlay } from "@/components/home/BootOverlay";
import { isAppId } from "@/os/apps";

import { AppContent, preloadApps } from "./app-components";
import { ContextMenu } from "./ContextMenu";
import { DesktopIcons } from "./DesktopIcons";
import { DigitalHorizon } from "./DigitalHorizon";
import { DesktopProvider, useDesktop } from "./DesktopProvider";
import { SystemBar } from "./SystemBar";
import { Taskbar } from "./Taskbar";
import { AppWindow } from "./Window";

/**
 * KARIM.OS — DESKTOP
 * ==================
 *
 * Composition root. Layers, bottom to top:
 *   wallpaper → desktop icons → windows (own stacking context) → system bar
 *   and taskbar → launcher and context menu → boot overlay (portalled to body)
 *
 * The whole desktop is server-rendered — wallpaper, icons, bars and the
 * Welcome window — so the boot cinematic always has a complete, painted
 * interface beneath it to reassemble into, and nothing loads in after it.
 */

const loadLauncher = () => import("./Launcher");
const Launcher = lazy(loadLauncher);

/** Keyboard shortcuts. Alt (Option on macOS) is matched by `code`, since
 *  Option rewrites `key` into symbols there. */
function useShortcuts() {
  const desktop = useDesktop();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.documentElement.classList.contains("booting")) return;
      const t = e.target as HTMLElement | null;
      const typing = !!t?.closest("input, textarea, [contenteditable='true']");

      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.code === "KeyK") {
        e.preventDefault();
        desktop.setLauncherOpen((v) => !v);
        return;
      }
      if (!e.altKey || e.metaKey || e.ctrlKey) return;

      if (e.code === "Backquote") {
        e.preventDefault();
        desktop.cycle(e.shiftKey ? -1 : 1);
        return;
      }
      const ws = /^Digit([1-4])$/.exec(e.code);
      if (ws) {
        e.preventDefault();
        desktop.setWorkspace(Number(ws[1]) - 1);
        return;
      }
      if (typing) return;
      const id = desktop.state.focused;
      if (!id) return;
      const win = desktop.state.windows.find((w) => w.id === id);
      if (!win) return;
      switch (e.code) {
        case "KeyW":
          e.preventDefault();
          desktop.close(id);
          break;
        case "ArrowUp":
          e.preventDefault();
          desktop.toggleMaximize(id);
          break;
        case "ArrowDown":
          e.preventDefault();
          if (win.mode !== "normal") desktop.snap(id, "normal");
          else desktop.minimize(id);
          break;
        case "ArrowLeft":
          e.preventDefault();
          desktop.snap(id, win.mode === "snap-left" ? "normal" : "snap-left");
          break;
        case "ArrowRight":
          e.preventDefault();
          desktop.snap(id, win.mode === "snap-right" ? "normal" : "snap-right");
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [desktop]);
}

function Wallpaper({ covered }: { covered: boolean }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <DigitalHorizon covered={covered} />
      {/* Calms the landscape behind the icon column, so labels stay legible
          without dimming the rest of the view. */}
      <div className="absolute inset-y-0 left-0 w-56 bg-linear-to-r from-bg/85 via-bg/55 to-transparent sm:w-64" />
      <div className="absolute bottom-10 right-0 h-28 w-72 bg-[radial-gradient(ellipse_at_70%_60%,var(--color-bg)_20%,transparent_72%)] opacity-90" />
      <div className="absolute bottom-16 right-6 text-right font-mono sm:bottom-[4.5rem] sm:right-8">
        <p className="text-[13px] tracking-[0.42em] text-fg-muted/45">KARIM.OS</p>
        <p className="mt-1 text-[10px] tracking-[0.2em] text-fg-muted/35">DESKTOP EDITION</p>
      </div>
    </div>
  );
}

function DesktopInner() {
  const desktop = useDesktop();
  useShortcuts();

  // Warm the app and launcher chunks once the boot has settled.
  useEffect(() => {
    const idle =
      window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 1200));
    const handle = idle(() => {
      preloadApps();
      void loadLauncher();
    });
    return () => {
      if (window.cancelIdleCallback && typeof handle === "number") window.cancelIdleCallback(handle);
    };
  }, []);

  const backgroundMenu = (x: number, y: number) =>
    desktop.openMenu({
      x,
      y,
      label: "Desktop",
      items: [
        { label: "Open Welcome", onSelect: () => desktop.launch("welcome") },
        { label: "Applications…", hint: "⌘K", onSelect: () => desktop.setLauncherOpen(true) },
        { label: "Open Resume.pdf", onSelect: () => desktop.launch("resume") },
        "separator",
        { label: "Show desktop", onSelect: () => desktop.showDesktop() },
        { label: "Reboot", onSelect: () => desktop.reboot() },
      ],
    });

  // Render every workspace's windows (hidden ones keep their state), in a
  // stable order so React never remounts a window when stacking changes.
  const windows = desktop.state.windows;
  // A maximised, visible window on the active workspace hides the wallpaper
  // entirely, so its animation can rest.
  const covered = windows.some(
    (w) => w.workspace === desktop.state.workspace && !w.minimized && w.mode === "maximized",
  );

  return (
    <div
      data-desktop-root=""
      className="fixed inset-0 select-none overflow-hidden bg-bg font-mono text-fg"
      onContextMenu={(e) => {
        const t = e.target as HTMLElement;
        // Native menu stays available inside app content (copy, links…).
        if (t.closest("[data-window], [role='menu'], header, nav[aria-label='Taskbar']")) return;
        e.preventDefault();
        backgroundMenu(e.clientX, e.clientY);
      }}
    >
      <Wallpaper covered={covered} />
      <DesktopIcons />

      {/* Own stacking context: window z-indices grow without bound and must
          never climb over the bars. The layer itself never takes pointer
          events — only the windows in it do. */}
      <div className="pointer-events-none absolute inset-0 isolate z-10">
        {windows.map((win) =>
          isAppId(win.app) ? (
            <AppWindow key={win.id} win={win}>
              <AppContent app={win.app} arg={win.arg} />
            </AppWindow>
          ) : null,
        )}
      </div>

      <SystemBar />
      <Taskbar />

      {desktop.launcherOpen ? (
        <Suspense fallback={null}>
          <Launcher />
        </Suspense>
      ) : null}
      <ContextMenu />

      <BootOverlay run={desktop.bootRun} />
    </div>
  );
}

export function Desktop() {
  return (
    <DesktopProvider>
      <DesktopInner />
    </DesktopProvider>
  );
}
