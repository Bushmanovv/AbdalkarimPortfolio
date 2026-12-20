"use client";

import { useState } from "react";

import { cn } from "@/lib/utils";
import { flagMine, newMines, revealMine, type MinesState } from "@/os/games";

/**
 * Mines: clear the field without opening a mine. Numbers count the mines
 * around a cell. Click opens, right-click flags; on touch screens, switch the
 * flag mode on. The first click is always safe.
 */

const W = 9;
const H = 9;
const MINES = 10;

const NUMBER_COLOUR = ["", "text-term-cyan", "text-term-green", "text-term-yellow", "text-term-purple", "text-term-red", "text-term-red", "text-term-red", "text-term-red"];

export default function MinesApp() {
  const [game, setGame] = useState<MinesState>(() => newMines(W, H, MINES));
  const [flagMode, setFlagMode] = useState(false);
  const flags = game.cells.filter((c) => c.flag).length;
  const done = game.status === "won" || game.status === "lost";

  const open = (i: number) => setGame((g) => (flagMode ? flagMine(g, i) : revealMine(g, i)));

  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 bg-bg p-4 font-mono text-[13px] select-none">
      <div className="flex w-full max-w-[20rem] items-center justify-between text-fg-secondary">
        <span>
          mines <span className="text-term-yellow">{MINES - flags}</span>
        </span>
        <button
          type="button"
          onClick={() => {
            setGame(newMines(W, H, MINES));
            setFlagMode(false);
          }}
          className="rounded border border-line px-2 py-0.5 hover:border-line-strong hover:text-fg"
        >
          new game
        </button>
      </div>

      <div
        role="grid"
        aria-label="Mines field"
        className="grid gap-[3px]"
        style={{ gridTemplateColumns: `repeat(${W}, 1fr)` }}
        onContextMenu={(e) => e.preventDefault()}
      >
        {game.cells.map((c, i) => {
          const shown = c.open ? (c.mine ? "*" : c.near ? String(c.near) : "") : c.flag ? "⚑" : "";
          return (
            <button
              key={i}
              type="button"
              role="gridcell"
              aria-label={c.open ? (c.mine ? "mine" : `${c.near} mines near`) : c.flag ? "flagged" : "closed"}
              disabled={done || c.open}
              onClick={() => open(i)}
              onContextMenu={(e) => {
                e.preventDefault();
                setGame((g) => flagMine(g, i));
              }}
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-[3px] border text-[13px] font-semibold",
                c.open
                  ? c.mine
                    ? "border-term-red/60 bg-term-red/15 text-term-red"
                    : cn("border-transparent bg-bg-secondary/60", NUMBER_COLOUR[c.near])
                  : "border-line-strong bg-[#1b232d] text-term-yellow shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] hover:bg-[#222c38]",
              )}
            >
              {shown}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-pressed={flagMode}
          onClick={() => setFlagMode((f) => !f)}
          className={cn(
            "rounded border px-2 py-0.5",
            flagMode ? "border-term-yellow/60 text-term-yellow" : "border-line text-fg-secondary hover:text-fg",
          )}
        >
          ⚑ flag mode {flagMode ? "on" : "off"}
        </button>
        <p
          className={cn(
            game.status === "won" ? "text-term-green" : game.status === "lost" ? "text-term-red" : "text-fg-muted",
          )}
        >
          {game.status === "won"
            ? "cleared!"
            : game.status === "lost"
              ? "boom — try again"
              : "right-click to flag"}
        </p>
      </div>
    </div>
  );
}
