/**
 * KARIM.OS — WINDOW MANAGER
 * =========================
 *
 * The single owner of window state. Every application window — whatever it
 * renders — is an entry here, and every change to position, size, stacking,
 * focus or visibility goes through `reduce`. Applications never move, stack or
 * close themselves directly; they ask the desktop, which dispatches here.
 *
 * Pure: no DOM, no React, no imports — so it is unit-testable under plain
 * `node --test` (see tests/window-manager.test.ts). The viewport is passed in
 * with every action that needs geometry rather than read from `window`.
 *
 * Geometry model
 * --------------
 *  - A window in `normal` mode owns a rect (`x, y, w, h`, CSS px).
 *  - `maximized` / `snap-left` / `snap-right` are derived from the viewport at
 *    render time by `frameOf`, so they track resizes for free. The rect the
 *    window had before is kept in `rect` and comes back on restore.
 *  - `centered` windows (only the first-paint Welcome window) have no pixel
 *    position yet: the server cannot know the viewport, so CSS centres them.
 *    The first drag or resize "materialises" the measured rect.
 */

/** Height of the top system bar, px. Mirrored in the SystemBar markup. */
export const TOP_BAR_H = 32;
/** Height of the bottom taskbar, px. Mirrored in the Taskbar markup. */
export const TASKBAR_H = 44;
/** Height of a window title bar, px. */
export const TITLE_H = 34;
/** Smallest a window may be resized to. */
export const MIN_W = 320;
export const MIN_H = 200;
/** Below this width the desktop switches to full-screen app views. */
export const COMPACT_BREAKPOINT = 768;
/** Number of virtual workspaces. */
export const WORKSPACES = 4;
/** Cascade offset between successively opened windows. */
const CASCADE = 28;
/** Gap kept between a fresh window and the usable area's edges. */
const MARGIN = 12;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Size {
  w: number;
  h: number;
}

/** Full viewport size; the bars are subtracted by `usableArea`. */
export interface Viewport {
  w: number;
  h: number;
}

export type WindowMode = "normal" | "maximized" | "snap-left" | "snap-right";

export interface WindowState {
  id: string;
  app: string;
  title: string;
  /** Normal-mode geometry. Kept while maximized/snapped, for restore. */
  rect: Rect;
  mode: WindowMode;
  minimized: boolean;
  /** CSS-centred until first moved (see module comment). */
  centered: boolean;
  /** Stacking order — higher is on top. */
  z: number;
  workspace: number;
  /** App-specific launch argument (e.g. a file path or project slug). */
  arg?: string;
  /** The mode a phone-sized viewport overrode; restored when it widens. */
  beforeCompact?: WindowMode;
}

export interface WMState {
  windows: WindowState[];
  focused: string | null;
  workspace: number;
  /** Monotonic counters: z for stacking, seq for ids. */
  zTop: number;
  seq: number;
}

export type WMAction =
  | {
      type: "open";
      app: string;
      title: string;
      size: Size;
      vp: Viewport;
      /** Re-focus an existing window of this app instead of opening another. */
      singleton?: boolean;
      /** One window per argument: re-focus the window already showing it. */
      perArg?: boolean;
      /** Phone-sized screens: open maximised, never floating. */
      compact?: boolean;
      /** Let CSS centre it (first paint, before the viewport is known). */
      centered?: boolean;
      arg?: string;
      /** Explicit placement (kept inside the usable area). A singleton that
       *  is already open in normal mode moves there too. */
      rect?: Rect;
    }
  | { type: "close"; id: string }
  | { type: "retitle"; id: string; title: string }
  /** An app records where it is (e.g. Files' folder), so a restored
   *  session reopens it there. Never changes focus or stacking. */
  | { type: "arg"; id: string; arg: string | undefined }
  | { type: "focus"; id: string }
  | { type: "minimize"; id: string }
  | { type: "toggleMinimize"; id: string }
  | { type: "toggleMaximize"; id: string }
  | { type: "snap"; id: string; to: WindowMode }
  | { type: "materialize"; id: string; rect: Rect; vp: Viewport }
  | { type: "move"; id: string; x: number; y: number; vp: Viewport }
  | { type: "resize"; id: string; rect: Rect; vp: Viewport }
  | { type: "viewport"; vp: Viewport }
  | { type: "workspace"; n: number }
  | { type: "cycle"; dir: 1 | -1 }
  | { type: "showDesktop" }
  | { type: "reset"; state: WMState };

