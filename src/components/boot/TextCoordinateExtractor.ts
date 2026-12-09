/**
 * Reads real on-screen character geometry from the DOM.
 *
 * Uses DOM Ranges over the existing text nodes rather than wrapping characters
 * in spans, so measuring never changes layout. Every rect is in CSS pixels in
 * viewport coordinates — the same space the overlay canvas draws in — and
 * already reflects the real font, size, weight, letter-spacing, line-height
 * and responsive layout, because it is the browser's own layout result.
 *
 * Call only after `document.fonts.ready`, or the rects belong to the
 * fallback font.
 */

export interface MeasuredChar {
  ch: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Alphabetic baseline, for redrawing the glyph exactly where it was. */
  baseline: number;
  /** Canvas `font` shorthand matching the computed style. */
  font: string;
  fontSize: number;
  color: string;
  /** "block" = the terminal caret, drawn as a filled cell. */
  kind: "text" | "block";
}

interface StyleInfo {
  font: string;
  fontSize: number;
  color: string;
  ascent: number;
  visible: boolean;
}

let measureCtx: CanvasRenderingContext2D | null = null;
function ctx2d(): CanvasRenderingContext2D | null {
  if (!measureCtx) measureCtx = document.createElement("canvas").getContext("2d");
  return measureCtx;
}

function isTransparent(color: string): boolean {
  return color === "transparent" || /rgba?\([^)]*,\s*0\s*\)$/.test(color) || /\/\s*0\s*\)$/.test(color);
}

/** Effective visibility: walks up to `root`, multiplying opacity. */
function visibleWithin(el: Element, root: Element): boolean {
  let node: Element | null = el;
  while (node) {
    const cs = getComputedStyle(node);
    if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) < 0.05) {
      return false;
    }
    if (node === root) break;
    node = node.parentElement;
  }
  return true;
}

/** Intersects `r` with every overflow-clipping ancestor up to `root`. */
function clipRect(el: Element, root: Element, r: DOMRect): DOMRect | null {
  let x0 = r.left;
  let y0 = r.top;
  let x1 = r.right;
  let y1 = r.bottom;
  let node: Element | null = el;
  while (node) {
    const cs = getComputedStyle(node);
    if (cs.overflowX !== "visible" || cs.overflowY !== "visible") {
      const c = node.getBoundingClientRect();
      x0 = Math.max(x0, c.left);
      y0 = Math.max(y0, c.top);
      x1 = Math.min(x1, c.right);
      y1 = Math.min(y1, c.bottom);
    }
    if (node === root) break;
    node = node.parentElement;
  }
  if (x1 - x0 < 1 || y1 - y0 < 1) return null;
  return new DOMRect(x0, y0, x1 - x0, y1 - y0);
}

function styleFor(el: Element, root: Element, cache: Map<Element, StyleInfo>): StyleInfo {
  const hit = cache.get(el);
  if (hit) return hit;
  const cs = getComputedStyle(el);
  const fontSize = parseFloat(cs.fontSize) || 13;
  const font = `${cs.fontStyle} ${cs.fontWeight} ${fontSize}px ${cs.fontFamily}`;
  let ascent = fontSize * 0.8;
  const c = ctx2d();
  if (c) {
    c.font = font;
    const m = c.measureText("Mg");
    if (m.fontBoundingBoxAscent) ascent = m.fontBoundingBoxAscent;
  }
  const info: StyleInfo = {
    font,
    fontSize,
    color: cs.color,
    ascent,
    visible: !isTransparent(cs.color) && visibleWithin(el, root),
  };
  cache.set(el, info);
  return info;
}

export interface MeasureOptions {
  /** Only keep characters intersecting the viewport. */
  viewportOnly?: boolean;
  /** Drop characters whose ancestors clip them away (hover-swap labels). */
  respectClipping?: boolean;
}

