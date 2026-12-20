"use client";

import { WorkshopView } from "@/components/workshop/WorkshopView";
import { asset } from "@/lib/site";

import { useDesktop } from "../DesktopProvider";
import { OsIcon } from "../icons";
import { useWindow } from "../window-context";

/**
 * WORKSHOP — the 3D room in a window. The room rests while the window is
 * minimised or on another workspace, and is disposed when it closes.
 * Using the computer in the room brings you back to the desktop (you are
 * already "at" KARIM.OS): the room is minimised and the windows behind it
 * take focus again. The full-screen version boots into KARIM.OS instead, and
 * the saved session (os/desktop-state.ts) brings the same windows back.
 */
export default function WorkshopApp() {
  const desktop = useDesktop();
  const win = useWindow();

  const toDesktop = () => {
    desktop.minimize(win.id);
    const others = desktop.state.windows.some(
      (w) => w.id !== win.id && !w.minimized && w.workspace === desktop.state.workspace,
    );
    // Nothing behind the room: land somewhere rather than on an empty desktop.
    if (!others) desktop.launch("welcome");
  };

  return (
    <div className="flex h-full min-h-[360px] flex-col">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line bg-bg-secondary px-3 py-1.5 font-mono text-[11px] text-fg-muted">
        <span className="truncate">~/workshop — the bench this portfolio was built on</span>
        <a
          href={asset("/workshop")}
          target="_blank"
          rel="noreferrer"
          className="flex shrink-0 items-center gap-1.5 border border-line px-2 py-0.5 text-fg-secondary transition-colors hover:border-line-strong hover:text-fg"
        >
          full screen
          <OsIcon name="external" size={11} />
        </a>
      </div>
      <div className="relative min-h-0 flex-1">
        <WorkshopView onComputer={toDesktop} paused={!win.visible} />
      </div>
    </div>
  );
}
