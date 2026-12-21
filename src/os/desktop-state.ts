/**
 * KARIM.OS — DESKTOP SESSION RECORD
 * =================================
 *
 * Turns window-manager state into the stored `karimos.desktop` record and
 * back. Restoring never trusts the record: every window is checked against
 * the app registry and the *current* viewport, and anything unusable is
 * dropped rather than shown broken.
 *
 * Pure: no DOM, no React (tests/persistence.test.ts).
 */
import {
  WORKSPACES,
  placeWindow,
  reduce,
  type Size,
  type Viewport,
  type WMState,
  type WindowMode,
  type WindowState,
} from "./window-manager.ts";

/** Apps whose windows are not carried into the next visit. The Workshop
 *  window would load ~15–25 MB of 3D assets during desktop start-up; it is
 *  reopened on demand instead. */
// The engineering detail window belongs to the About Me window that opened
// it; restoring it alone after a reload would make no sense. The same holds
// for the Education app's academic popup.
export const EPHEMERAL_APPS: ReadonlySet<string> = new Set(["workshop", "engineering", "academic", "channel"]);

/** Apps that were renamed: a saved window of the old id reopens as the new
 *  one (Home Lab became ASGARD). */
export const RENAMED_APPS: Readonly<Record<string, string>> = { homelab: "asgard" };

/** Upper bound on restored windows; a larger record is treated as corrupt. */
export const MAX_WINDOWS = 24;

export interface DesktopRecord {
  windows: WindowState[];
  focused: string | null;
  workspace: number;
  /** Layout revision of each app when the record was written (absent: 1). */
  layouts?: Record<string, number>;
}

const MODES: ReadonlySet<WindowMode> = new Set(["normal", "maximized", "snap-left", "snap-right"]);

/** What is written to storage. Counters are rebuilt on restore. */
export function toRecord(state: WMState, layouts?: Record<string, number>): DesktopRecord {
  return {
    ...(layouts && Object.keys(layouts).length ? { layouts } : {}),
    windows: state.windows
      .filter((w) => !EPHEMERAL_APPS.has(w.app))
      .map((w) => {
        const out: WindowState = {
          id: w.id,
          app: w.app,
          title: w.title,
          rect: w.rect,
          mode: w.mode,
          minimized: w.minimized,
          centered: w.centered,
          z: w.z,
          workspace: w.workspace,
        };
        if (w.arg !== undefined) out.arg = w.arg;
        if (w.beforeCompact) out.beforeCompact = w.beforeCompact;
        return out;
      }),
    focused: state.focused,
    workspace: state.workspace,
  };
}

const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

export interface RestoreOptions {
  vp: Viewport;
  /** Is this a registered application id? */
  isApp: (app: string) => boolean;
  /** Does this app accept only one window? */
  isSingleton: (app: string) => boolean;
  /** Optional per-app check of a launch argument. */
  argOk?: (app: string, arg: string) => boolean;
  /** The app's current layout revision and default size, if it has one. A
   *  window saved under an older revision gets the default size back. */
  layout?: (app: string) => { rev: number; size: Size } | undefined;
}

/**
 * Validates a stored record and rebuilds a window-manager state from it,
 * fitted to `vp`. Returns null when the record is not a desktop record at
 * all; individual bad windows are skipped.
 */