export const emptyState: WMState = {
  windows: [],
  focused: null,
  workspace: 0,
  zTop: 0,
  seq: 0,
};

/* ── geometry ────────────────────────────────────────────────────────────── */

/** The area windows may occupy: between the system bar and the taskbar. */
export function usableArea(vp: Viewport): Rect {
  return {
    x: 0,
    y: TOP_BAR_H,
    w: Math.max(0, vp.w),
    h: Math.max(0, vp.h - TOP_BAR_H - TASKBAR_H),
  };
}

export const isCompact = (vp: Viewport) => vp.w < COMPACT_BREAKPOINT;

const clamp = (v: number, lo: number, hi: number) =>
  hi < lo ? lo : v < lo ? lo : v > hi ? hi : v;

/**
 * Keeps a window wholly inside the usable area — below the system bar, above
 * the taskbar, within the viewport's sides — shrinking it first if it is
 * larger than the area. A window can therefore never slide under a bar or off
 * screen, whether it is moved, resized, restored or the viewport changes.
 * On an area smaller than the minimum size, the area wins.
 */
export function clampRect(r: Rect, vp: Viewport): Rect {
  const area = usableArea(vp);
  const w = clamp(Math.round(r.w), Math.min(MIN_W, area.w), area.w);
  const h = clamp(Math.round(r.h), Math.min(MIN_H, area.h), area.h);
  const x = clamp(Math.round(r.x), area.x, area.x + area.w - w);
  const y = clamp(Math.round(r.y), area.y, area.y + area.h - h);
  return { x, y, w, h };
}

/** Where a window is actually drawn, given its mode. */
export function frameOf(win: WindowState, vp: Viewport): Rect {
  const a = usableArea(vp);
  switch (win.mode) {
    case "maximized":
      return a;
    case "snap-left":
      return { x: a.x, y: a.y, w: Math.floor(a.w / 2), h: a.h };
    case "snap-right": {
      const half = Math.floor(a.w / 2);
      return { x: a.x + half, y: a.y, w: a.w - half, h: a.h };
    }
    default:
      return win.rect;
  }
}

/**
 * Initial rect for a new window: its preferred size shrunk to fit, centred,
 * then cascaded by how many windows are already open on the workspace so a
 * new one never lands exactly on top of the last.
 */
export function placeWindow(size: Size, vp: Viewport, openCount: number): Rect {
  const a = usableArea(vp);
  const w = Math.min(size.w, Math.max(MIN_W, a.w - MARGIN * 2));
  const h = Math.min(size.h, Math.max(MIN_H, a.h - MARGIN * 2));
  const step = (openCount % 6) * CASCADE;
  const x = Math.round((a.w - w) / 2) + step - CASCADE * 2;
  const y = a.y + Math.round((a.h - h) / 2) + step - CASCADE * 2;
  return clampRect(
    {
      x: clamp(x, MARGIN, Math.max(MARGIN, a.w - w - MARGIN)),
      y: clamp(y, a.y + MARGIN, Math.max(a.y + MARGIN, a.y + a.h - h - MARGIN)),
      w,
      h,
    },
    vp,
  );
}

/** Share of the usable area a window prefers, and where the leftover space
 *  goes (0 = all after the window, 1 = all before it). */
export interface Fill {
  w: number;
  h: number;
  x?: number;
  y?: number;
}

/** A window sized as a share of the usable area (e.g. About Me, 86 % × 88 %). */
export function fillRect(fill: Fill, vp: Viewport): Rect {
  const a = usableArea(vp);
  const w = Math.round(a.w * fill.w);
  const h = Math.round(a.h * fill.h);
  return clampRect(
    { x: a.x + Math.round((a.w - w) * (fill.x ?? 0.5)), y: a.y + Math.round((a.h - h) * (fill.y ?? 0.5)), w, h },
    vp,
  );
}

/**
 * A small window placed beside an anchor (a button inside another window):
 * to its right if that fits inside `within`, else to its left, else centred
 * in `within`. Vertically around the anchor (see `bias`), kept inside `within`.
 */
