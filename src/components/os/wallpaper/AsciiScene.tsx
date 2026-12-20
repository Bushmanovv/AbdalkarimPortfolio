"use client";

import { useEffect, useRef, useState } from "react";

import type { WallpaperEngineProps } from "./Wallpaper";

/**
 * ASCII SCENE — the KARIM.OS wallpaper.
 *
 * Each of the four workspaces has its own hand-made animated scene from
 * ascii.rest (https://github.com/bas3line/ascii, MIT, © 2026 bas3line). A
 * scene is a function of time that returns a 200×100 grid of dot characters
 * with a palette colour for each cell. Licence:
 * public/THIRD_PARTY_NOTICES.txt. Nothing is fetched from ascii.rest: the
 * scenes are modules in the bundle, each loaded (~5 KB gzip) the first time
 * its workspace is shown.
 *
 * Drawing: drawn as-is, the scene's grid only fills a screen with ~9 px
 * cells. Instead the scene is re-rendered as classic ASCII art on a finer
 * character grid (CELL, 4×7 px on sharp screens) that covers the whole screen:
 *  1. each frame becomes a 200×100 colour image (a cell's colour weighted by
 *     how much its dot inks), lightly blurred so the scene's own dithering
 *     doesn't turn into noise;
 *  2. every screen cell samples that image: its brightness picks a character
 *     from RAMP, its colour inks the character — flat per cell, so the
 *     result stays crisp and blocky, like pixel art;
 *  3. the characters live in a mask canvas, redrawn only where a character
 *     changed; each frame draws the per-cell colours (nearest-neighbour)
 *     and keeps them only where the mask has ink.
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
/** Character cell, CSS px: small on sharp (2×) screens, a little larger on
 *  1× screens, where 4-pixel glyphs would smear into hatching. */
const CELL = { sharp: [4, 7], plain: [5, 9] } as const;
/** Characters from dark to bright. */
const RAMP = " .:;!+*o%#@";
/** Brightness below which a cell stays empty, and the scale from brightness
 *  to the character ramp: dark sky stays dark, light reaches "@". */