/** Every visible, non-whitespace character under `root`, in document order. */
export function measureChars(root: Element, opts: MeasureOptions = {}): MeasuredChar[] {
  const out: MeasuredChar[] = [];
  const cache = new Map<Element, StyleInfo>();
  const range = document.createRange();
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.nodeValue ?? "";
    const parent = node.parentElement;
    if (!parent || !text.trim()) continue;
    const st = styleFor(parent, root, cache);
    if (!st.visible) continue;

    let offset = 0;
    for (const ch of text) {
      const len = ch.length;
      if (ch.trim()) {
        range.setStart(node, offset);
        range.setEnd(node, offset + len);
        // A character split across a line wrap has two rects; the last one is
        // where it is drawn.
        const rects = range.getClientRects();
        let r = rects.length ? rects[rects.length - 1] : range.getBoundingClientRect();
        if (opts.respectClipping) {
          const clipped = clipRect(parent, root, r);
          // Partially clipped glyphs (hover labels peeking in) are dropped.
          if (!clipped || clipped.width < r.width * 0.9 || clipped.height < r.height * 0.9) {
            offset += len;
            continue;
          }
          r = clipped;
        }
        const onScreen = r.right > 0 && r.bottom > 0 && r.left < vw && r.top < vh;
        if (r.width >= 2 && r.height >= 2 && (!opts.viewportOnly || onScreen)) {
          out.push({
            ch,
            x: r.left,
            y: r.top,
            w: r.width,
            h: r.height,
            baseline: r.top + st.ascent,
            font: st.font,
            fontSize: st.fontSize,
            color: st.color,
            kind: "text",
          });
        }
      }
      offset += len;
    }
  }
  range.detach?.();
  return out;
}

/** The terminal caret(s) — drawn by CSS, not text, so measured as boxes. */
export function measureCarets(root: Element): MeasuredChar[] {
  const out: MeasuredChar[] = [];
  root.querySelectorAll(".caret").forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;
    const cs = getComputedStyle(el);
    out.push({
      ch: "█",
      x: r.left,
      y: r.top,
      w: r.width,
      h: r.height,
      baseline: r.bottom,
      font: `${cs.fontWeight} ${parseFloat(cs.fontSize) || 13}px ${cs.fontFamily}`,
      fontSize: parseFloat(cs.fontSize) || 13,
      color: cs.backgroundColor,
      kind: "block",
    });
  });
  return out;
}

export interface StrokePoint {
  x: number;
  y: number;
  /** Index into the chars array the point belongs to. */
  char: number;
}

/**
 * Rasterises large type into a sparse grid of points lying on the actual
 * letter strokes, so particles can assemble into the real glyph shapes.
 * One offscreen canvas, drawn once, discarded.
 */
export function sampleStrokes(chars: MeasuredChar[], stepFraction: number): StrokePoint[] {
  if (!chars.length) return [];
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const c of chars) {
    x0 = Math.min(x0, c.x);
    y0 = Math.min(y0, c.y);
    x1 = Math.max(x1, c.x + c.w);
    y1 = Math.max(y1, c.y + c.h);
  }
  const w = Math.ceil(x1 - x0) + 2;
  const h = Math.ceil(y1 - y0) + 2;
  if (w <= 2 || h <= 2 || w * h > 4_000_000) return [];

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (!g) return [];
  g.fillStyle = "#fff";
  g.textBaseline = "alphabetic";
  for (const c of chars) {
    g.font = c.font;
    g.fillText(c.ch, c.x - x0, c.baseline - y0);
  }
  const data = g.getImageData(0, 0, w, h).data;

  const points: StrokePoint[] = [];
  for (let ci = 0; ci < chars.length; ci += 1) {
    const c = chars[ci];
    const step = Math.max(3, c.fontSize * stepFraction);
    // Offset alternate rows by half a step: a staggered grid reads less
    // mechanical than a square one.
    let row = 0;
    for (let y = c.y + step / 2; y < c.y + c.h; y += step, row += 1) {
      const shift = row % 2 ? step / 2 : 0;
      for (let x = c.x + step / 4 + shift; x < c.x + c.w; x += step) {
        const px = Math.round(x - x0);
        const py = Math.round(y - y0);
        if (px < 0 || py < 0 || px >= w || py >= h) continue;
        if (data[(py * w + px) * 4 + 3] > 110) points.push({ x, y, char: ci });
      }
    }
  }
  canvas.width = 0;
  canvas.height = 0;
  return points;
}
