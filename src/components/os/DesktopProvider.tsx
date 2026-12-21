"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { appLayouts, apps, isAppId, type AppId } from "@/os/apps";
import { EPHEMERAL_APPS, fromRecord, toRecord } from "@/os/desktop-state";
import { browserKV, clear, load, save, type StoreKey } from "@/os/persistence";
import type { ResetScope } from "@/os/shell";
import {
  COMPACT_BREAKPOINT,
  emptyState,
  fillRect,
  isCompact,
  reduce,
  type Rect,
  type Viewport,
  type WMAction,
  type WMState,
  type WindowMode,
} from "@/os/window-manager";

/**
 * DESKTOP SESSION
 * ===============
 *
 * React binding for the window manager plus the desktop-wide UI state that is
 * not a window: the launcher, the context menu and the boot run counter.
 *
 * Everything that changes windows goes through `dispatch` into the pure
 * reducer in `os/window-manager.ts`; this file only adds what needs the DOM —
 * the live viewport, focus restoration, the reboot side effects and session
 * persistence:
 *
 *  - The saved desktop (`karimos.desktop`, see os/desktop-state.ts) is
 *    restored once per page load. When the boot cinematic is about to run
 *    (`html.booting`), it lands on the Welcome window as designed and the
 *    saved session replaces it when the boot finishes; otherwise it is
 *    restored before the first paint.
 *  - Nothing is saved until that restore has happened, then every change is
 *    saved (coalesced) and flushed when the page is hidden — which is also
 *    what carries the session across a trip to the Workshop and back.
 */

/** Before the first client measurement. Only used to size windows that are
 *  opened during server rendering (the CSS-centred Welcome window), whose
 *  rect is replaced by a measured one before it is ever used. */
const SERVER_VIEWPORT: Viewport = { w: 1440, h: 900 };

export interface MenuItem {
  label: string;
  onSelect?: () => void;
  disabled?: boolean;
  /** Keyboard hint shown on the right. */
  hint?: string;
}

export type MenuEntry = MenuItem | "separator";

export interface ContextMenuState {
  x: number;
  y: number;
  items: MenuEntry[];
  label: string;
  /** Focus returns here when the menu closes. */
  returnFocus?: HTMLElement | null;
}

export interface LaunchOptions {
  arg?: string;
  /** Element that launched the app — focus returns to it on close. */
  opener?: Element | null;
  /** Explicit placement (e.g. beside the control that opened it). */
  rect?: Rect;
  /** Window title, when it depends on the argument. */
  title?: string;
}

interface DesktopContextValue {
  state: WMState;
  compact: boolean;
  viewport: () => Viewport;

  launch: (app: AppId, options?: LaunchOptions) => void;
  close: (id: string) => void;
  /** Apps set their own window title (e.g. the open file's name). */
  retitle: (id: string, title: string) => void;
  focus: (id: string) => void;
  minimize: (id: string) => void;
  toggleMinimize: (id: string) => void;
  toggleMaximize: (id: string) => void;
  snap: (id: string, to: WindowMode) => void;
  move: (id: string, x: number, y: number) => void;
  resize: (id: string, rect: Rect) => void;
  materialize: (id: string, rect: Rect) => void;
  /** Records where an app is (e.g. Files' folder) for the next visit. */
  setArg: (id: string, arg: string | undefined) => void;
  setWorkspace: (n: number) => void;
  cycle: (dir: 1 | -1) => void;
  showDesktop: () => void;

  launcherOpen: boolean;
  setLauncherOpen: (open: boolean | ((v: boolean) => boolean)) => void;
  menu: ContextMenuState | null;
  openMenu: (menu: ContextMenuState) => void;
  closeMenu: () => void;

  /** Incremented by `reboot`; the boot overlay replays when it changes. */
  bootRun: number;
  reboot: () => void;

  /** Clears stored data and restores the matching defaults. */
  resetStored: (scope: ResetScope) => void;
  /** Bumped when stored terminal history is cleared, so terminals follow. */
  historyEpoch: number;
}

const DesktopContext = createContext<DesktopContextValue | null>(null);

export function useDesktop(): DesktopContextValue {
  const ctx = useContext(DesktopContext);
  if (!ctx) throw new Error("useDesktop must be used inside <DesktopProvider>");
  return ctx;
}

/** The state every session starts in: the Welcome window, centred by CSS. */
export function initialDesktopState(): WMState {
  const welcome = apps.welcome;
  return reduce(emptyState, {
    type: "open",
    app: welcome.id,
    title: welcome.title,
    size: welcome.size,
    vp: SERVER_VIEWPORT,
    singleton: true,
    centered: true,
  });
}

