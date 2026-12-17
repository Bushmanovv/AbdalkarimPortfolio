"use client";

import { useEffect, useRef } from "react";

import { blitFrame } from "@/os/horizon-draw";
import type { WallpaperEngineProps } from "./Wallpaper";
import {
  HORIZON_LEVELS,
  HORIZON_RAMP,
  addHaze,
  cameraAt,
  createBuffers,
  createNoise2D,
  depthSteps,
  levelColor,
  renderFrame,
  type FrameBuffers,
  type Grid,
} from "@/os/horizon";

/**
 * DIGITAL HORIZON — the KARIM.OS live wallpaper.
 *
 * Draws the terrain model from `os/horizon.ts` as characters on one Canvas 2D
 * layer: per frame, luminance per character cell (pure function), mapped to
 * (glyph, shade) levels and blitted from a pre-rendered glyph atlas. No React
 * state is touched while it runs.
 *
 * Where it runs: animated frames are computed *and drawn* in a Web Worker
 * (`os/horizon.worker.ts`) into an OffscreenCanvas; the main thread only
 * draws the finished bitmap — one drawImage per frame. Without
 * OffscreenCanvas, or if the worker fails, the same code runs on the main
 * thread instead. One-off frames (first paint before the boot reveal, resize,
 * reduced motion) are always drawn synchronously on the main thread, so the
 * landscape is never missing.
 *
 * Budget and courtesy:
 *  - frame-rate capped (30 fps desktop, 24 touch); time-based, so motion
 *    speed never depends on frame rate
 *  - adaptive resolution: if frames cost more than the budget on average,
 *    cells grow (fewer of them); if even the coarsest grid is too slow, it
 *    falls back to a single static frame
 *  - paused while the tab is hidden, while the boot cinematic runs (one frame
 *    is painted first, so the reveal uncovers a finished landscape), and while
 *    an opaque window covers the whole desktop (`covered`)
 *  - reduced motion: one static frame, redrawn only on resize
 *  - optional, restrained pointer parallax (fine pointers only)
 */

const SEED = 0x4b41_5249; // "KARI" — must match the worker
/** Character cell, CSS px, at the start and at the coarsest. */
const CELL_W = 7;
const CELL_H = 12;
const MAX_CELL_W = 12;
/** Average cost above which resolution steps down, ms: for a frame on the
 *  main thread, and for a frame in the worker (which has the whole frame
 *  interval to itself, less headroom). */
const BUDGET_MAIN_MS = 9;
const BUDGET_WORKER_MS = 22;
const SAMPLE_FRAMES = 40;

export interface HorizonStats {
  cols: number;
  rows: number;
  cellW: number;
  fpsCap: number;
  /** Where animated frames are produced. */
  thread: "worker" | "main";
  /** Average cost of an animated frame where it is produced, ms. */
  avgMs: number;
  /** Of which: terrain model (the rest is drawing), ms. */
  computeMs: number;
  peakMs: number;
  frames: number;
  mode: "animated" | "static";
  paused: string | null;
}

declare global {
  interface Window {
    __horizonStats?: HorizonStats;
  }
}

function isBooting(): boolean {
  const root = document.documentElement;
  if (root.classList.contains("booting")) return true;
  const phase = root.dataset.bootPhase;
  return !!phase && phase !== "complete";
}

function canUseWorker(): boolean {
  return (
    typeof Worker !== "undefined" &&
    typeof OffscreenCanvas !== "undefined" &&
    typeof createImageBitmap !== "undefined" &&
    "transferToImageBitmap" in OffscreenCanvas.prototype
  );
}

