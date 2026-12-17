"use client";

import {
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";

import { apps, desktopShortcuts, type AppId } from "@/os/apps";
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
 *  - keyboard: one tab stop for the whole set (roving tabindex), arrows move,
 *              Enter opens, Shift+F10 / Menu key opens the context menu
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

/** The corner mark takes the app's accent colour. */
const accentBg = {
  green: "bg-term-green",
  cyan: "bg-term-cyan",
  purple: "bg-term-purple",
  yellow: "bg-term-yellow",
  neutral: "bg-fg-muted",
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
    const move: Record<string, number> = {
      ArrowDown: index + 1,
      ArrowRight: index + 1,
      ArrowUp: index - 1,
      ArrowLeft: index - 1,
      Home: 0,
      End: last,
    };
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
    <nav
      aria-label="Desktop"
      data-chrome="sidebar"
      data-desktop-icons=""
      className={cn(
        "absolute left-0 top-8 bottom-11 z-[1] grid content-start gap-1 p-3",
        // Phone: a home-screen grid. Desktop: icons fill columns top-down.
        "w-full grid-cols-4 sm:w-auto sm:grid-flow-col sm:grid-cols-none sm:grid-rows-[repeat(auto-fill,90px)]",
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
          className: cn(
            "group flex h-[86px] w-full flex-col items-center gap-1.5 px-1 pt-2 outline-none sm:w-[88px]",
            "focus-visible:outline-1 focus-visible:outline-offset-0",
          ),
        };
        const body = (
          <>
            {/* A framed tile on an opaque-enough backing that the wallpaper
                never fights the glyph, with a small accent corner mark. */}
            <span
              className={cn(
                "relative flex h-12 w-12 items-center justify-center border backdrop-blur-[2px] transition-colors duration-150",
                isSelected
                  ? "border-term-green/60 bg-term-green/[0.12]"
                  : "border-line bg-bg/80 group-hover:border-line-strong group-hover:bg-panel/90",
              )}
            >
              <span aria-hidden="true" className={cn("absolute -left-px -top-px h-px w-2.5", accentBg[def.accent])} />
              <span aria-hidden="true" className={cn("absolute -left-px -top-px h-2.5 w-px", accentBg[def.accent])} />
              <OsIcon
                name={id}
                size={22}
                className={cn(accentText[def.accent], "transition-transform duration-150 group-hover:-translate-y-px")}
              />
            </span>
            <span
              className={cn(
                "max-w-full truncate px-1.5 py-px font-mono text-[11px] leading-4",
                isSelected ? "bg-term-green/20 text-fg" : "bg-bg/70 text-fg-secondary group-hover:text-fg",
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
  );
}
