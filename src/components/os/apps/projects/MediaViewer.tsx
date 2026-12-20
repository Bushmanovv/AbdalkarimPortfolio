"use client";

import { useEffect, useReducer, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { createPortal } from "react-dom";

import { asset } from "@/lib/site";
import { cn } from "@/lib/utils";
import { openViewer, viewerReducer, ZOOM } from "@/os/media-viewer";
import type { MediaItem } from "@/types";

/**
 * Full-screen media viewer.
 *
 * Rendered into document.body (above every window) as a modal dialog. While
 * open it owns the keyboard: ← / → previous and next, + / − / 0 zoom,
 * Escape closes. Key events stop here, so the desktop's window shortcuts and
 * the window manager never see them. Focus moves in on open, is trapped
 * inside, and returns to the element that opened the viewer.
 *
 * Touch: swipe to change item at 1×, drag to pan when zoomed, double-tap or
 * double-click to toggle zoom. Videos never autoplay.
 */
export function MediaViewer({ items, start, onClose }: { items: MediaItem[]; start: number; onClose: () => void }) {
  const [s, dispatch] = useReducer(viewerReducer, openViewer(items.length, start));
  const dialog = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; sx: number; moved: boolean } | null>(null);
  const [failed, setFailed] = useState<Set<string>>(() => new Set());
  const item = items[s.index];

  // Focus in on open; give it back to the opener on close.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    dialog.current?.querySelector<HTMLElement>("[data-viewer-close]")?.focus();
    return () => opener?.focus?.();
  }, []);

  const onKey = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    const k = e.key;
    if (k === "Escape") onClose();
    else if (k === "ArrowRight") dispatch({ type: "next" });
    else if (k === "ArrowLeft") dispatch({ type: "prev" });
    else if (k === "+" || k === "=") dispatch({ type: "zoomIn" });
    else if (k === "-" || k === "_") dispatch({ type: "zoomOut" });
    else if (k === "0") dispatch({ type: "reset" });
    else if (k === "Tab") {
      const f = [...(dialog.current?.querySelectorAll<HTMLElement>("button, video, [tabindex='0']") ?? [])].filter((x) => !x.hasAttribute("disabled"));
      if (!f.length) return;
      const i = f.indexOf(document.activeElement as HTMLElement);
      const next = e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : i === f.length - 1 ? 0 : i + 1;
      f[next].focus();
    } else return;
    e.preventDefault();
  };

  const isVideo = item?.kind === "video";

  const onDown = (e: RPointerEvent) => {
    if (isVideo || (e.target as HTMLElement).closest("button")) return;
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // Not an active pointer (synthetic or already released): dragging still works without capture.
    }
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, moved: false };
  };
  const onMove = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (Math.abs(e.clientX - d.sx) > 6) d.moved = true;
    if (s.zoom > 1) {
      const r = stage.current?.getBoundingClientRect();
      dispatch({ type: "pan", dx: e.clientX - d.x, dy: e.clientY - d.y, w: r?.width ?? 0, h: r?.height ?? 0 });
      d.x = e.clientX;
      d.y = e.clientY;
    }
  };
  const onUp = (e: RPointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || s.zoom > 1) return;
    const dx = e.clientX - d.sx;
    if (Math.abs(dx) > 50) dispatch({ type: dx < 0 ? "next" : "prev" });
  };

  if (!item) return null;
  const many = items.length > 1;
  const btn =
    "grid h-9 min-w-9 place-items-center border border-line/60 bg-bg/70 px-2 font-mono text-[12px] text-fg-secondary transition-colors hover:border-line-strong hover:text-fg disabled:opacity-30";

  return createPortal(
    <div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-label={`Media viewer: ${item.alt}`}
      onKeyDown={onKey}
      data-viewer=""
      className="fixed inset-0 z-[1000] flex flex-col bg-black/90 text-fg backdrop-blur-sm"
    >
      <div className="flex items-center gap-2 px-3 py-2 font-mono text-[12px] text-fg-muted">
        <span aria-live="polite" data-viewer-count="">
          {s.index + 1} / {items.length}
        </span>
        <span className="flex-1" />
        {!isVideo ? (
          <>
            <button type="button" className={btn} aria-label="Zoom out" onClick={() => dispatch({ type: "zoomOut" })} disabled={s.zoom <= ZOOM.min}>
              −
            </button>
            <button type="button" className={btn} aria-label="Reset zoom" onClick={() => dispatch({ type: "reset" })} data-viewer-zoom={s.zoom}>
              {Math.round(s.zoom * 100)}%
            </button>
            <button type="button" className={btn} aria-label="Zoom in" onClick={() => dispatch({ type: "zoomIn" })} disabled={s.zoom >= ZOOM.max}>
              +
            </button>
          </>
        ) : null}
        <button type="button" className={btn} aria-label="Close viewer" onClick={onClose} data-viewer-close="">
          ✕
        </button>
      </div>

      <div
        ref={stage}
        className={cn("relative min-h-0 flex-1 touch-none overflow-hidden", s.zoom > 1 ? "cursor-grab active:cursor-grabbing" : "")}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => (drag.current = null)}
        onDoubleClick={() => !isVideo && dispatch({ type: s.zoom > 1 ? "reset" : "zoomIn" })}
      >
        {isVideo ? (
          <video
            key={item.src}
            controls
            preload="none"
            playsInline
            poster={item.poster ? asset(item.poster) : undefined}
            className="absolute inset-0 m-auto max-h-full max-w-full"
            aria-label={item.alt}
          >
            <source src={asset(item.src)} />
          </video>
        ) : failed.has(item.src) ? (
          <p className="absolute inset-0 grid place-items-center px-6 text-center font-mono text-[12px] text-fg-muted">
            This image could not be loaded. {item.alt}
          </p>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- static export: no image optimiser
          <img
            key={item.src}
            src={asset(item.src)}
            alt={item.alt}
            draggable={false}
            onError={() => setFailed((f) => new Set(f).add(item.src))}
            style={{ transform: `translate(${s.x}px, ${s.y}px) scale(${s.zoom})` }}
            className="pointer-events-none absolute inset-0 m-auto max-h-full max-w-full select-none object-contain transition-transform duration-150 motion-reduce:transition-none"
          />
        )}

        {many ? (
          <>
            <button
              type="button"
              aria-label="Previous"
              onClick={() => dispatch({ type: "prev" })}
              className={cn(btn, "absolute left-3 top-1/2 -translate-y-1/2")}
            >
              ←
            </button>
            <button
              type="button"
              aria-label="Next"
              onClick={() => dispatch({ type: "next" })}
              className={cn(btn, "absolute right-3 top-1/2 -translate-y-1/2")}
            >
              →
            </button>
          </>
        ) : null}
      </div>

      <p className="mx-auto max-w-[48rem] px-4 pb-4 pt-2 text-center font-sans text-[13.5px] leading-[1.5] text-fg/75">
        {item.caption ?? item.alt}
      </p>
    </div>,
    document.body,
  );
}