export function placeNear(anchor: Rect, within: Rect, size: Size, vp: Viewport, gap = 12, bias = 0.5): Rect {
  const w = Math.min(size.w, within.w);
  const h = Math.min(size.h, within.h);
  let x: number;
  if (anchor.x + anchor.w + gap + w <= within.x + within.w) x = anchor.x + anchor.w + gap;
  else if (anchor.x - gap - w >= within.x) x = anchor.x - gap - w;
  else x = within.x + Math.round((within.w - w) / 2);
  // `bias`: share of the window above the anchor's centre line.
  const y = clamp(Math.round(anchor.y + anchor.h / 2 - h * bias), within.y, within.y + within.h - h);
  return clampRect({ x, y, w, h }, vp);
}

/** Edge-snap target for a pointer at (px, py) while dragging, if any. */
export function snapTarget(px: number, py: number, vp: Viewport, edge = 10): WindowMode | null {
  if (isCompact(vp)) return null;
  if (py <= TOP_BAR_H + edge) return "maximized";
  if (px <= edge) return "snap-left";
  if (px >= vp.w - edge) return "snap-right";
  return null;
}

/* ── queries ─────────────────────────────────────────────────────────────── */

/** Windows on the active workspace, bottom to top. */
export function visibleStack(state: WMState): WindowState[] {
  return state.windows
    .filter((w) => w.workspace === state.workspace)
    .sort((a, b) => a.z - b.z);
}

/** The topmost non-minimised window on the active workspace, if any. */
function topmost(state: WMState, except?: string): WindowState | null {
  let best: WindowState | null = null;
  for (const w of state.windows) {
    if (w.id === except || w.minimized || w.workspace !== state.workspace) continue;
    if (!best || w.z > best.z) best = w;
  }
  return best;
}

function update(state: WMState, id: string, patch: Partial<WindowState>): WindowState[] {
  return state.windows.map((w) => (w.id === id ? { ...w, ...patch } : w));
}

function raise(state: WMState, id: string, patch: Partial<WindowState> = {}): WMState {
  const target = state.windows.find((w) => w.id === id);
  if (!target) return state;
  const zTop = state.zTop + 1;
  return {
    ...state,
    zTop,
    focused: id,
    workspace: target.workspace,
    windows: update(state, id, { ...patch, minimized: false, z: zTop }),
  };
}

/* ── reducer ─────────────────────────────────────────────────────────────── */