export function fromRecord(data: unknown, o: RestoreOptions): WMState | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  if (!Array.isArray(d.windows) || d.windows.length > MAX_WINDOWS) return null;

  const savedLayouts = d.layouts && typeof d.layouts === "object" ? (d.layouts as Record<string, unknown>) : {};
  const seen = new Set<string>();
  const singletons = new Set<string>();
  const windows: WindowState[] = [];
  const renamedId = (id: unknown) => {
    if (typeof id !== "string") return id;
    const [app, n] = [id.slice(0, id.lastIndexOf("-")), id.slice(id.lastIndexOf("-") + 1)];
    return RENAMED_APPS[app] ? `${RENAMED_APPS[app]}-${n}` : id;
  };
  for (const raw of d.windows as unknown[]) {
    if (!raw || typeof raw !== "object") continue;
    const w = { ...(raw as Record<string, unknown>) };
    if (typeof w.app === "string" && RENAMED_APPS[w.app]) {
      w.app = RENAMED_APPS[w.app];
      w.id = renamedId(w.id);
      if (w.title === "Home Lab") w.title = "ASGARD";
    }
    const r = w.rect as Record<string, unknown> | undefined;
    if (typeof w.id !== "string" || !/^[a-z]+-\d+$/.test(w.id) || seen.has(w.id)) continue;
    if (typeof w.app !== "string" || !o.isApp(w.app) || EPHEMERAL_APPS.has(w.app)) continue;
    if (!w.id.startsWith(w.app + "-")) continue;
    if (o.isSingleton(w.app)) {
      if (singletons.has(w.app)) continue;
      singletons.add(w.app);
    }
    if (!r || !finite(r.x) || !finite(r.y) || !finite(r.w) || !finite(r.h) || r.w <= 0 || r.h <= 0) continue;
    if (typeof w.mode !== "string" || !MODES.has(w.mode as WindowMode)) continue;
    if (!finite(w.z) || !Number.isInteger(w.workspace) || (w.workspace as number) < 0 || (w.workspace as number) >= WORKSPACES) continue;
    if (w.arg !== undefined && (typeof w.arg !== "string" || w.arg.length > 512)) continue;
    if (typeof w.arg === "string" && o.argOk && !o.argOk(w.app, w.arg)) continue;
    seen.add(w.id);
    const win: WindowState = {
      id: w.id,
      app: w.app,
      title: typeof w.title === "string" ? w.title.slice(0, 200) : w.app,
      // Fitted to the viewport below, by the reducer's own rule.
      rect: { x: Math.round(r.x as number), y: Math.round(r.y as number), w: Math.round(r.w as number), h: Math.round(r.h as number) },
      mode: w.mode as WindowMode,
      minimized: w.minimized === true,
      centered: w.centered === true,
      z: w.z as number,
      workspace: w.workspace as number,
    };
    const layout = o.layout?.(w.app);
    const savedRev = finite(savedLayouts[w.app]) ? (savedLayouts[w.app] as number) : 1;
    if (layout && savedRev < layout.rev) win.rect = placeWindow(layout.size, o.vp, 0);
    if (typeof w.arg === "string") win.arg = w.arg;
    if (typeof w.beforeCompact === "string" && MODES.has(w.beforeCompact as WindowMode)) win.beforeCompact = w.beforeCompact as WindowMode;
    windows.push(win);
  }

  // Re-rank stacking 1…n (keeps order, drops gaps and huge values) and
  // continue id numbering above every restored id.
  windows.sort((a, b) => a.z - b.z).forEach((w, i) => (w.z = i + 1));
  const seq = windows.reduce((m, w) => Math.max(m, Number(w.id.split("-").pop())), 0);
  const workspace = Number.isInteger(d.workspace) ? Math.min(WORKSPACES - 1, Math.max(0, d.workspace as number)) : 0;

  let state: WMState = { windows, focused: null, workspace, zTop: windows.length, seq };
  // Fit to the current viewport (phone ↔ desktop) with the reducer's own rule.
  state = reduce(state, { type: "viewport", vp: o.vp });

  const focusedId = renamedId(d.focused);
  const wanted = typeof focusedId === "string" ? state.windows.find((w) => w.id === focusedId) : undefined;
  const focused =
    wanted && !wanted.minimized && wanted.workspace === state.workspace
      ? wanted
      : state.windows
          .filter((w) => w.workspace === state.workspace && !w.minimized)
          .sort((a, b) => b.z - a.z)[0];
  return { ...state, focused: focused?.id ?? null };
}
