/**
 * Destination geometry for the reorganisation stage, read from the landing
 * page that is already mounted (and covered) beneath the overlay.
 *
 * Produces three things on the cinematic clock:
 *  - points:  exact positions particles assemble into (letter strokes for the
 *             name, one digit per character elsewhere)
 *  - areas:   region boxes that surplus particles dissolve into
 *  - erase:   rectangles of the opaque backdrop to open, and when — this is
 *             what actually reveals the page, character by character
 */

import {
  revealOrder,
  revealTail,
  type RevealRegionConfig,
} from "./boot-transition.config";
import { measureChars, sampleStrokes, type MeasuredChar } from "./TextCoordinateExtractor";

export interface TargetPoint {
  x: number;
  y: number;
  /** Digit em-size when settled. */
  size: number;
  /** Cinematic-clock ms at which this point resolves into the real page. */
  revealAt: number;
  region: number;
  angle: number;
}

export interface TargetArea {
  x: number;
  y: number;
  w: number;
  h: number;
  weight: number;
  revealAt: number;
}

export interface EraseRect {
  x: number;
  y: number;
  w: number;
  h: number;
  revealAt: number;
  duration: number;
}

export interface LandingTargets {
  points: TargetPoint[];
  areas: TargetArea[];
  erase: EraseRect[];
  /** Everything else fades in over [tailStart, tailStart + tailDuration]. */
  tailStart: number;
  tailDuration: number;
}

const CHAR_REVEAL_MS = 170;
const BOX_REVEAL_MS = 220;

/** Reading order: top-to-bottom by line, then left-to-right. */
function readingOrder(chars: MeasuredChar[]): number[] {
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

export function buildLandingTargets(
  revealStart: number,
  strokeStep: number,
  regions: readonly RevealRegionConfig[] = revealOrder,
): LandingTargets {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const cx = vw / 2;
  const cy = vh / 2;

  const points: TargetPoint[] = [];
  const areas: TargetArea[] = [];
  const erase: EraseRect[] = [];

  regions.forEach((region, ri) => {
    // A region may span several elements (e.g. the prompt and the degree
    // line); they share one clock and one left-to-right sweep.
    const els = Array.from(document.querySelectorAll(region.selector)).filter((el) => {
      const b = el.getBoundingClientRect();
      // Off-screen or display:none (the sidebar on mobile) — nothing to build.
      return b.width >= 2 && b.height >= 2 && b.bottom > 0 && b.top < vh && b.right > 0 && b.left < vw;
    });
    if (!els.length) return;

    const regionStart = revealStart + region.delay;
    const chars = els.flatMap((el) => measureChars(el, { viewportOnly: true, respectClipping: true }));
    const rank = readingOrder(chars);
    const n = Math.max(1, chars.length - 1);
    const charReveal = chars.map((_, i) => regionStart + (rank[i] / n) * region.spread);

    if (region.mode === "strokes") {
      for (const p of sampleStrokes(chars, strokeStep)) {
        const c = chars[p.char];
        points.push({
          x: p.x,
          y: p.y,
          size: Math.max(5, c.fontSize * strokeStep * 1.35),
          revealAt: charReveal[p.char],
          region: ri,
          angle: Math.atan2(p.y - cy, p.x - cx),
        });
      }
    } else {
      chars.forEach((c, i) => {
        const x = c.x + c.w / 2;
        const y = c.y + c.h / 2;
        points.push({
          x,
          y,
          size: c.fontSize,
          revealAt: charReveal[i],
          region: ri,
          angle: Math.atan2(y - cy, x - cx),
        });
      });
    }

    // Open the backdrop over each character as its digit resolves…
    chars.forEach((c, i) => {
      erase.push({
        x: c.x - 1,
        y: c.y - 1,
        w: c.w + 2,
        h: c.h + 2,
        revealAt: charReveal[i],
        duration: CHAR_REVEAL_MS,
      });
    });

    // …then each element's own box (borders, button fills, panel surfaces).
    for (const el of els) {
      const box = el.getBoundingClientRect();
      const x0 = Math.max(0, box.left);
      const y0 = Math.max(0, box.top);
      const x1 = Math.min(vw, box.right);
      const y1 = Math.min(vh, box.bottom);
      erase.push({
        x: x0,
        y: y0,
        w: x1 - x0,
        h: y1 - y0,
        revealAt: regionStart + region.spread * 0.8,
        duration: BOX_REVEAL_MS,
      });
      areas.push({
        x: x0,
        y: y0,
        w: x1 - x0,
        h: y1 - y0,
        weight: region.weight / els.length,
        revealAt: regionStart + region.spread * 0.5,
      });
    }
  });

  points.sort((a, b) => a.angle - b.angle);

  return {
    points,
    areas,
    erase,
    tailStart: revealStart + revealTail.start,
    tailDuration: revealTail.duration,
  };
}
