"use client";

import {
  memo,
  useEffect,
  useMemo,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";

import type { AppId } from "@/os/apps";
import {
  MIN_H,
  MIN_W,
  TASKBAR_H,
  TOP_BAR_H,
  clampRect,
  snapTarget,
  type Rect,
  type WindowMode,
  type WindowState,
} from "@/os/window-manager";
import { basePath } from "@/lib/site";
import { cn } from "@/lib/utils";
import { appForPath } from "@/os/routes";

import { useDesktop } from "./DesktopProvider";
import { windowChrome } from "./window-chrome";
import { OsIcon } from "./icons";
import { WindowContext } from "./window-context";

/**
 * One application window. Owns only pointer and keyboard *gestures*; the
 * resulting geometry is always committed through the window manager, so the
 * window has no state of its own that could drift from the registry.
 *
 *  - drag:   moves with a CSS `translate` (no React work per frame), commits
 *            one `resize` on release — or a snap if released on an edge.
 *  - resize: eight handles; commits per animation frame so content reflows.
 *  - keys:   the title bar is focusable; arrows move, Shift+arrows resize,
 *            Enter toggles maximise. The accessible alternative to dragging.
 */

const accentText = {
  green: "text-term-green",
  cyan: "text-term-cyan",
  purple: "text-term-purple",
  yellow: "text-term-yellow",
  neutral: "text-fg-secondary",
} as const;

const KEY_STEP = 16;

type Edge = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

const HANDLES: { edge: Edge; className: string }[] = [
  { edge: "n", className: "-top-1 left-2 right-2 h-2 cursor-ns-resize" },
  { edge: "s", className: "-bottom-1 left-2 right-2 h-2 cursor-ns-resize" },
  { edge: "e", className: "-right-1 top-2 bottom-2 w-2 cursor-ew-resize" },
  { edge: "w", className: "-left-1 top-2 bottom-2 w-2 cursor-ew-resize" },
  { edge: "ne", className: "-right-1 -top-1 h-3 w-3 cursor-nesw-resize" },
  { edge: "sw", className: "-left-1 -bottom-1 h-3 w-3 cursor-nesw-resize" },
  { edge: "nw", className: "-left-1 -top-1 h-3 w-3 cursor-nwse-resize" },
  { edge: "se", className: "-right-1 -bottom-1 h-3 w-3 cursor-nwse-resize" },
];

/** Inline geometry for each mode. Maximised and snapped windows are laid out
 *  by CSS, so they follow viewport changes without a dispatch. */
function frameStyle(win: WindowState): CSSProperties {
  const bars = `${TOP_BAR_H}px`;
  const bottom = `${TASKBAR_H}px`;
  if (win.mode === "maximized") return { left: 0, right: 0, top: bars, bottom, width: "auto", height: "auto" };
  if (win.mode === "snap-left") return { left: 0, width: "50%", top: bars, bottom, height: "auto" };
  if (win.mode === "snap-right") return { left: "50%", right: 0, top: bars, bottom, width: "auto", height: "auto" };
  if (win.centered) {
    return {
      left: "50%",
      top: `calc(${TOP_BAR_H}px + (100% - ${TOP_BAR_H + TASKBAR_H}px) / 2)`,
      transform: "translate(-50%, -50%)",
      width: `min(${win.rect.w}px, calc(100vw - 24px))`,
      maxHeight: `calc(100% - ${TOP_BAR_H + TASKBAR_H + 24}px)`,
    };
  }
  return { left: win.rect.x, top: win.rect.y, width: win.rect.w, height: win.rect.h };
}

interface DragState {
  kind: "move" | "resize";
  edge?: Edge;
  pointerId: number;
  startX: number;
  startY: number;
  start: Rect;
  latest: Rect;
  snap: WindowMode | null;
  frame: number;
}

/** App content is memoised on identity so window moves never re-render it. */
const WindowContent = memo(function WindowContent({ children }: { children: ReactNode }) {
  return <>{children}</>;
});

export function AppWindow({ win, children }: { win: WindowState; children: ReactNode }) {
  const desktop = useDesktop();
  const { compact, state } = desktop;
  const chrome = windowChrome(win.app, win.arg);
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<DragState | null>(null);
  const [snapPreview, setSnapPreview] = useState<WindowMode | null>(null);
  const titleId = useId();

  const focused = state.focused === win.id;
  const hidden = win.minimized || win.workspace !== state.workspace;
  const windowInfo = useMemo(
    () => ({ id: win.id, app: win.app as AppId, arg: win.arg, focused, visible: !hidden }),
    [win.id, win.app, win.arg, focused, hidden],
  );
  const floating = !compact && win.mode === "normal";

  // Move keyboard focus into the window when it *becomes* focused through
  // the window manager (taskbar, launcher, cycling) — but not on first
  // paint, where it would steal focus from the page.
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      if (!focused) return;
      // A window opened after load (not the server-rendered Welcome) takes focus.
      if (document.readyState === "complete" && performance.now() > 1500) {
        ref.current?.focus({ preventScroll: true });
      }
      return;
    }
    if (focused && !hidden && ref.current && !ref.current.contains(document.activeElement)) {
      ref.current.focus({ preventScroll: true });
    }
  }, [focused, hidden]);

  /** Current on-screen rect, read from layout (covers centred/snapped). */
  const measure = (): Rect => {
    const r = ref.current!.getBoundingClientRect();
    return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) };
  };

  const endDrag = (commit: boolean) => {
    const d = drag.current;
    drag.current = null;
    setSnapPreview(null);
    document.documentElement.removeAttribute("data-dragging");
    if (!d) return;
    cancelAnimationFrame(d.frame);
    if (ref.current) ref.current.style.translate = "";
    if (!commit) return;
    if (d.kind === "move") {
      if (d.snap) desktop.snap(win.id, d.snap);
      else desktop.resize(win.id, d.latest);
    } else {
      desktop.resize(win.id, d.latest);
    }
  };

  const beginGesture = (e: ReactPointerEvent, kind: "move" | "resize", edge?: Edge) => {
    if (e.button !== 0 || compact || !ref.current) return;
    e.preventDefault();
    e.stopPropagation();
    desktop.focus(win.id);

    let start = win.mode === "normal" && !win.centered ? win.rect : measure();
    if (kind === "move" && win.mode !== "normal") {
      // Pulling a maximised/snapped window off its edge restores its normal
      // size under the pointer, keeping the grab point proportionally placed.
      const frame = measure();
      const ratio = (e.clientX - frame.x) / Math.max(1, frame.w);
      start = {
        x: Math.round(e.clientX - win.rect.w * ratio),
        y: frame.y,
        w: win.rect.w,
        h: win.rect.h,
      };
      desktop.resize(win.id, start);
    } else if (win.mode !== "normal" || win.centered) {
      desktop.resize(win.id, start);
    }

    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    document.documentElement.setAttribute("data-dragging", "");
    drag.current = {
      kind,
      edge,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      start,
      latest: start,
      snap: null,
      frame: 0,
    };
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId || !ref.current) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;

    if (d.kind === "move") {
      // Same containment as the committed rect, so the preview never shows a
      // position the window manager would then refuse.
      d.latest = clampRect(
        { ...d.start, x: d.start.x + dx, y: d.start.y + dy },
        { w: window.innerWidth, h: window.innerHeight },
      );
      ref.current.style.translate = `${d.latest.x - d.start.x}px ${d.latest.y - d.start.y}px`;
      const snap = snapTarget(e.clientX, e.clientY, { w: window.innerWidth, h: window.innerHeight });
      if (snap !== d.snap) {
        d.snap = snap;
        setSnapPreview(snap);
      }
      return;
    }

    const s = d.start;
    const edge = d.edge ?? "se";
    let { x, y, w, h } = s;
    if (edge.includes("e")) w = Math.max(MIN_W, s.w + dx);
    if (edge.includes("s")) h = Math.max(MIN_H, s.h + dy);
    if (edge.includes("w")) {
      w = Math.max(MIN_W, s.w - dx);
      x = s.x + (s.w - w);
    }
    if (edge.includes("n")) {
      h = Math.max(MIN_H, s.h - dy);
      y = Math.max(TOP_BAR_H, s.y + (s.h - h));
      h = s.y + s.h - y;
    }
    // Stop the dragged edges at the usable area's edges (so the opposite edge
    // never shifts), then apply the shared containment.
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const left = Math.max(0, x);
    const top = Math.max(TOP_BAR_H, y);
    const right = Math.min(vw, x + w);
    const bottom = Math.min(vh - TASKBAR_H, y + h);
    d.latest = clampRect({ x: left, y: top, w: right - left, h: bottom - top }, { w: vw, h: vh });
    cancelAnimationFrame(d.frame);
    d.frame = requestAnimationFrame(() => desktop.resize(win.id, d.latest));
  };

  const onTitleKey = (e: ReactKeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      desktop.toggleMaximize(win.id);
      return;
    }
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!dir || compact || e.altKey || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    const r = win.mode === "normal" && !win.centered ? win.rect : measure();
    if (e.shiftKey) {
      desktop.resize(win.id, { ...r, w: r.w + dir[0] * KEY_STEP, h: r.h + dir[1] * KEY_STEP });
    } else {
      desktop.resize(win.id, { ...r, x: r.x + dir[0] * KEY_STEP, y: r.y + dir[1] * KEY_STEP });
    }
  };

  const maximized = win.mode !== "normal";

  return (
    <>
      {snapPreview ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed border border-term-green/40 bg-term-green/[0.04] transition-all duration-150"
          style={{ ...frameStyle({ ...win, mode: snapPreview, centered: false }), zIndex: win.z + 9 }}
        />
      ) : null}

      <div
        ref={ref}
        role="dialog"
        aria-labelledby={titleId}
        tabIndex={-1}
        hidden={hidden}
        data-window={win.app}
        data-focused={focused || undefined}
        onPointerDownCapture={() => {
          if (!focused) desktop.focus(win.id);
        }}
        className={cn(
          "os-window pointer-events-auto absolute flex flex-col overflow-hidden border bg-panel outline-none",
          focused ? "os-window-focused border-line-strong" : "border-line",
          compact && "os-window-compact",
          chrome.frame && "os-window-accent",
        )}
        style={{
          ...(chrome.frame ? ({ "--win-accent": `var(--color-term-${chrome.frame === "neutral" ? "green" : chrome.frame})` } as CSSProperties) : null),
          // On a phone every window fills the space between the bars — the
          // first-paint Welcome window included, once the client knows.
          ...frameStyle(compact ? { ...win, mode: "maximized", centered: false } : win),
          zIndex: 10 + win.z,
        }}
      >
        {/* ── title bar ─────────────────────────────────────────────── */}
        <div
          className={cn(
            "flex h-[34px] shrink-0 select-none items-center gap-2 border-b border-line pl-1.5 pr-1",
            focused ? "bg-elevated" : "bg-bg-secondary",
          )}
          onPointerDown={(e) => {
            if ((e.target as Element).closest("button")) return;
            beginGesture(e, "move");
          }}
          onPointerMove={onPointerMove}
          onPointerUp={() => endDrag(true)}
          onPointerCancel={() => endDrag(false)}
          onDoubleClick={(e) => {
            if ((e.target as Element).closest("button") || compact) return;
            desktop.toggleMaximize(win.id);
          }}
        >
          {compact ? (
            <WindowButton label="Back to desktop" onClick={() => desktop.minimize(win.id)}>
              <OsIcon name="chevron" size={14} className="rotate-180" />
            </WindowButton>
          ) : null}

          <div
            tabIndex={0}
            onKeyDown={onTitleKey}
            aria-label={`${win.title} window. Arrow keys move, Shift with arrows resizes, Enter maximises.`}
            className={cn(
              "flex min-w-0 flex-1 items-center gap-2 px-1.5 py-1 outline-none focus-visible:outline-1",
              floating ? "cursor-default" : "",
            )}
          >
            <OsIcon name={chrome.icon} size={14} className={cn("shrink-0", accentText[chrome.accent])} />
            <span
              id={titleId}
              className={cn("truncate font-mono text-[12px] tracking-wide", focused ? "text-fg" : "text-fg-muted")}
            >
              {win.title}
            </span>
            {chrome.path ? (
              <span aria-hidden="true" className="hidden truncate font-mono text-[11px] text-fg-muted/70 sm:inline">
                {chrome.path}
              </span>
            ) : null}
          </div>

          {!compact ? (
            <>
              <WindowButton label={`Minimize ${win.title}`} onClick={() => desktop.minimize(win.id)}>
                <OsIcon name="minimize" size={14} />
              </WindowButton>
              <WindowButton
                label={maximized ? `Restore ${win.title}` : `Maximize ${win.title}`}
                onClick={() => desktop.toggleMaximize(win.id)}
              >
                <OsIcon name={maximized ? "restore" : "maximize"} size={14} />
              </WindowButton>
            </>
          ) : null}
          <WindowButton label={`Close ${win.title}`} onClick={() => desktop.close(win.id)} danger>
            <OsIcon name="close" size={14} />
          </WindowButton>
        </div>

        {/* ── content ───────────────────────────────────────────────── */}
        {/* A container-query context: apps lay out by their window's width,
            not the viewport's, so a narrow window gets the narrow layout. */}
        <div
          className="@container relative min-h-0 flex-1 select-text overflow-auto overscroll-contain"
          onClickCapture={(e) => {
            // Internal links inside an app open the matching app, so reading
            // never leaves the desktop. Modified clicks, new-tab and download
            // links, and routes with no app keep the browser's behaviour.
            if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            const a = (e.target as Element).closest?.("a[href]") as HTMLAnchorElement | null;
            if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
            const url = new URL(a.href, window.location.href);
            if (url.origin !== window.location.origin) return;
            let path = url.pathname;
            if (basePath && path.startsWith(basePath)) path = path.slice(basePath.length) || "/";
            const target = appForPath(path);
            if (!target) return;
            e.preventDefault();
            desktop.launch(target.app, { arg: target.arg, opener: a });
          }}
        >
          <WindowContext.Provider value={windowInfo}>
            <WindowContent>{children}</WindowContent>
          </WindowContext.Provider>
        </div>

        {/* ── resize handles ────────────────────────────────────────── */}
        {floating
          ? HANDLES.map((h) => (
              <div
                key={h.edge}
                aria-hidden="true"
                className={cn("absolute z-10 touch-none", h.className)}
                onPointerDown={(e) => beginGesture(e, "resize", h.edge)}
                onPointerMove={onPointerMove}
                onPointerUp={() => endDrag(true)}
                onPointerCancel={() => endDrag(false)}
              />
            ))
          : null}
      </div>
    </>
  );
}

function WindowButton({
  label,
  onClick,
  children,
  danger = false,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        "flex h-7 w-8 shrink-0 items-center justify-center text-fg-muted transition-colors",
        danger ? "hover:bg-term-red/15 hover:text-term-red" : "hover:bg-panel hover:text-fg",
      )}
    >
      {children}
    </button>
  );
}
