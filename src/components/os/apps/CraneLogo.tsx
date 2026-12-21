"use client";

import { useLayoutEffect, useRef, useState } from "react";

import { asset } from "@/lib/site";
import { cn } from "@/lib/utils";
import { INTRO, asciiCells, coverageFromPixels, glyphAt } from "@/os/welcome-intro";

/**
 * The personal origami crane (ORIZURU AD), in the terminal green.
 *
 * The artwork is the brand kit's approved web vector master, copied
 * unchanged to `public/brand/orizuru-crane.svg`. It is used as a CSS mask
 * over the theme colour, so its geometry and proportions are the file's own
 * and the colour stays a theme variable. Replacing the logo = replacing that
 * one file (and `ratio` below, if its aspect differs).
 *
 * `state`:
 *   final   the mark, nothing else
 *   hidden  holds the mark back (the boot cinematic is still covering the page)
 *   reveal  materialises once: monospace characters appear across the
 *           crane's shape, then cross-fade into the solid mark. One short
 *           requestAnimationFrame run (~0.55 s), then the canvas is removed.
 */
export const CRANE = {
  src: "/brand/orizuru-crane.svg",
  /** viewBox 948 × 551 */
  ratio: 948 / 551,
  label: "Origami crane logo with the AD monogram",
} as const;

export type CraneState = "final" | "hidden" | "reveal";

export function CraneLogo({ state, className }: { state: CraneState; className?: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const markRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [done, setDone] = useState(false);
  const url = asset(CRANE.src);

  // Layout effect: the mark is hidden before the first painted frame.
  useLayoutEffect(() => {
    if (state !== "reveal" || done) return;
    const box = boxRef.current;
    const mark = markRef.current;
    const canvas = canvasRef.current;
    if (!box || !mark || !canvas) return;

    let raf = 0;
    let cancelled = false;
    const showMark = () => {
      mark.style.opacity = "";
      setDone(true);
    };

    const run = async () => {
      const { width: W, height: H } = box.getBoundingClientRect();
      const font = getComputedStyle(box).fontFamily;
      const fontPx = W >= 150 ? 8 : 7;
      const cols = Math.max(8, Math.round(W / (fontPx * 0.6)));
      const rows = Math.max(4, Math.round(H / fontPx));

      // Sample the artwork's coverage on a small offscreen canvas.
      const img = new Image();
      img.src = url;
      await img.decode();
      if (cancelled) return;
      const scale = 4;
      const probe = document.createElement("canvas");
      probe.width = cols * scale;
      probe.height = rows * scale;
      const pctx = probe.getContext("2d", { willReadFrequently: true });
      if (!pctx) throw new Error("no 2d context");
      pctx.drawImage(img, 0, 0, probe.width, probe.height);
      const cells = asciiCells(coverageFromPixels(pctx.getImageData(0, 0, probe.width, probe.height).data, cols, rows, scale), cols, rows);

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no 2d context");
      ctx.scale(dpr, dpr);
      ctx.font = `${fontPx}px ${font}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = getComputedStyle(mark).backgroundColor;
      const cw = W / cols;
      const ch = H / rows;

      const { fadeFrom, fadeMs } = INTRO.logo;
      const t0 = performance.now();
      const frame = (now: number) => {
        if (cancelled) return;
        const t = now - t0;
        ctx.clearRect(0, 0, W, H);
        for (const cell of cells) {
          const g = glyphAt(cell, t);
          if (g) ctx.fillText(g, (cell.col + 0.5) * cw, (cell.row + 0.5) * ch);
        }
        const k = Math.min(1, Math.max(0, (t - fadeFrom) / fadeMs));
        mark.style.opacity = String(k);
        canvas.style.opacity = String(1 - k);
        if (k < 1) raf = requestAnimationFrame(frame);
        else showMark();
      };
      raf = requestAnimationFrame(frame);
    };

    // Any failure (image, canvas) simply shows the finished mark.
    run().catch(() => !cancelled && showMark());
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      mark.style.opacity = "";
      canvas.style.opacity = "";
    };
  }, [state, url, done]);

  return (
    <div
      ref={boxRef}
      role="img"
      aria-label={CRANE.label}
      className={cn("relative font-mono", className)}
      style={{ aspectRatio: CRANE.ratio }}
    >
      <div
        ref={markRef}
        className={cn("absolute inset-0 bg-term-green", (state === "hidden" || (state === "reveal" && !done)) && "opacity-0")}
        style={{
          maskImage: `url(${url})`,
          WebkitMaskImage: `url(${url})`,
          maskSize: "contain",
          WebkitMaskSize: "contain",
          maskRepeat: "no-repeat",
          WebkitMaskRepeat: "no-repeat",
          maskPosition: "center",
          WebkitMaskPosition: "center",
        }}
      />
      {state === "reveal" && !done ? (
        <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />
      ) : null}
    </div>
  );
}
