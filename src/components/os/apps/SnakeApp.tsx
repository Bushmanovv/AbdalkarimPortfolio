"use client";

import { useEffect, useRef, useState } from "react";

import { newSnake, stepSnake, type Dir, type SnakeState } from "@/os/games";

import { useWindow } from "../window-context";

/**
 * Snake, drawn in characters. Arrow keys or WASD steer, Space pauses; on touch
 * screens, swipe on the board or use the pad. It only runs while its window
 * is focused and visible.
 */

const W = 24;
const H = 16;
const BEST_KEY = "karimos.snake.best";

function readBest(): number {
  try {
    if (typeof localStorage === "undefined") return 0;
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

const KEYS: Record<string, Dir> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  w: "up",
  s: "down",
  a: "left",
  d: "right",
};

export default function SnakeApp() {
  const win = useWindow();
  const [game, setGame] = useState<SnakeState>(() => newSnake(W, H));
  const [paused, setPaused] = useState(true);
  const [best, setBest] = useState(readBest);
  const turns = useRef<Dir[]>([]);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const active = win.focused && win.visible;

  const restart = () => {
    turns.current = [];
    setBest((b) => Math.max(b, game.score));
    setGame(newSnake(W, H));
    setPaused(false);
  };
  const steer = (d: Dir) => {
    if (game.over) return;
    if (turns.current.length < 3) turns.current.push(d);
    setPaused(false);
  };

  // Keyboard, while this window has focus.
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.metaKey || e.ctrlKey) return;
      const d = KEYS[e.key] ?? KEYS[e.key.toLowerCase()];
      if (d) {
        e.preventDefault();
        steer(d);
      } else if (e.key === " ") {
        e.preventDefault();
        if (game.over) restart();
        else setPaused((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // The clock: a little faster as the snake grows.
  const running = active && !paused && !game.over;
  useEffect(() => {
    if (!running) return;
    const ms = Math.max(70, 150 - game.score * 4);
    const id = window.setTimeout(() => {
      setGame((g) => stepSnake(g, turns.current.shift() ?? null));
    }, ms);
    return () => window.clearTimeout(id);
  }, [running, game]);

  // Keep the best score.
  useEffect(() => {
    if (!game.over || game.score <= best) return;
    try {
      localStorage.setItem(BEST_KEY, String(game.score));
    } catch {
      // storage unavailable: best lasts for this visit
    }
  }, [game.over, game.score, best]);

  // The board as text.
  const rows: string[] = [];
  for (let y = 0; y < H; y++) {
    let row = "";
    for (let x = 0; x < W; x++) {
      const i = game.body.findIndex((p) => p.x === x && p.y === y);
      row += i === 0 ? "@" : i > 0 ? "o" : game.food.x === x && game.food.y === y ? "*" : "·";
      row += " ";
    }
    rows.push(row);
  }

  const status = game.over
    ? "game over · space or tap to restart"
    : paused
      ? "paused · arrows / WASD / swipe to play"
      : !active
        ? "paused · click the window to play"
        : "space to pause";

  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 bg-bg p-4 font-mono text-[13px] select-none">
      <div className="flex w-full max-w-[34rem] justify-between text-fg-secondary">
        <span>
          score <span className="text-term-green">{game.score}</span>
        </span>
        <span>
          best <span className="text-term-yellow">{Math.max(best, game.score)}</span>
        </span>
      </div>
      <pre
        aria-label={`Snake board, score ${game.score}`}
        className="cursor-pointer rounded border border-line bg-bg-secondary px-3 py-2 leading-[1.15] text-fg-muted"
        onClick={() => (game.over ? restart() : setPaused((p) => !p))}
        onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
        onTouchEnd={(e) => {
          const s = touch.current;
          touch.current = null;
          if (!s) return;
          const dx = e.changedTouches[0].clientX - s.x;
          const dy = e.changedTouches[0].clientY - s.y;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
          e.preventDefault();
          steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
        }}
      >
        {rows.map((r, y) => (
          <div key={y}>
            {[...r].map((ch, x) => (
              <span
                key={x}
                className={ch === "@" ? "text-term-green" : ch === "o" ? "text-term-green/70" : ch === "*" ? "text-term-yellow" : undefined}
              >
                {ch}
              </span>
            ))}
          </div>
        ))}
      </pre>
      <p className={game.over ? "text-term-red" : "text-fg-muted"}>{status}</p>
      {/* A pad for touch screens. */}
      <div className="grid grid-cols-3 gap-1 sm:hidden">
        {(["", "up", "", "left", "", "right", "", "down", ""] as const).map((d, i) =>
            d ? (
              <button
                key={i}
                type="button"
                aria-label={d}
                className="h-10 w-10 rounded border border-line text-fg-secondary active:bg-elevated"
                onClick={() => steer(d)}
              >
                {{ up: "↑", down: "↓", left: "←", right: "→" }[d]}
              </button>
            ) : (
              <span key={i} />
            ),
          )}
      </div>
    </div>
  );
}
