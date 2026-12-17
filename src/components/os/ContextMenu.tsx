"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

import { useDesktop, type MenuItem } from "./DesktopProvider";

/**
 * The one context menu. Opened by the desktop, icons, taskbar and system menu
 * through `desktop.openMenu`; only one can be open at a time.
 *
 * Menu semantics: arrow keys / Home / End move between enabled items, Enter
 * or Space activates, Escape and Tab close. Focus moves into the menu on open
 * and back to the invoking control on close.
 */
export function ContextMenu() {
  const desktop = useDesktop();
  const menu = desktop.menu;
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

  // Keep the menu fully on screen.
  useLayoutEffect(() => {
    if (!menu || !ref.current) {
      setPos(null);
      return;
    }
    const r = ref.current.getBoundingClientRect();
    setPos({
      x: Math.max(4, Math.min(menu.x, window.innerWidth - r.width - 4)),
      y: Math.max(4, Math.min(menu.y, window.innerHeight - r.height - 4)),
    });
    ref.current.querySelector<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])')?.focus();
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) desktop.closeMenu();
    };
    const onBlur = () => desktop.closeMenu();
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("blur", onBlur);
    };
  }, [menu, desktop]);

  if (!menu) return null;

  const close = (restore = true) => {
    const target = menu.returnFocus;
    desktop.closeMenu();
    if (restore && target?.isConnected) target.focus({ preventScroll: true });
  };

  const select = (item: MenuItem) => {
    if (item.disabled) return;
    close(false);
    item.onSelect?.();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const items = Array.from(
      ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])') ?? [],
    );
    const at = items.indexOf(document.activeElement as HTMLElement);
    const go = (i: number) => items[(i + items.length) % items.length]?.focus();
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        go(at + 1);
        break;
      case "ArrowUp":
        e.preventDefault();
        go(at - 1);
        break;
      case "Home":
        e.preventDefault();
        go(0);
        break;
      case "End":
        e.preventDefault();
        go(items.length - 1);
        break;
      case "Escape":
        e.preventDefault();
        e.stopPropagation();
        close();
        break;
      case "Tab":
        e.preventDefault();
        close();
        break;
    }
  };

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={menu.label}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed z-40 min-w-[13rem] border border-line-strong bg-elevated py-1 font-mono text-[12px] shadow-[0_16px_40px_-12px_rgb(0_0_0/0.7)]"
      style={{
        left: pos?.x ?? menu.x,
        top: pos?.y ?? menu.y,
        visibility: pos ? "visible" : "hidden",
      }}
    >
      {menu.items.map((entry, i) =>
        entry === "separator" ? (
          <div key={`sep-${i}`} role="separator" className="my-1 h-px bg-line" />
        ) : (
          <div
            key={entry.label}
            role="menuitem"
            tabIndex={-1}
            aria-disabled={entry.disabled || undefined}
            onClick={() => select(entry)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                select(entry);
              }
            }}
            className={cn(
              "flex cursor-default items-center justify-between gap-6 px-3 py-1.5 outline-none",
              entry.disabled
                ? "text-fg-muted/60"
                : "text-fg-secondary hover:bg-term-green/10 hover:text-fg focus:bg-term-green/10 focus:text-fg",
            )}
          >
            <span>{entry.label}</span>
            {entry.hint ? <span className="text-[10px] text-fg-muted">{entry.hint}</span> : null}
          </div>
        ),
      )}
    </div>
  );
}
