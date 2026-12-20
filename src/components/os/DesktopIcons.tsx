"use client";

import {
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";

import { apps, desktopColumns, desktopShortcuts, type AppId } from "@/os/apps";
import { asset } from "@/lib/site";
import { cn } from "@/lib/utils";

import { useDesktop } from "./DesktopProvider";
import { OsIcon } from "./icons";

/**
 * Desktop shortcuts.
 *
 * Each icon is a real link to the app's standalone page where one exists, so
 * the desktop's first paint is crawlable and still navigable without
 * JavaScript; with JavaScript the click opens the app window instead.
 *
 * Interaction follows desktop conventions, adapted per input:
 *  - mouse:    click selects, double-click opens
 *  - touch:    tap opens (no precise double-tap required)
 *  - keyboard: one tab stop for the whole set (roving tabindex), arrows move
 *              through the grid as drawn, Enter opens, Shift+F10 / Menu key
 *              opens the context menu
 *
 * Layout is fixed, never reflowed by the screen height: two columns of six
 * on desktop (`desktopColumns`), a four-wide grid in the same order on
 * phones. A desktop too short for six rows scrolls the column instead of
 * moving icons into a third column.
 *
 * `data-chrome="sidebar"` keeps this column the boot cinematic's landing
 * target where the classic sidebar used to be.
 */

const accentText = {
  green: "text-term-green",
  cyan: "text-term-cyan",
  purple: "text-term-purple",
  yellow: "text-term-yellow",
  neutral: "text-fg-secondary",
} as const;

/** Where a desktop icon's plain link goes when JavaScript is not running. */
function fallbackHref(id: AppId): string | undefined {
  if (id === "resume") return asset("/resume.pdf");
  const href = apps[id].href;
  return href ? asset(href) : undefined;
}

export function DesktopIcons() {
  const desktop = useDesktop();
  const [selected, setSelected] = useState<AppId | null>(null);
  const [tabStop, setTabStop] = useState<AppId>(desktopShortcuts[0]);
  const lastPointer = useRef<string>("mouse");
  const refs = useRef(new Map<AppId, HTMLElement>());

  const focusIcon = (id: AppId) => {
    setTabStop(id);
    setSelected(id);
    refs.current.get(id)?.focus();
  };

  const open = (id: AppId) => {
    desktop.launch(id, { opener: refs.current.get(id) });
  };

  const iconMenu = (id: AppId, x: number, y: number) => {
    const def = apps[id];
    const href = def.href;
    desktop.openMenu({
      x,
      y,
      label: `${def.label ?? def.title} icon`,
      returnFocus: refs.current.get(id),
      items: [
        { label: "Open", onSelect: () => open(id) },
        ...(href && href !== "/"
          ? [{ label: "Open standalone page", onSelect: () => window.location.assign(asset(href)) }]
          : []),
      ],
    });
  };

  const onKeyDown = (e: ReactKeyboardEvent, index: number) => {
    const id = desktopShortcuts[index];
    const last = desktopShortcuts.length - 1;
    // Desktop: columns of `rows`, so ↓↑ step within a column and →← jump a
    // column. Phone grid (four across, same order): →← step, ↓↑ jump a row.
    const phone = !window.matchMedia("(min-width: 640px)").matches;
    const rows = desktopColumns[0].length;
    const [along, across] = phone ? [1, 4] : [rows, 1];
    const move: Record<string, number> = phone
      ? { ArrowRight: index + along, ArrowLeft: index - along, ArrowDown: index + across, ArrowUp: index - across, Home: 0, End: last }
      : { ArrowDown: index + across, ArrowUp: index - across, ArrowRight: index + along, ArrowLeft: index - along, Home: 0, End: last };
    if (e.key in move) {
      e.preventDefault();
      focusIcon(desktopShortcuts[Math.max(0, Math.min(last, move[e.key]))]);
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      open(id);
      return;
    }
    if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
      e.preventDefault();
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      iconMenu(id, r.left + 16, r.top + 40);
    }
  };

  return (
    <>
      {/* The soft shade behind the icon area (globals.css: .os-icon-shade).
          A sibling, not part of the nav, so the nav's scrolling never clips it. */}
      <div aria-hidden className="os-icon-shade" />
      <nav
      aria-label="Desktop"
      data-chrome="sidebar"
      data-desktop-icons=""
      className={cn(
        "absolute left-0 top-8 bottom-11 z-[1] grid content-start gap-1 p-3",
        // Phone: a four-wide home-screen grid. Desktop: two fixed columns of
        // six, filled top-down; a short screen scrolls instead of reflowing.
        "w-full grid-cols-4 sm:w-auto sm:grid-flow-col sm:grid-cols-[repeat(2,88px)] sm:grid-rows-[repeat(6,86px)] sm:overflow-y-auto sm:overscroll-contain",
      )}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) setSelected(null);
      }}
    >
      {desktopShortcuts.map((id, index) => {
        const def = apps[id];
        const label = def.label ?? def.title;
        const isSelected = selected === id;
        const href = fallbackHref(id);
        const common = {
          ref: (el: HTMLElement | null) => {
            if (el) refs.current.set(id, el);
            else refs.current.delete(id);
          },
          tabIndex: tabStop === id ? 0 : -1,
          "data-app": id,
          onPointerDown: (e: ReactPointerEvent) => {
            lastPointer.current = e.pointerType;
          },
          onClick: (e: ReactMouseEvent) => {
            e.preventDefault();
            setTabStop(id);
            setSelected(id);
            // Touch and pen open on a single tap; a mouse selects first.
            if (lastPointer.current !== "mouse" || desktop.compact) open(id);
          },
          onDoubleClick: (e: ReactMouseEvent) => {
            e.preventDefault();
            if (lastPointer.current === "mouse" && !desktop.compact) open(id);
          },
          onKeyDown: (e: ReactKeyboardEvent) => onKeyDown(e, index),
          onFocus: () => setTabStop(id),
          onContextMenu: (e: ReactMouseEvent) => {
            e.preventDefault();
            e.stopPropagation();
            setSelected(id);
            iconMenu(id, e.clientX, e.clientY);
          },
          // No permanent frame: like a Linux desktop, the shortcut is the
          // icon and its label. A highlight appears only on hover, selection
          // and keyboard focus.
          className: cn(
            "group flex h-[86px] w-full flex-col items-center gap-1 border px-1 pt-2 outline-none transition-colors duration-150 sm:w-[88px]",
            isSelected
              ? "border-term-green/30 bg-term-green/[0.08]"
              : "border-transparent hover:bg-fg/[0.06]",
            "focus-visible:border-term-green/60 focus-visible:bg-term-green/[0.06]",
          ),
        };
        const body = (
          <>
            <OsIcon
              name={id}
              size={34}
              strokeWidth={1.35}
              className={cn(
                "os-icon-glyph shrink-0 transition-transform duration-150 group-hover:-translate-y-px",
                accentText[def.accent],
              )}
            />
            <span
              className={cn(
                "os-icon-label mt-0.5 max-w-full truncate px-1.5 py-px font-mono text-[11px] leading-4",
                isSelected ? "bg-term-green/25 text-fg" : "text-fg/85 group-hover:text-fg",
              )}
            >
              {label}
            </span>
          </>
        );
        return href ? (
          <a key={id} href={href} {...common}>
            {body}
          </a>
        ) : (
          <button key={id} type="button" {...common}>
            {body}
          </button>
        );
      })}
    </nav>
    </>
  );
}
