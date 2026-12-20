/**
 * KARIM.OS — mini-game rules (pure, no React, no DOM), so they can be tested.
 * The apps in components/os/apps/{SnakeApp,MinesApp}.tsx only draw these
 * states and feed them input.
 */

export type Rng = () => number;

// ─── Snake ─────────────────────────────────────────────────────────────────

export type Dir = "up" | "down" | "left" | "right";
export interface Pt {
  x: number;
  y: number;
}
export interface SnakeState {
  w: number;
  h: number;
  /** Head first. */
  body: Pt[];
  dir: Dir;
  food: Pt;
  score: number;
  over: boolean;
}

const STEP: Record<Dir, Pt> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
const OPPOSITE: Record<Dir, Dir> = { up: "down", down: "up", left: "right", right: "left" };

function placeFood(w: number, h: number, body: Pt[], rng: Rng): Pt {
  const free: Pt[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) if (!body.some((p) => p.x === x && p.y === y)) free.push({ x, y });
  return free[Math.floor(rng() * free.length)] ?? { x: 0, y: 0 };
}

export function newSnake(w: number, h: number, rng: Rng = Math.random): SnakeState {
  const y = Math.floor(h / 2);
  const x = Math.floor(w / 3);
  const body = [{ x, y }, { x: x - 1, y }, { x: x - 2, y }];
  return { w, h, body, dir: "right", food: placeFood(w, h, body, rng), score: 0, over: false };
}

/** One tick. `turn` is ignored if it would reverse the snake onto itself. */
export function stepSnake(s: SnakeState, turn: Dir | null, rng: Rng = Math.random): SnakeState {
  if (s.over) return s;
  const dir = turn && turn !== OPPOSITE[s.dir] ? turn : s.dir;
  const head = { x: s.body[0].x + STEP[dir].x, y: s.body[0].y + STEP[dir].y };
  const eats = head.x === s.food.x && head.y === s.food.y;
  // The tail moves away this tick unless the snake grows, so it is not a wall.
  const rest = eats ? s.body : s.body.slice(0, -1);
  const hit =
    head.x < 0 || head.y < 0 || head.x >= s.w || head.y >= s.h || rest.some((p) => p.x === head.x && p.y === head.y);
  if (hit) return { ...s, dir, over: true };
  const body = [head, ...rest];
  return {
    ...s,
    dir,
    body,
    food: eats ? placeFood(s.w, s.h, body, rng) : s.food,
    score: s.score + (eats ? 1 : 0),
  };
}

// ─── Mines ─────────────────────────────────────────────────────────────────

export interface MinesCell {
  mine: boolean;
  /** Mines among the eight neighbours. */
  near: number;
  open: boolean;
  flag: boolean;
}
export interface MinesState {
  w: number;
  h: number;
  mines: number;
  /** Empty until the first reveal, which is always safe. */
  cells: MinesCell[];
  status: "ready" | "playing" | "won" | "lost";
}

export function newMines(w: number, h: number, mines: number): MinesState {
  const cells = Array.from({ length: w * h }, () => ({ mine: false, near: 0, open: false, flag: false }));
  return { w, h, mines, cells, status: "ready" };
}

function neighbours(s: { w: number; h: number }, i: number): number[] {
  const x = i % s.w;
  const y = Math.floor(i / s.w);
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if ((dx || dy) && nx >= 0 && ny >= 0 && nx < s.w && ny < s.h) out.push(ny * s.w + nx);
    }
  return out;
}

/** Lays mines away from the first cell and its neighbours. */
function lay(s: MinesState, first: number, rng: Rng): MinesCell[] {
  const keep = new Set([first, ...neighbours(s, first)]);
  const spots = s.cells.map((_, i) => i).filter((i) => !keep.has(i));
  const cells = s.cells.map((c) => ({ ...c, mine: false }));
  for (let n = 0; n < s.mines && spots.length; n++) {
    const k = Math.floor(rng() * spots.length);
    cells[spots[k]].mine = true;
    spots.splice(k, 1);
  }
  cells.forEach((c, i) => (c.near = neighbours(s, i).filter((j) => cells[j].mine).length));
  return cells;
}

export function revealMine(s: MinesState, i: number, rng: Rng = Math.random): MinesState {
  if (s.status === "won" || s.status === "lost") return s;
  let cells = s.status === "ready" ? lay(s, i, rng) : s.cells.map((c) => ({ ...c }));
  if (cells[i].open || cells[i].flag) return s;
  if (cells[i].mine) {
    cells = cells.map((c) => (c.mine ? { ...c, open: true } : c));
    return { ...s, cells, status: "lost" };
  }
  // Flood open from empty cells.
  const queue = [i];
  while (queue.length) {
    const j = queue.pop()!;
    if (cells[j].open || cells[j].flag) continue;
    cells[j].open = true;
    if (cells[j].near === 0) queue.push(...neighbours(s, j));
  }
  const won = cells.every((c) => c.mine || c.open);
  return { ...s, cells, status: won ? "won" : "playing" };
}

export function flagMine(s: MinesState, i: number): MinesState {
  if (s.status !== "playing" || s.cells[i].open) return s;
  const cells = s.cells.map((c, j) => (j === i ? { ...c, flag: !c.flag } : c));
  return { ...s, cells };
}
