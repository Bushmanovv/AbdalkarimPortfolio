"use client";

import { useEffect, useRef, useState } from "react";

import type { WallpaperEngineProps } from "./Wallpaper";

/**
 * ASCII SCENE — the KARIM.OS wallpaper.
 *
 * Each of the four workspaces has its own hand-made animated scene from
 * ascii.rest (https://github.com/bas3line/ascii, MIT, © 2026 bas3line). A
 * scene is a function of time that returns a 200×100 grid of dot characters
 * (" ·•●") with a palette colour for each cell. Licence:
 * public/THIRD_PARTY_NOTICES.txt. Nothing is fetched from ascii.rest: the
 * scenes are modules in the bundle, each loaded (~5 KB gzip) the first time
 * its workspace is shown.
 *
 * Drawing: drawn directly, the grid only fills a screen if each of its cells
 * is ~9 px wide. Instead, each frame becomes a 200×100 image: a cell's colour,
 * dimmed by how much of the cell its character inks. That image is stretched
 * over the whole screen (cover) and seen through a fine screen of round dots,
 * DOT_PITCH px apart. The result: small dots that fill the screen, about
 * twice as fine as the scene's own grid. The small image is blurred a little
 * first, so the scene's dithering doesn't cross-hatch. One frame costs two
 * 20,000-cell loops, one putImageData and two GPU-composited fills.
 *
 * Courtesy:
 *  - slower than the scene's own pace (SPEED), at most FPS frames a second;
 *  - paused while the tab is hidden, the boot cinematic plays, or a window
 *    covers the whole desktop (`covered`); one still frame for reduced motion;
 *  - the canvas follows the device pixel ratio, capped at MAX_DEVICE_PX.
 */

type PieceModule = typeof import("ascii.rest/pieces/aurora-fjord");

interface Scene {
  load: () => Promise<PieceModule>;
  /** Where the subject sits across the scene, 0–1: kept in view when the
   *  screen is narrower than the scene. */
  focus: number;
}

/** Workspace 1–4, in order. */
const SCENES: Scene[] = [
  { load: () => import("ascii.rest/pieces/aurora-fjord"), focus: 0.74 },
  { load: () => import("ascii.rest/pieces/alpine-dawn"), focus: 0.7 },
  { load: () => import("ascii.rest/pieces/night-coast"), focus: 0.3 },
  { load: () => import("ascii.rest/pieces/desert-night"), focus: 0.68 },
];

/** Play speed against the scene's own pace. */
const SPEED = 0.55;
/** Frames a second, at most. */
const FPS = 12;
/** Distance between dot centres, CSS px. */
const DOT_PITCH = 4.5;
/** Dot radius against the pitch. */
const DOT_RADIUS = 0.42;
/** Brightness against the scene's own: a wallpaper sits behind windows. */
const GAIN = 0.95;
/** How much of its cell each character inks. */
const INK: Record<string, number> = { " ": 0, "·": 0.32, "•": 0.66, "●": 1 };
/** Device pixels across, at most, for the canvas. */
const MAX_DEVICE_PX = 4096;

function isBooting(): boolean {
  const root = document.documentElement;
  if (root.classList.contains("booting")) return true;
  const phase = root.dataset.bootPhase;
  return !!phase && phase !== "complete";
}

function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

interface Loaded {
  index: number;
  piece: PieceModule;
}

