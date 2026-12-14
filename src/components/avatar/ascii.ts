/**
 * Pure, DOM-free pieces of the ASCII avatar pipeline.
 *
 * Kept separate from the renderer so the luminance → glyph mapping, which is
 * what decides whether a face stays recognisable, can be unit-tested and stays
 * deterministic: the same frame always produces the same glyphs, so nothing
 * flickers while the model is still.
 */

/** Density ramp, darkest → brightest. Index 0 (space) is never used on the
 *  model itself, so the silhouette survives even in the deepest shadow. */
export const RAMP = " .:-=+il1tfxo02LCG8B#%@";

/** Monochrome terminal-green shades, dim → bright. Brightness carries the
 *  same tone as the glyph, so density and colour reinforce each other. */
export const SHADES = [
  "#0f4a2a",
  "#145c35",
  "#186b3e",
  "#1d7c48",
  "#228d52",
  "#279f5c",
  "#2cb266",
  "#31c470",
  "#36d87b",
  "#39eb84",
  "#5cff9c",
  "#94ffbc",
] as const;

/** Alpha (0–255) below which a sample is treated as background. */
export const COVERAGE_MIN = 96;

export const clamp = (v: number, lo: number, hi: number) =>
  v < lo ? lo : v > hi ? hi : v;

/** Rec. 709 luma of sRGB-encoded bytes, 0–1. */
export function luma(r: number, g: number, b: number): number {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

export interface ToneParams {
  /** Unsharp-mask strength on the luma grid; lifts eyes, brows, beard edge. */
  sharpen: number;
  /** Gamma applied after normalisation; < 1 opens up the shadows. */
  gamma: number;
  /**
   * Optional window (grid cells, end-exclusive) whose tones set the
   * normalisation. In portrait mode this is the face, so the shirt and suit
   * don't use up the glyph range the eyes, brows and beard need.
   */
  focus?: { x0: number; y0: number; x1: number; y1: number };
  /** Calibrated tone → (glyph, shade) table from `buildToneLut`. Without it,
   *  glyph and shade indices are spread linearly over the tone. */
  lut?: ToneLut;
}

export interface ToneLut {
  glyph: Int8Array;   // 256 entries, RAMP indices ≥ 1
  shade: Uint8Array;  // 256 entries, SHADES indices
}

/**
 * Calibrated luminance mapping. At a few device pixels per cell, glyphs from
 * the density ramp do not get evenly darker or brighter ("L", "C" and "0"
 * carry almost the same ink), and mixing glyphs of similar ink but different
 * shape reads as noise rather than tone. So:
 *   1. order the ramp's glyphs by their measured ink (at this size "-" has
 *      less ink than ":", "L" less than "i"), dropping near-duplicates, so
 *      tone rises steadily from glyph to glyph;
 *   2. step through that list evenly by coverage;
 *   3. let the shade of green carry tone in parallel.
 * `coverage[g]` is the mean ink of RAMP[g] at the cell size in use (0–1).
 */
export function buildToneLut(coverage: number[], shadeCount: number, minStep = 0.008): ToneLut {
  const order = coverage
    .map((c, g) => [c, g] as const)
    .filter(([c, g]) => g > 0 && c > 0)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const keep: number[] = [];
  for (const [c, g] of order) {
    if (!keep.length || c >= coverage[keep[keep.length - 1]] + minStep) keep.push(g);
  }
  if (!keep.length) keep.push(1);
  const c0 = coverage[keep[0]], c1 = coverage[keep[keep.length - 1]];
  const glyph = new Int8Array(256);
  const shade = new Uint8Array(256);
  let j = 0;
  for (let k = 0; k < 256; k++) {
    const t = k / 255;
    const target = c0 + t * (c1 - c0);
    while (j + 1 < keep.length && Math.abs(coverage[keep[j + 1]] - target) <= Math.abs(coverage[keep[j]] - target)) j++;
    glyph[k] = keep[j];
    shade[k] = Math.round(t * (shadeCount - 1));
  }
  return { glyph, shade };
}

/**
 * Converts an RGBA sample grid (cols × rows, top row first) into glyph and
 * shade indices. Background cells get glyph −1.
 *
 * Steps: luma → local contrast (3×3 unsharp mask over model cells only) →
 * percentile normalisation over the model, or over `focus` (2nd–98th) →
 * gamma → ramp.
 */
export function toGlyphs(
  rgba: Uint8ClampedArray,
  cols: number,
  rows: number,
  params: ToneParams,
  outGlyph: Int8Array,
  outShade: Uint8Array,
  scratch: Float32Array,
): void {
  const n = cols * rows;
  const L = scratch.subarray(0, n);

  for (let i = 0; i < n; i++) {
    L[i] = rgba[i * 4 + 3] >= COVERAGE_MIN
      ? luma(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2])
      : -1;
  }

  // Local contrast + histogram in one pass.
  const hist = new Uint32Array(256);
  const E = scratch.subarray(n, 2 * n);
  let count = 0;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      const v = L[i];
      if (v < 0) { E[i] = -1; continue; }
      let sum = 0, k = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= rows) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= cols) continue;
          const w = L[yy * cols + xx];
          if (w >= 0) { sum += w; k++; }
        }
      }
      const e = clamp(v + params.sharpen * (v - sum / k), 0, 1);
      E[i] = e;
      const f = params.focus;
      if (!f || (x >= f.x0 && x < f.x1 && y >= f.y0 && y < f.y1)) {
        hist[Math.round(e * 255)]++;
        count++;
      }
    }
  }

  let lo = 0, hi = 1;
  if (count > 0) {
    const loTarget = count * 0.02, hiTarget = count * 0.98;
    let acc = 0, loBin = 0, hiBin = 255;
    for (let b = 0; b < 256; b++) {
      acc += hist[b];
      if (acc <= loTarget) loBin = b;
      if (acc < hiTarget) hiBin = b + 1;
    }
    lo = loBin / 255;
    hi = Math.max(lo + 0.08, hiBin / 255); // flat images keep their contrast
  }

  const last = RAMP.length - 1;
  const shadeLast = SHADES.length - 1;
  const lut = params.lut;
  for (let i = 0; i < n; i++) {
    const e = E[i];
    if (e < 0) { outGlyph[i] = -1; continue; }
    const t = Math.pow(clamp((e - lo) / (hi - lo), 0, 1), params.gamma);
    if (lut) {
      const k = Math.round(t * 255);
      outGlyph[i] = lut.glyph[k];
      outShade[i] = lut.shade[k];
    } else {
      outGlyph[i] = 1 + Math.round(t * (last - 1));
      outShade[i] = Math.round(t * shadeLast);
    }
  }
}

/**
 * Radians of yaw per pixel of horizontal drag, chosen so the surface point
 * under the cursor moves with it: a body of radius `radius` (model units),
 * shown in a frame `frameHeight` units tall on `viewportPx` CSS pixels.
 */
export function yawPerPixel(radius: number, frameHeight: number, viewportPx: number): number {
  const radiusPx = Math.max(24, (radius / frameHeight) * viewportPx);
  return 1 / radiusPx;
}

export const PITCH_LIMIT = 0.35;

/** Shortest-path angle normalisation into (−π, π]. */
export function wrapAngle(a: number): number {
  const t = Math.PI * 2;
  const r = ((a % t) + t) % t;
  return r > Math.PI ? r - t : r;
}
