/**
 * DIGITAL HORIZON — render worker.
 *
 * Runs the terrain model and the glyph blit off the main thread, into an
 * OffscreenCanvas, and hands each finished frame back as an ImageBitmap (a
 * transfer, not a copy). The main thread then only draws one bitmap per
 * frame, so the wallpaper never competes with the desktop for input or
 * layout time.
 *
 * Protocol (main → worker):
 *   { type: "size",  grid, width, height, cellPxW, cellPxH, atlas }  — atlas
 *     is an ImageBitmap built on the main thread (where the page font is)
 *   { type: "frame", id, t, px, py }
 * Replies (worker → main):
 *   { type: "frame", id, bitmap, computeMs, totalMs }
 *   { type: "skip",  id }   — not sized yet
 */
import { blitFrame } from "./horizon-draw";
import {
  addHaze,
  cameraAt,
  createBuffers,
  createNoise2D,
  depthSteps,
  renderFrame,
  type FrameBuffers,
  type Grid,
} from "./horizon";

const SEED = 0x4b41_5249; // "KARI" — must match the main thread's fallback

const noise = createNoise2D(SEED);
const steps = depthSteps();

let grid: Grid | null = null;
let buf: FrameBuffers | null = null;
let canvas: OffscreenCanvas | null = null;
let ctx: OffscreenCanvasRenderingContext2D | null = null;
let atlas: ImageBitmap | null = null;
let cellPxW = 1;
let cellPxH = 1;

type Msg =
  | {
      type: "size";
      grid: Grid;
      width: number;
      height: number;
      cellPxW: number;
      cellPxH: number;
      atlas: ImageBitmap;
    }
  | { type: "frame"; id: number; t: number; px: number; py: number };

self.onmessage = (e: MessageEvent<Msg>) => {
  const m = e.data;
  if (m.type === "size") {
    grid = m.grid;
    buf = createBuffers(grid, steps);
    canvas = new OffscreenCanvas(m.width, m.height);
    ctx = canvas.getContext("2d", { alpha: true });
    atlas?.close();
    atlas = m.atlas;
    cellPxW = m.cellPxW;
    cellPxH = m.cellPxH;
    return;
  }
  if (m.type === "frame") {
    if (!grid || !buf || !canvas || !ctx || !atlas) {
      self.postMessage({ type: "skip", id: m.id });
      return;
    }
    const start = performance.now();
    renderFrame(noise, grid, steps, buf, m.t, cameraAt(m.t, m.px, m.py));
    addHaze(noise, grid, buf, m.t);
    const computeMs = performance.now() - start;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    blitFrame(ctx, atlas, buf.lum, grid, cellPxW, cellPxH);
    const bitmap = canvas.transferToImageBitmap();
    const totalMs = performance.now() - start;
    (self as unknown as Worker).postMessage({ type: "frame", id: m.id, bitmap, computeMs, totalMs }, [bitmap]);
  }
};