export function reduce(state: WMState, action: WMAction): WMState {
  switch (action.type) {
    case "open": {
      if (action.perArg && action.arg !== undefined) {
        const same = state.windows.find((w) => w.app === action.app && w.arg === action.arg);
        if (same) return raise(state, same.id);
      }
      if (action.singleton) {
        const existing = state.windows.find((w) => w.app === action.app);
        if (existing) {
          // The launch argument always follows the latest launch: no
          // argument means the app's default view (e.g. Projects' index).
          const move = action.rect && existing.mode === "normal" && !action.compact;
          return raise(state, existing.id, {
            arg: action.arg,
            ...(move ? { rect: clampRect(action.rect!, action.vp), centered: false } : {}),
          });
        }
      }
      const seq = state.seq + 1;
      const zTop = state.zTop + 1;
      const id = `${action.app}-${seq}`;
      const onWorkspace = state.windows.filter((w) => w.workspace === state.workspace).length;
      const rect = action.rect ? clampRect(action.rect, action.vp) : placeWindow(action.size, action.vp, onWorkspace);
      const win: WindowState = {
        id,
        app: action.app,
        title: action.title,
        rect,
        mode: action.compact ? "maximized" : "normal",
        minimized: false,
        centered: !!action.centered && !action.compact,
        z: zTop,
        workspace: state.workspace,
        arg: action.arg,
      };
      return { ...state, seq, zTop, focused: id, windows: [...state.windows, win] };
    }

    case "close": {
      if (!state.windows.some((w) => w.id === action.id)) return state;
      const next = { ...state, windows: state.windows.filter((w) => w.id !== action.id) };
      if (state.focused !== action.id) return next;
      return { ...next, focused: topmost(next)?.id ?? null };
    }

    case "retitle": {
      const target = state.windows.find((w) => w.id === action.id);
      if (!target || target.title === action.title) return state;
      return { ...state, windows: update(state, action.id, { title: action.title }) };
    }

    case "arg": {
      const target = state.windows.find((w) => w.id === action.id);
      if (!target || target.arg === action.arg) return state;
      return { ...state, windows: update(state, action.id, { arg: action.arg }) };
    }

    case "focus": {
      const target = state.windows.find((w) => w.id === action.id);
      if (!target) return state;
      // Already on top and focused: nothing to do (avoids z inflation on
      // every click inside a window).
      if (state.focused === action.id && !target.minimized && target.z === state.zTop) return state;
      return raise(state, action.id);
    }

    case "minimize": {
      const target = state.windows.find((w) => w.id === action.id);
      if (!target || target.minimized) return state;
      const windows = update(state, action.id, { minimized: true });
      const next = { ...state, windows };
      return {
        ...next,
        focused: state.focused === action.id ? topmost(next, action.id)?.id ?? null : state.focused,
      };
    }

    case "toggleMinimize": {
      // Taskbar semantics: a click on the focused window minimises it; on any
      // other window (minimised or merely behind) it brings it forward.
      const target = state.windows.find((w) => w.id === action.id);
      if (!target) return state;
      if (!target.minimized && state.focused === action.id) {
        return reduce(state, { type: "minimize", id: action.id });
      }
      return raise(state, action.id);
    }

    case "toggleMaximize": {
      const target = state.windows.find((w) => w.id === action.id);
      if (!target) return state;
      return raise(state, action.id, {
        mode: target.mode === "maximized" ? "normal" : "maximized",
      });
    }

    case "snap": {
      const target = state.windows.find((w) => w.id === action.id);
      if (!target) return state;
      return raise(state, action.id, { mode: action.to });
    }

    case "materialize": {
      const target = state.windows.find((w) => w.id === action.id);
      if (!target || !target.centered) return state;
      return {
        ...state,
        windows: update(state, action.id, { centered: false, rect: clampRect(action.rect, action.vp) }),
      };
    }

    case "move": {
      const target = state.windows.find((w) => w.id === action.id);
      if (!target) return state;
      const rect = clampRect({ ...target.rect, x: action.x, y: action.y }, action.vp);
      return {
        ...state,
        windows: update(state, action.id, { rect, mode: "normal", centered: false }),
      };
    }

    case "resize": {
      const target = state.windows.find((w) => w.id === action.id);
      if (!target) return state;
      return {
        ...state,
        windows: update(state, action.id, {
          rect: clampRect(action.rect, action.vp),
          mode: "normal",
          centered: false,
        }),
      };
    }

    case "viewport": {
      // A resize (or rotation) must never strand a window off screen.
      // Phone-sized viewports show every window full screen; the mode they
      // replace is remembered and comes back when the viewport widens.
      const compact = isCompact(action.vp);
      return {
        ...state,
        windows: state.windows.map((w) => {
          if (w.centered) return w;
          // On a phone every window is drawn full screen, so its floating
          // rect is left as it was: widening the viewport brings back the
          // window's real size, clamped to the new screen.
          if (compact) {
            if (w.mode === "maximized") return w;
            return { ...w, mode: "maximized", beforeCompact: w.beforeCompact ?? w.mode };
          }
          const rect = clampRect(w.rect, action.vp);
          if (w.beforeCompact) {
            const { beforeCompact, ...rest } = w;
            return { ...rest, rect, mode: beforeCompact };
          }
          return { ...w, rect };
        }),
      };
    }

    case "workspace": {
      const n = clamp(Math.round(action.n), 0, WORKSPACES - 1);
      if (n === state.workspace) return state;
      const next = { ...state, workspace: n };
      return { ...next, focused: topmost(next)?.id ?? null };
    }

    case "cycle": {
      // Alt+` — walk the active workspace's windows by stacking order,
      // including minimised ones, which are restored on arrival.
      // The stack is rotated, so repeated presses visit every window once:
      // forward raises the bottom window; backward sends the top one down.
      const stack = visibleStack(state); // bottom → top
      if (!stack.length) return state;
      const top = stack[stack.length - 1];
      if (state.focused !== top.id || top.minimized) return raise(state, top.id);
      if (stack.length === 1) return state;
      if (action.dir === 1) return raise(state, stack[0].id);
      const lowered = { ...state, windows: update(state, top.id, { z: stack[0].z - 1 }) };
      return raise(lowered, stack[stack.length - 2].id);
    }

    case "showDesktop": {
      const windows = state.windows.map((w) =>
        w.workspace === state.workspace ? { ...w, minimized: true } : w,
      );
      return { ...state, windows, focused: null };
    }

    case "reset":
      return action.state;

    default:
      return state;
  }
}
