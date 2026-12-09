/**
 * Destination geometry for reconstruction, read from the landing page that is
 * already mounted (and covered) beneath the overlay.
 *
 * Produces, on the cinematic clock:
 *  - points: where digits land — letter strokes for the name, one digit per
 *            character elsewhere, and a dotted run along interface borders.
 *            Grouped by region, in reading order, so a ribbon segment can be
 *            laid down onto a contiguous run of text.
 *  - erase:  rectangles of the opaque backdrop to open, and when. This is
 *            what actually reveals the page, exactly where digits resolve.
 *  - lines:  interface boundaries traced by a short directional line draw.
 */

import type { BootConfig } from "./boot-transition.config";
import { measureChars, sampleStrokes, type MeasuredChar } from "./TextCoordinateExtractor";

export interface TargetPoint {
  x: number;
  y: number;
  /** Digit em-size when settled. */
  size: number;
  /** Cinematic-clock ms at which this point resolves into the real page. */
  revealAt: number;
  region: number;
}

export interface EraseRect {
  x: number;
  y: number;
  w: number;
  h: number;
  revealAt: number;
  duration: number;
}

export interface EdgeLine {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  startAt: number;
  duration: number;
}

export interface TargetRegion {
  id: string;
  /** Index range into `points`. */
  from: number;
  to: number;
  cx: number;
  cy: number;
}

export interface LandingTargets {
  points: TargetPoint[];
  regions: TargetRegion[];
  erase: EraseRect[];
  lines: EdgeLine[];
  tailStart: number;
  tailDuration: number;
}

/** Reading order: top-to-bottom by line, then left-to-right. */
function readingRank(chars: MeasuredChar[]): number[] {
  const idx = chars.map((_, i) => i);
  idx.sort((a, b) => {
    const ca = chars[a];
    const cb = chars[b];
    if (Math.abs(ca.y - cb.y) > Math.min(ca.h, cb.h) * 0.5) return ca.y - cb.y;
    return ca.x - cb.x;
  });
  const rank = new Array<number>(chars.length);
  idx.forEach((ci, r) => (rank[ci] = r));
  return rank;
}

function onScreen(r: DOMRect, vw: number, vh: number): boolean {
  return r.width >= 2 && r.height >= 2 && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw;
}

export function buildLandingTargets(config: BootConfig, strokeStep: number): LandingTargets {
  const { reveal, timeline } = config;
  const revealStart = timeline.revealStart;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const points: TargetPoint[] = [];
  const regions: TargetRegion[] = [];
  const erase: EraseRect[] = [];
  const lines: EdgeLine[] = [];

  reveal.regions.forEach((region, ri) => {
    // A region may span several elements (the prompt and the degree line);
    // they share one clock and one left-to-right sweep.
    const els = Array.from(document.querySelectorAll(region.selector)).filter((el) =>
      onScreen(el.getBoundingClientRect(), vw, vh),
    );
    if (!els.length) return;

    const regionStart = revealStart + region.delay;
    const chars = els.flatMap((el) => measureChars(el, { viewportOnly: true, respectClipping: true }));
    const rank = readingRank(chars);
    const n = Math.max(1, chars.length - 1);
    const charReveal = chars.map((_, i) => regionStart + (rank[i] / n) * region.spread);

    const from = points.length;
    const local: (TargetPoint & { order: number })[] = [];
    if (region.mode === "strokes") {
      for (const p of sampleStrokes(chars, strokeStep)) {
        const c = chars[p.char];
        local.push({
          x: p.x,
          y: p.y,
          size: Math.max(5, c.fontSize * strokeStep * 1.3),
          revealAt: charReveal[p.char],
          region: ri,
          order: rank[p.char] * 10000 + p.y * 10 + p.x / 1000,
        });
      }
    } else {
      chars.forEach((c, i) => {
        local.push({
          x: c.x + c.w / 2,
          y: c.y + c.h / 2,
          size: c.fontSize,
          revealAt: charReveal[i],
          region: ri,
          order: rank[i],
        });
      });
    }
    // Reading order, so a ribbon segment lays down as a contiguous run.
    local.sort((a, b) => a.order - b.order);
    let sx = 0;
    let sy = 0;
    for (const p of local) {
      points.push({ x: p.x, y: p.y, size: p.size, revealAt: p.revealAt, region: p.region });
      sx += p.x;
      sy += p.y;
    }
    if (local.length) {
      regions.push({ id: region.id, from, to: points.length, cx: sx / local.length, cy: sy / local.length });
    }

    // Open the backdrop over each character as its digit resolves…
    chars.forEach((c, i) => {
      erase.push({ x: c.x - 1, y: c.y - 1, w: c.w + 2, h: c.h + 2, revealAt: charReveal[i], duration: reveal.charMs });
    });
    // …then each element's own box (borders, button fills, panel surfaces).
    for (const el of els) {
      const b = el.getBoundingClientRect();
      const x0 = Math.max(0, b.left);
      const y0 = Math.max(0, b.top);
      erase.push({
        x: x0,
        y: y0,
        w: Math.min(vw, b.right) - x0,
        h: Math.min(vh, b.bottom) - y0,
        revealAt: regionStart + region.spread * 0.85,
        duration: reveal.boxMs,
      });
    }
  });

  // Interface boundaries: a short directional line draw, with digits that
  // arrive along it first.
  for (const e of reveal.edges) {
    const el = document.querySelector(e.selector);
    if (!el) continue;
    const b = el.getBoundingClientRect();
    if (!onScreen(b, vw, vh)) continue;
    const x0 = Math.max(0, b.left);
    const x1 = Math.min(vw, b.right);
    const y0 = Math.max(0, b.top);
    const y1 = Math.min(vh, b.bottom);
    let line: EdgeLine;
    if (e.edge === "bottom") line = { x0, y0: y1 - 0.5, x1, y1: y1 - 0.5, startAt: 0, duration: 0 };
    else if (e.edge === "top") line = { x0, y0: y0 + 0.5, x1, y1: y0 + 0.5, startAt: 0, duration: 0 };
    else if (e.edge === "right") line = { x0: x1 - 0.5, y0, x1: x1 - 0.5, y1, startAt: 0, duration: 0 };
    else line = { x0: x0 + 0.5, y0, x1: x0 + 0.5, y1, startAt: 0, duration: 0 };
    line.startAt = revealStart + e.delay;
    line.duration = config.reconstruction.edgeLineMs;
    lines.push(line);

    const len = Math.hypot(line.x1 - line.x0, line.y1 - line.y0);
    const step = 16;
    const from = points.length;
    for (let d = step / 2; d < len; d += step) {
      const f = d / len;
      points.push({
        x: line.x0 + (line.x1 - line.x0) * f,
        y: line.y0 + (line.y1 - line.y0) * f,
        size: 8,
        // Each digit resolves as the line passes it.
        revealAt: line.startAt + f * line.duration,
        region: -1,
      });
    }
    if (points.length > from) {
      regions.push({ id: `edge:${e.edge}`, from, to: points.length, cx: (line.x0 + line.x1) / 2, cy: (line.y0 + line.y1) / 2 });
    }
  }

  return {
    points,
    regions,
    erase,
    lines,
    tailStart: revealStart + reveal.tailStart,
    tailDuration: reveal.tailDuration,
  };
}