const DARK = 0.06;
const CONTRAST = 1.5;
/** Colour lift for the characters (a glyph inks only part of its cell). */
const GAIN = 1.7;
/** How much of its cell each of the scene's dot characters inks. */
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

  // Load this workspace's scene (and the page's fonts), after the first paint.
  useEffect(() => {
    let live = true;
    Promise.all([SCENES[index].load(), document.fonts?.ready]).then(
      ([piece]) => {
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
    const raw = new Float32Array(cols * rows * 3);
    const img = new Float32Array(cols * rows * 3);

    // 1. The scene's frame as a small, lightly blurred colour image.
    const sample = (t: number) => {
      const text = frame(t, { color: cell });
      for (let k = 0, x = 0, y = 0; k < text.length; k++) {
        const ch = text[k];
        if (ch === "\n") {
          x = 0;
          y++;
          continue;
        }
        const i = y * cols + x;
        const ink = INK[ch] ?? 0.66;
        const c = colors[cell[i]] ?? bg;
        raw[i * 3] = bg[0] + (c[0] - bg[0]) * ink;
        raw[i * 3 + 1] = bg[1] + (c[1] - bg[1]) * ink;
        raw[i * 3 + 2] = bg[2] + (c[2] - bg[2]) * ink;
        x++;
      }
      for (let y = 0; y < rows; y++) {
        const y0 = Math.max(0, y - 1);
        const y2 = Math.min(rows - 1, y + 1);
        for (let x = 0; x < cols; x++) {
          const x0 = Math.max(0, x - 1);
          const x2 = Math.min(cols - 1, x + 1);
          for (let c = 0; c < 3; c++) {
            const v = (r: number, q: number) => raw[(r * cols + q) * 3 + c];
            img[(y * cols + x) * 3 + c] =
              (v(y0, x0) + 2 * v(y0, x) + v(y0, x2) + 2 * v(y, x0) + 4 * v(y, x) + 2 * v(y, x2) + v(y2, x0) + 2 * v(y2, x) + v(y2, x2)) / 16;
          }
        }
      }
    };

    // Screen grid, glyph atlas, mask and per-cell colours: rebuilt on resize.
    let gw = 0, gh = 0, cw = 1, chh = 1;
    let sx0 = 0, sy0 = 0, sxs = 1, sys = 1; // screen cell → scene coordinates
    let chars = new Int8Array(0);
    const atlas = document.createElement("canvas");
    const mask = document.createElement("canvas");
    const tint = document.createElement("canvas");
    const actx = atlas.getContext("2d");
    const mctx = mask.getContext("2d");
    const tctx = tint.getContext("2d");
    if (!actx || !mctx || !tctx) return;
    let tintData = tctx.createImageData(1, 1);

    const host = canvas.parentElement ?? canvas;
    const size = () => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DEVICE_PX / Math.max(w, 1));
      const [cellW, cellH] = dpr >= 1.5 ? CELL.sharp : CELL.plain;
      cw = Math.max(2, Math.round(cellW * dpr));
      chh = Math.max(3, Math.round(cellH * dpr));
      gw = Math.ceil((w * dpr) / cw);
      gh = Math.ceil((h * dpr) / chh);
      canvas.width = mask.width = gw * cw;
      canvas.height = mask.height = gh * chh;
      canvas.style.width = `${(gw * cw) / dpr}px`;
      canvas.style.height = `${(gh * chh) / dpr}px`;
      tint.width = gw;
      tint.height = gh;
      tintData = tctx.createImageData(gw, gh);
      chars = new Int8Array(gw * gh).fill(-1);
      // Glyphs, white, one cell each.
      atlas.width = cw * RAMP.length;
      atlas.height = chh;
      actx.clearRect(0, 0, atlas.width, atlas.height);
      actx.fillStyle = "#fff";
      actx.font = `${Math.round(chh * 0.92)}px ${getComputedStyle(canvas).fontFamily}`;
      actx.textAlign = "center";
      actx.textBaseline = "middle";
      for (let i = 1; i < RAMP.length; i++) actx.fillText(RAMP[i], i * cw + cw / 2, chh / 2);
      mctx.clearRect(0, 0, mask.width, mask.height);
      // The part of the scene that covers the screen, centred on its subject.
      const screen = (gw * cw) / (gh * chh);
      const scene = cols / rows;
      let sw = cols, sh = rows;
      if (screen < scene) sw = rows * screen;
      else sh = cols / screen;
      sx0 = Math.min(cols - sw, Math.max(0, cols * SCENES[at].focus - sw / 2));
      sy0 = (rows - sh) / 2;
      sxs = sw / gw;
      sys = sh / gh;
    };

    // 2–3. Characters and colours for every screen cell, then composite.
    const draw = () => {
      const px = tintData.data;
      for (let y = 0; y < gh; y++) {
        // Bilinear: with several characters to each scene cell, edges and
        // gradients come out smooth instead of in scene-cell steps.
        const fy = Math.min(rows - 1.001, Math.max(0, sy0 + (y + 0.5) * sys - 0.5));
        const y0 = Math.floor(fy), wy = fy - y0;
        for (let x = 0; x < gw; x++) {
          const fx = Math.min(cols - 1.001, Math.max(0, sx0 + (x + 0.5) * sxs - 0.5));
          const x0 = Math.floor(fx), wx = fx - x0;
          const a = (y0 * cols + x0) * 3, bq = a + 3, c2 = a + cols * 3, d = c2 + 3;
          const mix = (k: number) =>
            (img[a + k] * (1 - wx) + img[bq + k] * wx) * (1 - wy) + (img[c2 + k] * (1 - wx) + img[d + k] * wx) * wy;
          const r = mix(0), g = mix(1), b = mix(2);
          const lum = (0.2126 * (r - bg[0]) + 0.7152 * (g - bg[1]) + 0.0722 * (b - bg[2])) / 255;
          const ci = lum < DARK ? 0 : Math.min(RAMP.length - 1, Math.round(Math.min(1, lum * CONTRAST) * (RAMP.length - 1)));
          const i = y * gw + x;
          if (chars[i] !== ci) {
            chars[i] = ci;
            mctx.clearRect(x * cw, y * chh, cw, chh);
            if (ci > 0) mctx.drawImage(atlas, ci * cw, 0, cw, chh, x * cw, y * chh, cw, chh);
          }
          const o = i * 4;
          px[o] = Math.min(255, bg[0] + (r - bg[0]) * GAIN);
          px[o + 1] = Math.min(255, bg[1] + (g - bg[1]) * GAIN);
          px[o + 2] = Math.min(255, bg[2] + (b - bg[2]) * GAIN);
          px[o + 3] = 255;
        }
      }
      tctx.putImageData(tintData, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(tint, 0, 0, gw, gh, 0, 0, gw * cw, gh * chh);
      ctx.globalCompositeOperation = "destination-in";
      ctx.drawImage(mask, 0, 0);
      ctx.globalCompositeOperation = "source-over";
    };

    host.style.background = ground;
    size();
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let t = reduced ? still : 3;
    sample(t);
    draw();
    const ro = new ResizeObserver(() => {
      size();
      draw();
    });
    ro.observe(host);
    if (resting || reduced) return () => ro.disconnect();

    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = now - last;
      if (dt < 1000 / FPS - 2) return;
      last = now;
      t += (Math.min(dt, 100) / 1000) * SPEED;
      sample(t);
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
    <div className="absolute inset-0 overflow-hidden" style={{ background: "#05080f" }}>
      <canvas
        ref={canvasRef}
        className="absolute left-0 top-0 transition-opacity duration-500"
        style={{ opacity: loaded?.index === index ? 1 : 0 }}
      />
    </div>
  );
}