const COMPACT_QUERY = `(max-width: ${COMPACT_BREAKPOINT - 1}px)`;

function subscribeCompact(onChange: () => void) {
  const mql = window.matchMedia(COMPACT_QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

function readViewport(): Viewport {
  if (typeof window === "undefined") return SERVER_VIEWPORT;
  return { w: window.innerWidth, h: window.innerHeight };
}

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Layout revisions written with every saved desktop. */
const LAYOUTS = appLayouts();

/** Rebuilds the saved desktop for the current viewport, or null. */
function restoredState(): WMState | null {
  const r = load(browserKV(), "desktop", (data) =>
    fromRecord(data, {
      vp: readViewport(),
      isApp: (app) => isAppId(app),
      isSingleton: (app) => !!apps[app as AppId]?.singleton,
      layout: (app) => {
        const def = apps[app as AppId];
        return def?.layout ? { rev: def.layout, size: def.size } : undefined;
      },
      // Shape checks only: the file system is not loaded at start-up (it
      // stays out of the first-load bundle). Apps handle a path that no
      // longer exists — the Editor closes, Files and Terminal open at ~.
      argOk: (app, arg) => {
        if (app === "editor" || app === "home" || app === "terminal") return arg.startsWith("/");
        if (app === "projects" || app === "project") return /^[a-z0-9-]{1,80}$/.test(arg);
        return true;
      },
    }),
  );
  return r.status === "ok" ? r.data : null;
}

export function DesktopProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reduce, undefined, initialDesktopState);
  const compact = useSyncExternalStore(
    subscribeCompact,
    () => window.matchMedia(COMPACT_QUERY).matches,
    () => false,
  );
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [menu, setMenu] = useState<ContextMenuState | null>(null);
  const [bootRun, setBootRun] = useState(0);
  const [historyEpoch, setHistoryEpoch] = useState(0);
  /** Set once the saved session has been restored (or found absent). */
  const restored = useRef(false);

  const openers = useRef(new Map<string, Element>());
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  });

  // Keep every window reachable through resizes and rotations. Coalesced to
  // one dispatch per frame.
  useEffect(() => {
    let frame = 0;
    const onResize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => dispatch({ type: "viewport", vp: readViewport() }));
    };
    onResize();
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  // Restore the saved session once per page load (see the module comment).
  useIsoLayoutEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      if (restored.current) return;
      restored.current = true;
      const next = restoredState();
      if (next) dispatch({ type: "reset", state: next });
    };
    if (!root.classList.contains("booting")) {
      apply();
      return;
    }
    const watch = new MutationObserver(() => {
      if (!root.classList.contains("booting")) {
        watch.disconnect();
        apply();
      }
    });
    watch.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => watch.disconnect();
  }, []);

  // Save every change once restored; coalesced, and flushed on page hide.
  useEffect(() => {
    if (!restored.current) return;
    const id = window.setTimeout(() => save(browserKV(), "desktop", toRecord(stateRef.current, LAYOUTS)), 250);
    return () => window.clearTimeout(id);
  }, [state]);
  useEffect(() => {
    const flush = () => {
      if (restored.current) save(browserKV(), "desktop", toRecord(stateRef.current, LAYOUTS));
    };
    const onVis = () => document.visibilityState === "hidden" && flush();
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  const act = useCallback((action: WMAction) => dispatch(action), []);

  const launch = useCallback(function launchApp(app: AppId, options: LaunchOptions = {}) {
    // "Projects with a slug" (links, the terminal, search, saved desktops of
    // earlier versions) opens that project's own window above the Projects
    // Explorer, which opens first if it is not open yet.
    if (app === "projects" && options.arg) {
      if (!stateRef.current.windows.some((w) => w.app === "projects")) launchApp("projects");
      launchApp("project", { ...options });
      return;
    }
    const def = apps[app];
    const vp = readViewport();
    const current = stateRef.current;
    const existing = def.singleton
      ? current.windows.find((w) => w.app === def.id)
      : def.perArg && options.arg !== undefined
        ? current.windows.find((w) => w.app === def.id && w.arg === options.arg)
        : undefined;
    // Same id scheme as the reducer's `open`, so the opener can be recorded
    // without waiting for the render. A re-launched singleton takes the new
    // opener, so focus returns to whatever launched it last.
    const id = existing ? existing.id : `${def.id}-${current.seq + 1}`;
    if (options.opener) openers.current.set(id, options.opener);
    const title = options.title ?? def.title;
    const actions: WMAction[] = [
      {
        type: "open",
        app: def.id,
        title,
        size: def.size,
        vp,
        singleton: def.singleton,
        perArg: def.perArg,
        compact: isCompact(vp),
        arg: options.arg,
        rect: options.rect ?? (def.fill && !existing ? fillRect(def.fill, vp) : undefined),
      },
      ...(existing && options.title ? [{ type: "retitle" as const, id, title }] : []),
    ];
    for (const a of actions) {
      // Advance the ref with the same pure reducer, so a second launch in
      // the same event (the explorer, then a project) sees the first one.
      stateRef.current = reduce(stateRef.current, a);
      dispatch(a);
    }
    setLauncherOpen(false);
    setMenu(null);
  }, []);

  const close = useCallback((id: string) => {
    const opener = openers.current.get(id);
    openers.current.delete(id);
    dispatch({ type: "close", id });
    // Focus goes back to whatever opened the window, if it is still there;
    // otherwise the next window takes it (see Window's focus effect), and
    // with no windows left, the desktop's current icon.
    requestAnimationFrame(() => {
      if (opener instanceof HTMLElement && opener.isConnected && !opener.closest("[inert]")) {
        opener.focus({ preventScroll: true });
        return;
      }
      if (!stateRef.current.focused) {
        document
          .querySelector<HTMLElement>('[data-desktop-icons] [tabindex="0"]')
          ?.focus({ preventScroll: true });
      }
    });
  }, []);

  const reboot = useCallback(() => {
    setLauncherOpen(false);
    setMenu(null);
    openers.current.clear();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Cover the desktop in the same frame, exactly as the pre-paint script
    // does on a first visit, so the reset is never seen. The boot overlay
    // removes the class when it finishes; the timeout is its backstop.
    if (!reduced) {
      document.documentElement.classList.add("booting");
      window.setTimeout(() => document.documentElement.classList.remove("booting"), 12000);
    }
    dispatch({ type: "reset", state: initialDesktopState() });
    setBootRun((n) => n + 1);
  }, []);

  const resetStored = useCallback((scope: ResetScope) => {
    const kv = browserKV();
    const keys: StoreKey[] = scope === "all" ? ["desktop", "fs", "shell", "prefs"] : scope === "files" ? ["fs"] : scope === "desktop" ? ["desktop"] : ["shell"];
    if (scope === "files" || scope === "all") void import("@/os/portfolio-fs").then((m) => m.resetFiles());
    if (scope === "history" || scope === "all") setHistoryEpoch((n) => n + 1);
    clear(kv, keys);
    if (scope === "desktop" || scope === "all") {
      // Keep the window the reset was typed in (if any) so the visitor sees
      // the result; everything else returns to the first-visit layout.
      const keep = stateRef.current.windows.find((w) => w.id === stateRef.current.focused && !EPHEMERAL_APPS.has(w.app));
      let next = initialDesktopState();
      if (keep && keep.app !== "welcome") {
        next = reduce(next, { type: "open", app: keep.app, title: keep.title, size: apps[keep.app as AppId].size, vp: readViewport(), singleton: true, compact: isCompact(readViewport()), arg: keep.arg });
      }
      dispatch({ type: "reset", state: next });
    }
  }, []);

  const value = useMemo<DesktopContextValue>(
    () => ({
      state,
      compact,
      viewport: readViewport,
      launch,
      close,
      retitle: (id, title) => act({ type: "retitle", id, title }),
      focus: (id) => act({ type: "focus", id }),
      minimize: (id) => act({ type: "minimize", id }),
      toggleMinimize: (id) => act({ type: "toggleMinimize", id }),
      toggleMaximize: (id) => act({ type: "toggleMaximize", id }),
      snap: (id, to) => act({ type: "snap", id, to }),
      move: (id, x, y) => act({ type: "move", id, x, y, vp: readViewport() }),
      resize: (id, rect) => act({ type: "resize", id, rect, vp: readViewport() }),
      materialize: (id, rect) => act({ type: "materialize", id, rect, vp: readViewport() }),
      setArg: (id, arg) => act({ type: "arg", id, arg }),
      setWorkspace: (n) => act({ type: "workspace", n }),
      cycle: (dir) => act({ type: "cycle", dir }),
      showDesktop: () => act({ type: "showDesktop" }),
      launcherOpen,
      setLauncherOpen,
      menu,
      openMenu: setMenu,
      closeMenu: () => setMenu(null),
      bootRun,
      reboot,
      resetStored,
      historyEpoch,
    }),
    [state, compact, launch, close, act, launcherOpen, menu, bootRun, reboot, resetStored, historyEpoch],
  );

  return <DesktopContext.Provider value={value}>{children}</DesktopContext.Provider>;
}