export function DigitalHorizon({ covered = false }: WallpaperEngineProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const coveredRef = useRef(covered);
  const wakeRef = useRef<() => void>(() => {});

  useEffect(() => {
    coveredRef.current = covered;
    wakeRef.current();
  }, [covered]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    const ctx = canvas?.getContext("2d", { alpha: true });
    if (!canvas || !host || !ctx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const fpsCap = coarse ? 24 : 30;
    const noise = createNoise2D(SEED);
    const steps = depthSteps();
    let clock = 0; // seconds of animated time (frozen while paused)
    let lastNow = 0;

    let cellW = coarse ? CELL_W + 1 : CELL_W;
    let cellH = Math.round(cellW * (CELL_H / CELL_W));
    let dpr = 1;
    let grid: Grid = { cols: 1, rows: 1, cellAspect: CELL_H / CELL_W };
    let buf: FrameBuffers = createBuffers(grid, steps);
    let atlas: HTMLCanvasElement | null = null;
    let staticMode = reduce.matches;
    let dead = false;
    let raf = 0;
    let lastFrame = 0;

    // Worker state. `sizeGen` invalidates frames rendered for an old size.
    let worker: Worker | null = null;
    let sizeGen = 0;
    let inFlight = false;
    let frameId = 0;

    // Profiling
    let costs: number[] = [];
    let computeAvg = 0;
    let peak = 0;
    let frames = 0;

    // Parallax, eased toward the pointer.
    let px = 0, py = 0, tx = 0, ty = 0;

    const stats = (paused: string | null) => {
      if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_BOOT_PREVIEW !== "1") return;
      const avg = costs.length ? costs.reduce((a, b) => a + b, 0) / costs.length : 0;
      window.__horizonStats = {
        cols: grid.cols,
        rows: grid.rows,
        cellW,
        fpsCap,
        thread: worker ? "worker" : "main",
        avgMs: Math.round(avg * 100) / 100,
        computeMs: Math.round(computeAvg * 100) / 100,
        peakMs: Math.round(peak * 100) / 100,
        frames,
        mode: staticMode ? "static" : "animated",
        paused,
      };
    };

    const record = (cost: number, compute: number) => {
      frames++;
      if (cost > peak) peak = cost;
      computeAvg += (compute - computeAvg) * 0.1;
      costs.push(cost);
      if (costs.length > SAMPLE_FRAMES) costs.shift();
    };

    const cellPx = () => ({ w: Math.round(cellW * dpr), h: Math.round(cellH * dpr) });

    function buildAtlas() {
      const a = document.createElement("canvas");
      const { w, h } = cellPx();
      a.width = w * HORIZON_RAMP.length;
      a.height = h * HORIZON_LEVELS;
      const c = a.getContext("2d")!;
      const family = getComputedStyle(host!).fontFamily || "monospace";
      c.font = `400 ${Math.round(cellH * 0.86 * dpr)}px ${family}`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      for (let lv = 1; lv < HORIZON_LEVELS; lv++) {
        c.fillStyle = levelColor(lv);
        for (let g = 1; g < HORIZON_RAMP.length; g++) {
          c.fillText(HORIZON_RAMP[g], g * w + w / 2, lv * h + h / 2 + dpr * 0.5);
        }
      }
      atlas = a;
    }

    /** Hands the current size and atlas to the worker. */
    function syncWorker() {
      if (!worker || !atlas) return;
      const gen = ++sizeGen;
      const { w, h } = cellPx();
      const g = grid;
      const width = canvas!.width;
      const height = canvas!.height;
      createImageBitmap(atlas).then(
        (bitmap) => {
          if (dead || !worker || gen !== sizeGen) return bitmap.close();
          worker.postMessage({ type: "size", grid: g, width, height, cellPxW: w, cellPxH: h, atlas: bitmap }, [bitmap]);
        },
        () => fallBackToMain(),
      );
    }

    function fallBackToMain() {
      worker?.terminate();
      worker = null;
      inFlight = false;
      costs = [];
    }

    function resize() {
      const r = host!.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas!.width = Math.round(r.width * dpr);
      canvas!.height = Math.round(r.height * dpr);
      grid = {
        cols: Math.ceil(r.width / cellW),
        rows: Math.ceil(r.height / cellH),
        cellAspect: cellH / cellW,
      };
      buf = createBuffers(grid, steps);
      buildAtlas();
      drawHere(false);
      syncWorker();
    }

    /** Computes and draws one frame on the main thread. */
    function drawHere(profile: boolean) {
      if (!atlas) return;
      const start = performance.now();
      const t = clock;
      renderFrame(noise, grid, steps, buf, t, cameraAt(t, px, py));
      addHaze(noise, grid, buf, t);
      const compute = performance.now() - start;
      ctx!.clearRect(0, 0, canvas!.width, canvas!.height);
      const { w, h } = cellPx();
      blitFrame(ctx!, atlas, buf.lum, grid, w, h);
      if (profile) record(performance.now() - start, compute);
    }

    /** Steps resolution down when the running average is over budget. */
    function adapt() {
      if (costs.length < SAMPLE_FRAMES) return;
      const avg = costs.reduce((a, b) => a + b, 0) / costs.length;
      if (avg <= (worker ? BUDGET_WORKER_MS : BUDGET_MAIN_MS)) return;
      costs = [];
      if (cellW >= MAX_CELL_W) {
        staticMode = true; // too slow even at the coarsest grid
        return;
      }
      cellW += 1;
      cellH = Math.round(cellW * (CELL_H / CELL_W));
      resize();
    }

    function pausedReason(): string | null {
      if (dead) return "unmounted";
      if (staticMode) return "static";
      if (document.hidden) return "hidden";
      if (coveredRef.current) return "covered";
      if (isBooting()) return "booting";
      return null;
    }

    function tick(now: number) {
      raf = 0;
      const reason = pausedReason();
      if (reason) {
        lastNow = 0;
        stats(reason);
        return;
      }
      if (lastNow) {
        // Cap the step so a long stall (debugger, sleep) is not a jump.
        clock += Math.min(0.1, (now - lastNow) / 1000);
      }
      lastNow = now;
      if (now - lastFrame >= 1000 / fpsCap - 2) {
        px += (tx - px) * 0.04;
        py += (ty - py) * 0.04;
        if (worker) {
          // One frame in flight at a time: if the worker is still busy, this
          // tick is simply skipped (the time base keeps motion speed exact).
          if (!inFlight) {
            lastFrame = now;
            inFlight = true;
            worker.postMessage({ type: "frame", id: ++frameId, t: clock, px, py });
          }
        } else {
          lastFrame = now;
          drawHere(true);
          adapt();
        }
        if (frames % 30 === 0) stats(null);
      }
      raf = requestAnimationFrame(tick);
    }

    const wake = () => {
      if (dead || raf || pausedReason()) {
        if (!raf) stats(pausedReason());
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    wakeRef.current = wake;

    if (!staticMode && canUseWorker()) {
      try {
        worker = new Worker(new URL("../../../os/horizon.worker.ts", import.meta.url), { type: "module" });
        worker.onmessage = (e: MessageEvent) => {
          const m = e.data as
            | { type: "frame"; id: number; bitmap: ImageBitmap; computeMs: number; totalMs: number }
            | { type: "skip"; id: number };
          inFlight = false;
          if (m.type !== "frame") return;
          // A frame computed before a resize has the wrong size: drop it.
          if (dead || m.bitmap.width !== canvas.width || m.bitmap.height !== canvas.height) {
            m.bitmap.close();
            return;
          }
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(m.bitmap, 0, 0);
          m.bitmap.close();
          record(m.totalMs, m.computeMs);
          adapt();
        };
        worker.onerror = () => fallBackToMain();
      } catch {
        worker = null;
      }
    }

    const onPointer = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      tx = (e.clientX / window.innerWidth) * 2 - 1;
      ty = (e.clientY / window.innerHeight) * 2 - 1;
    };
    const onMotion = () => {
      staticMode = reduce.matches;
      drawHere(false);
      wake();
    };

    const ro = new ResizeObserver(() => resize());
    ro.observe(host);
    // Boot phase changes (and the `booting` class) gate the animation.
    const mo = new MutationObserver(wake);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-boot-phase"] });
    document.addEventListener("visibilitychange", wake);
    reduce.addEventListener("change", onMotion);
    if (!coarse && !reduce.matches) window.addEventListener("pointermove", onPointer, { passive: true });
    document.fonts?.ready.then(() => {
      if (dead) return;
      buildAtlas();
      drawHere(false);
      syncWorker();
    });

    resize();
    wake();

    return () => {
      dead = true;
      if (raf) cancelAnimationFrame(raf);
      worker?.terminate();
      worker = null;
      ro.disconnect();
      mo.disconnect();
      document.removeEventListener("visibilitychange", wake);
      reduce.removeEventListener("change", onMotion);
      window.removeEventListener("pointermove", onPointer);
      wakeRef.current = () => {};
    };
  }, []);

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}
