/**
 * KARIM.OS — MEDIA VIEWER STATE
 * =============================
 *
 * The viewer's index / zoom / pan as a pure reducer, so navigation and
 * zoom limits are testable without a DOM (tests/project-model.test.ts).
 */

export const ZOOM = { min: 1, max: 4, step: 1.5 } as const;

export interface ViewerState {
  index: number;
  count: number;
  zoom: number;
  /** Pan offset in CSS px at the current zoom; always 0 at zoom 1. */
  x: number;
  y: number;
}

export type ViewerAction =
  | { type: "next" }
  | { type: "prev" }
  | { type: "go"; index: number }
  | { type: "zoomIn" }
  | { type: "zoomOut" }
  | { type: "reset" }
  /** Pan by (dx, dy), clamped to half the zoomed overflow of a w×h view. */
  | { type: "pan"; dx: number; dy: number; w: number; h: number };

export function openViewer(count: number, index = 0): ViewerState {
  return { index: Math.min(Math.max(0, index), Math.max(0, count - 1)), count, zoom: 1, x: 0, y: 0 };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const rest = (s: ViewerState, index: number): ViewerState => ({ ...s, index, zoom: 1, x: 0, y: 0 });

export function viewerReducer(s: ViewerState, a: ViewerAction): ViewerState {
  switch (a.type) {
    case "next":
      return s.count < 2 ? s : rest(s, (s.index + 1) % s.count);
    case "prev":
      return s.count < 2 ? s : rest(s, (s.index - 1 + s.count) % s.count);
    case "go":
      return a.index >= 0 && a.index < s.count ? rest(s, a.index) : s;
    case "zoomIn":
      return { ...s, zoom: clamp(+(s.zoom * ZOOM.step).toFixed(3), ZOOM.min, ZOOM.max) };
    case "zoomOut": {
      const zoom = clamp(+(s.zoom / ZOOM.step).toFixed(3), ZOOM.min, ZOOM.max);
      return zoom === 1 ? { ...s, zoom, x: 0, y: 0 } : { ...s, zoom, x: s.x / ZOOM.step, y: s.y / ZOOM.step };
    }
    case "reset":
      return { ...s, zoom: 1, x: 0, y: 0 };
    case "pan": {
      if (s.zoom === 1) return s;
      const mx = ((s.zoom - 1) * a.w) / 2;
      const my = ((s.zoom - 1) * a.h) / 2;
      return { ...s, x: clamp(s.x + a.dx, -mx, mx), y: clamp(s.y + a.dy, -my, my) };
    }
  }
}
