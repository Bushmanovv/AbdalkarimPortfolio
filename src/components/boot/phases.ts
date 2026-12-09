/**
 * Boot lifecycle as an explicit state machine.
 *
 * The terminal sequence owns `initializing` → `ready`. From there one clock —
 * milliseconds since the cinematic started — derives every later phase, so the
 * overlay, particle engine and landing-page reveal can never drift apart the
 * way independent timers would.
 *
 * Pure: no DOM, no imports with runtime values, so it is unit-testable under
 * plain `node --test`.
 */

export type BootPhase =
  | "initializing"
  | "ready"
  | "encoding"
  | "detaching"
  | "expanding"
  | "reorganizing"
  | "revealing"
  | "complete";

export const PHASE_ORDER: readonly BootPhase[] = [
  "initializing",
  "ready",
  "encoding",
  "detaching",
  "expanding",
  "reorganizing",
  "revealing",
  "complete",
];

export interface PhaseTimeline {
  detachStart: number;
  expandStart: number;
  reorganizeStart: number;
  revealStart: number;
  complete: number;
}

/** Phase for a given time on the cinematic clock. Monotonic in `t`. */
export function phaseAt(t: number, tl: PhaseTimeline): BootPhase {
  if (!(t >= 0)) return "encoding"; // also catches NaN
  if (t >= tl.complete) return "complete";
  if (t >= tl.revealStart) return "revealing";
  if (t >= tl.reorganizeStart) return "reorganizing";
  if (t >= tl.expandStart) return "expanding";
  if (t >= tl.detachStart) return "detaching";
  return "encoding";
}

/** True when `next` is a legal forward move from `current`. Skipping ahead is
 *  allowed (Escape jumps straight to `complete`); going back never is. */
export function canAdvance(current: BootPhase, next: BootPhase): boolean {
  return PHASE_ORDER.indexOf(next) > PHASE_ORDER.indexOf(current);
}

/** Sanity check used by tests and dev builds: windows must be ordered. */
export function validateTimeline(tl: PhaseTimeline): string[] {
  const errors: string[] = [];
  const seq: [string, number][] = [
    ["detachStart", tl.detachStart],
    ["expandStart", tl.expandStart],
    ["reorganizeStart", tl.reorganizeStart],
    ["revealStart", tl.revealStart],
    ["complete", tl.complete],
  ];
  for (let i = 1; i < seq.length; i += 1) {
    if (!(seq[i][1] > seq[i - 1][1])) {
      errors.push(`${seq[i][0]} must come after ${seq[i - 1][0]}`);
    }
  }
  return errors;
}

/* ── easing ──────────────────────────────────────────────────────────────── */

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Normalised progress of `t` through [start, end]. */
export const progress = (t: number, start: number, end: number) =>
  clamp01((t - start) / (end - start));

export const easeInOutCubic = (x: number) =>
  x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;

export const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);

export const easeInCubic = (x: number) => x * x * x;

export const smoothstep = (x: number) => x * x * (3 - 2 * x);