export function AsciiScene({ covered = false, workspace = 0 }: WallpaperEngineProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [booting, setBooting] = useState(true);
  const index = Math.min(Math.max(workspace, 0), SCENES.length - 1);

  // Load this workspace's scene, after the first paint.
  useEffect(() => {
    let live = true;
    SCENES[index].load().then(
      (piece) => {
        if (live) setLoaded({ index, piece });
      },
      () => {}, // stays on the plain background
    );
    return () => {
      live = false;
    };
  }, [index]);

  // Follow the boot cinematic.
  useEffect(() => {
    const update = () => setBooting(isBooting());
    update();
    const mo = new MutationObserver(update);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-boot-phase"] });
    return () => mo.disconnect();
  }, []);

  const resting = covered || booting;
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !loaded) return;
    const { piece, index: at } = loaded;
    const meta = piece.meta as typeof piece.meta & {
      palette?: readonly string[];
      ground?: string;
      still?: number;
    };
    const { cols, rows, palette = [], ground = "#05080f", still = 0 } = meta;
    const frame = piece.default();
    const colors = palette.map(hexRgb);
    const bg = hexRgb(ground);
    const cell = new Uint8Array(cols * rows);

    // The scene's frame as a small image.
    const src = document.createElement("canvas");
    src.width = cols;
    src.height = rows;
    const sctx = src.getContext("2d");
    if (!sctx) return;
    const img = sctx.createImageData(cols, rows);
    const raw = new Float32Array(cols * rows * 3);
    const paint = (t: number) => {
      const text = frame(t, { color: cell });
      const px = img.data;
      for (let k = 0, x = 0, y = 0; k < text.length; k++) {
        const ch = text[k];
        if (ch === "\n") {
          x = 0;
          y++;
          continue;
        }
        const i = y * cols + x;
        const ink = (INK[ch] ?? 0.66) * GAIN;
        const c = colors[cell[i]] ?? bg;
        const o = i * 3;
        raw[o] = bg[0] + (c[0] - bg[0]) * ink;
        raw[o + 1] = bg[1] + (c[1] - bg[1]) * ink;
        raw[o + 2] = bg[2] + (c[2] - bg[2]) * ink;
        x++;
      }
      // A 1-2-1 blur averages the scene's ordered dithering, which would
      // otherwise show through the finer dot screen as cross-hatching.
      for (let y = 0; y < rows; y++) {
        const ys = [Math.max(0, y - 1), y, Math.min(rows - 1, y + 1)];
        for (let x = 0; x < cols; x++) {
          const xs = [Math.max(0, x - 1), x, Math.min(cols - 1, x + 1)];
          const o = (y * cols + x) * 4;
          for (let ch = 0; ch < 3; ch++) {
            let sum = 0;
            for (let j = 0; j < 3; j++)
              for (let k = 0; k < 3; k++)
                sum += raw[(ys[j] * cols + xs[k]) * 3 + ch] * (j === 1 ? 2 : 1) * (k === 1 ? 2 : 1);
            px[o + ch] = Math.min(255, sum / 16);
          }
          px[o + 3] = 255;
        }
      }
      sctx.putImageData(img, 0, 0);
    };

    // The dot screen and the cover placement, rebuilt on resize.
    let dots: CanvasPattern | null = null;
    let place = { sx: 0, sy: 0, sw: cols, sh: rows };
    const size = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DEVICE_PX / Math.max(w, 1));
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const tile = document.createElement("canvas");
      tile.width = tile.height = Math.max(2, Math.round(DOT_PITCH * dpr));
      const tctx = tile.getContext("2d");
      if (tctx) {
        tctx.fillStyle = "#000";
        tctx.beginPath();
        tctx.arc(tile.width / 2, tile.height / 2, tile.width * DOT_RADIUS, 0, Math.PI * 2);
        tctx.fill();
        dots = ctx.createPattern(tile, "repeat");
      }
      // The part of the scene that covers the screen, centred on its subject.
      const screen = w / Math.max(h, 1);
      const scene = cols / rows;
      if (screen < scene) {
        const sw = rows * screen;
        const sx = Math.min(cols - sw, Math.max(0, cols * SCENES[at].focus - sw / 2));
        place = { sx, sy: 0, sw, sh: rows };
      } else {
        const sh = cols / screen;
        place = { sx: 0, sy: (rows - sh) / 2, sw: cols, sh };
      }
    };
    const draw = () => {
      ctx.globalCompositeOperation = "source-over";
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(src, place.sx, place.sy, place.sw, place.sh, 0, 0, canvas.width, canvas.height);
      if (dots) {
        ctx.globalCompositeOperation = "destination-in";
        ctx.fillStyle = dots;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
    };

    canvas.style.background = ground;
    size();
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let t = reduced ? still : 3;
    paint(t);
    draw();
    const ro = new ResizeObserver(() => {
      size();
      draw();
    });
    ro.observe(canvas);
    if (resting || reduced) return () => ro.disconnect();

    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = now - last;
      if (dt < 1000 / FPS - 2) return;
      last = now;
      t += (Math.min(dt, 100) / 1000) * SPEED;
      paint(t);
      draw();
    };
    const run = () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
        raf = 0;
      } else if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };
    run();
    document.addEventListener("visibilitychange", run);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", run);
    };
  }, [loaded, resting]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 h-full w-full transition-opacity duration-500"
      style={{ background: "#05080f", opacity: loaded?.index === index ? 1 : 0 }}
    />
  );
}
