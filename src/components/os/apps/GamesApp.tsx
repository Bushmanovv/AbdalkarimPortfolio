"use client";

import { useSyncExternalStore } from "react";

import { apps, gameApps, type AppId } from "@/os/apps";
import { cn } from "@/lib/utils";

import { useDesktop } from "../DesktopProvider";
import { OsIcon } from "../icons";
import { rise, ui } from "../ui";

/**
 * GAMES — one desktop entry for the small games. Each game is still its own
 * app (own window, own state, Snake's best score), so nothing about them
 * changes; this window only lists and launches them.
 */

const blurb: Partial<Record<AppId, string>> = {
  snake: "Eat, grow, and don't hit the walls.",
  mines: "Clear the field without opening a mine.",
};

const accentText = { green: "text-term-green", purple: "text-term-purple" } as Partial<Record<string, string>>;

/** Snake's stored best score, read without subscribing to anything. */
function useSnakeBest(): number {
  return useSyncExternalStore(
    () => () => {},
    () => {
      try {
        const n = Number(window.localStorage.getItem("karimos.snake.best"));
        return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
      } catch {
        return 0;
      }
    },
    () => 0,
  );
}

export default function GamesApp() {
  const desktop = useDesktop();
  const best = useSnakeBest();

  const note = (id: AppId) => (id === "snake" && best > 0 ? `Best ${best}` : null);

  return (
    <div className="px-6 pb-6 pt-6">
      <p className={cn(ui.eyebrow, "os-rise")} style={rise(0)}>
        Two small games, for a short break.
      </p>
      <ul className="mt-4 divide-y divide-line/70">
        {gameApps.map((id, i) => {
          const def = apps[id];
          return (
            <li key={id} className="os-rise" style={rise(i + 1)}>
              <button
                type="button"
                data-game={id}
                onClick={(e) => desktop.launch(id, { opener: e.currentTarget })}
                className="group flex min-h-16 w-full items-center gap-4 py-3 text-left transition-colors duration-200"
              >
                <OsIcon name={id} size={28} strokeWidth={1.35} className={cn("shrink-0", accentText[def.accent] ?? "text-fg")} />
                <span className="min-w-0 flex-1">
                  <span className={cn(ui.heading, "block group-hover:text-term-green")}>{def.title}</span>
                  <span className={cn(ui.body, "block text-[13px]")}>{blurb[id] ?? def.summary}</span>
                </span>
                {note(id) ? <span className={ui.muted}>{note(id)}</span> : null}
                <span aria-hidden className="font-mono text-fg-muted transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-term-green">
                  →
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
