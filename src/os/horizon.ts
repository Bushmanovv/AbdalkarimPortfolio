/**
 * DIGITAL HORIZON — terrain model (pure, DOM-free, deterministic)
 * ===============================================================
 *
 * The KARIM.OS wallpaper is a mountain landscape rendered in characters. This
 * module computes it; `components/os/wallpaper/DigitalHorizon.tsx` only draws it.
 *
 * Model
 *  - An infinite height field: ridged multifractal noise (sharp crests, soft
 *    valleys) shaped by a large-scale envelope into distinct ranges, with a
 *    valley carved along the camera's path so the foreground stays low and the
 *    peaks rise on either side and in the distance.
 *  - Rendered per screen column by marching a ray away from the camera at
 *    fixed depths (front to back, nearest wins — the classic height-field
 *    "voxel" renderer), directly at character resolution.
 *  - Each depth sample is shaded from its slope (light from the upper left),
 *    altitude, and distance (exponential fog: far ranges are darker and, with
 *    fewer noise octaves, less detailed). Crests that rise over nearer terrain
 *    get a slight highlight, which is what makes the silhouettes read.
 *  - Fractional cell coverage is accumulated, so a ridge moving through a
 *    character cell dims and brightens smoothly instead of popping.
 *
 * Motion is continuous in time: the camera drifts slowly forward along the
 * valley, the fine octaves' domain slides gently (contours evolve while the
 * ranges keep their identity), and nothing ever loops or resets.
 *
 * Everything is a pure function of (seed, time, grid, camera offsets), so the
 * same inputs always produce the same frame — testable, and flicker-free when
 * time stands still.
 */

/* ── noise ───────────────────────────────────────────────────────────────── */

export type Noise2D = (x: number, y: number) => number;

/** Small deterministic PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const F2 = 0.5 * (Math.sqrt(3) - 1);
const G2 = (3 - Math.sqrt(3)) / 6;
const GRAD = [
  [1, 1], [-1, 1], [1, -1], [-1, -1],
  [1, 0], [-1, 0], [0, 1], [0, -1],
];

/** Seeded 2D simplex noise, output in roughly [-1, 1]. */
export function createNoise2D(seed: number): Noise2D {
  const random = rng(seed);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const t = p[i];
    p[i] = p[j];
    p[j] = t;
  }
  const perm = new Uint8Array(512);
  const gx = new Float32Array(512);
  const gy = new Float32Array(512);
  for (let i = 0; i < 512; i++) {
    perm[i] = p[i & 255];
    const g = GRAD[perm[i] & 7];
    gx[i] = g[0];
    gy[i] = g[1];
  }

  return (x: number, y: number) => {
    const s = (x + y) * F2;
    const i = Math.floor(x + s);
    const j = Math.floor(y + s);
    const t = (i + j) * G2;
    const x0 = x - (i - t);
    const y0 = y - (j - t);
    const i1 = x0 > y0 ? 1 : 0;
    const j1 = 1 - i1;
    const x1 = x0 - i1 + G2;
    const y1 = y0 - j1 + G2;
    const x2 = x0 - 1 + 2 * G2;
    const y2 = y0 - 1 + 2 * G2;
    const ii = i & 255;
    const jj = j & 255;
    let n = 0;
    let t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 > 0) {
      const g = ii + perm[jj];
      t0 *= t0;
      n += t0 * t0 * (gx[g] * x0 + gy[g] * y0);
    }
    let t1 = 0.5 - x1 * x1 - y1 * y1;
    if (t1 > 0) {
      const g = ii + i1 + perm[jj + j1];
      t1 *= t1;
      n += t1 * t1 * (gx[g] * x1 + gy[g] * y1);
    }
    let t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t2 > 0) {
      const g = ii + 1 + perm[jj + 1];
      t2 *= t2;
      n += t2 * t2 * (gx[g] * x2 + gy[g] * y2);
    }
    return 70 * n;
  };
}

/* ── tunables ────────────────────────────────────────────────────────────── */

export const HORIZON = {
  /** Wavelength of each layer's ridged field, world units: broad enough
   *  for believable slopes (roughly 30–45°), with finer octaves on top. */
  hillsWave: 150,
  midWave: 260,
  farWave: 340,
  /** Wavelength of the envelope that decides which far massifs are tall. */
  envelope: 700,
  /** Peak heights of the three terrain layers, world units. */
  hills: 26,
  midPeak: 96,
  farPeak: 300,
  /**
   * Depth bands of the layers (camera-relative, world units). The midground
   * range rises over [midIn…midCrest], falls away behind midOut; the distant
   * ranges rise from farIn. Between them the ground drops back to low hills,
   * which is what separates the layers.
   */
  midIn: 100,
  midCrest: 230,
  midOut: 360,
  farIn: 400,
  farCrest: 700,
  /** Depth of the soft dip in the midground range around the view's centre
   *  line (0 = none), so the distant peaks show through it. */
  gap: 0.45,
  /** Camera height above the valley floor. */
  camHeight: 30,
  /** Screen row of the horizon, as a fraction of the height (from the top). */
  horizon: 0.5,
  /** Horizontal field of view, radians. */
  fov: 1.2,
  /** Depth range and step growth of the march. */
  zNear: 2,
  zFar: 1500,
  stepGrowth: 1.035,
  /** Layer brightness, foreground → distant, and the blend between them. */
  layerLum: [0.95, 0.55, 0.3] as const,
  blend: 50,
  /** Camera drift, world units per second, and contour evolution rate. */
  forwardSpeed: 1.6,
  evolve: 0.003,
} as const;

/** Light direction (toward the light): low, from the upper left, in front. */
const LIGHT = (() => {
  const v = [-0.86, 0.5, -0.14];
  const n = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / n, v[1] / n, v[2] / n] as const;
})();
const AMBIENT = 0.22;

/** Camera x on its path at world z — a slow, wide meander. */
export function pathX(z: number): number {
  return 70 * Math.sin(z / 380) + 28 * Math.sin(z / 157 + 1.3);
}

const smooth = (e0: number, e1: number, v: number) => {
  const t = v <= e0 ? 0 : v >= e1 ? 1 : (v - e0) / (e1 - e0);
  return t * t * (3 - 2 * t);
};

/** Ridged multifractal noise, 0…1: sharp crests, soft valleys. The base
 *  octave is fixed in place (ranges keep their identity); finer octaves slide
 *  slowly with time, so contours evolve. */
export function ridged(
  noise: Noise2D,
  x: number,
  z: number,
  t: number,
  octaves: number,
  wavelength: number,
  offset = 0,
): number {
  const evo = t * HORIZON.evolve;
  let freq = 1 / wavelength;
  x += offset * 1031.3;
  z -= offset * 577.9;
  let amp = 0.5;
  let weight = 1;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    const drift = i === 0 ? 0 : evo * (1 + i * 0.35);
    const n = noise(x * freq + i * 19.17 + drift, z * freq - i * 7.31 - drift * 0.6);
    let r = 1 - Math.abs(n);
    r *= r;
    r *= weight;
    weight = r * 1.8;
    if (weight > 1) weight = 1;
    sum += r * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
    if (i === 1) ridgedCoarse = shapeRidge(sum / norm);
  }
  if (octaves < 2) ridgedCoarse = shapeRidge(sum / norm);
  return shapeRidge(sum / norm);
}

/** Stretches a ridged sum to use the full 0…1 range, with a soft shoulder
 *  instead of a clamp at the top, so summits stay pointed. */
function shapeRidge(raw: number): number {
  const v = (raw - 0.05) * 1.3;
  return v <= 0 ? 0 : v < 0.8 ? v : 1 - 0.2 * Math.exp(-(v - 0.8) / 0.2);
}

/**
 * Side outputs of the last `ridged` / `heightWith` call: the same value from
 * the first two octaves only. The renderer lights the terrain from these —
 * the big forms decide which face of a mountain is lit and which is in
 * shadow; the fine octaves only add texture and silhouette detail.
 */
let ridgedCoarse = 0;
let heightCoarse = 0;

/** Depth-only part of each layer's weight (camera-relative depth). */
function depthWeights(depth: number): [hills: number, mid: number, far: number] {
  const H = HORIZON;
  const mid = smooth(H.midIn, H.midCrest, depth) * (1 - smooth(H.midCrest + 30, H.midOut, depth));
  // Foreground hills stay below the camera close by, so they never block
  // the sky, and give way to the ranges behind them.
  // A rolling floor remains everywhere, so no stretch of ground is flat.
  const hills = (0.35 + 0.65 * smooth(4, 60, depth)) * (1 - 0.7 * smooth(H.midCrest, H.farIn, depth));
  return [hills, mid, smooth(H.farIn, H.farCrest, depth)];
}

/** Across-the-view part of the weights, from `across` = |u| / tan(fov/2)
 *  (0 on the centre line, 1 at the screen edge). The midground range opens a
 *  gap around the centre so the distant peaks show through it; the hills are
 *  low in the middle and frame the view at the sides. */
function acrossWeights(across: number): [hills: number, mid: number] {
  const g = HORIZON.gap;
  return [0.35 + 0.65 * smooth(0.15, 0.9, across), 1 - g + g * smooth(0.02, 0.75, across)];
}

/** Upper bound of the terrain height at a depth (for occlusion culling). */
export function maxHeightAt(depth: number): number {
  const [hills, mid, far] = depthWeights(depth);
  const H = HORIZON;
  return H.hills * hills + H.midPeak * mid + H.farPeak * far;
}

/** r^1.25 without Math.pow. */
const pow125 = (r: number) => r * Math.sqrt(Math.sqrt(r));

/** Height from already-resolved layer weights (the renderer's fast path). */
function heightWith(
  noise: Noise2D,
  x: number,
  z: number,
  t: number,
  octaves: number,
  wHills: number,
  wMid: number,
  wFar: number,
  nearHills: boolean,
): number {
  const H = HORIZON;
  let h = 0;
  let hc = 0;
  if (wHills > 0) {
    const r = ridged(noise, x, z, t, nearHills ? octaves : 3, H.hillsWave, 0);
    h += H.hills * wHills * r;
    hc += H.hills * wHills * ridgedCoarse;
  }
  // The ranges *emerge* with their weight rather than being scaled by it: at
  // a band's edge only the highest crests rise out of the ground, deeper in
  // the band the whole range stands. Every face is then a slope of the
  // terrain itself, never a wall made by the band.
  if (wMid > 0) {
    const r = ridged(noise, x, z, t, octaves < 4 ? octaves : 4, H.midWave, 1);
    const m = r - (1 - wMid);
    if (m > 0) h += H.midPeak * pow125(m);
    const mc = ridgedCoarse - (1 - wMid);
    if (mc > 0) hc += H.midPeak * pow125(mc);
  }
  if (wFar > 0) {
    const env = 0.5 + 0.5 * noise(x / H.envelope + 31.7, z / H.envelope - 12.9);
    const floor = 1 - wFar * (0.55 + 0.45 * env);
    const m = ridged(noise, x, z, t, octaves, H.farWave, 2) - floor;
    if (m > 0) h += H.farPeak * m * Math.sqrt(m); // m^1.5: pointed summits
    const mc = ridgedCoarse - floor;
    if (mc > 0) hc += H.farPeak * mc * Math.sqrt(mc);
  }
  heightCoarse = hc;
  return h;
}

/**
 * Terrain height at world (x, z) seen at camera-relative `depth` and
 * `lateral` offset, time t (seconds), with `octaves` of detail. Range
 * 0…maxHeightAt(depth). Each layer has its own ridged field; the depth bands
 * decide which layers apply, so the view always composes as foreground
 * hills, a midground range and the distant massifs, while the ground itself
 * moves past at the right parallax for its distance.
 */
export function heightAt(
  noise: Noise2D,
  x: number,
  z: number,
  depth: number,
  lateral: number,
  t: number,
  octaves: number,
): number {
  const [dh, dm, df] = depthWeights(depth);
  const [ah, am] = acrossWeights(Math.abs(lateral) / (Math.max(1, depth) * Math.tan(HORIZON.fov / 2)));
  return heightWith(noise, x, z, t, octaves, dh * ah, dm * am, df, depth < HORIZON.midIn);
}

/** Layer brightness at depth z: foreground, midground, distant ranges. */
export function layerAt(z: number): number {
  const [fg, mg, bg] = HORIZON.layerLum;
  const b = HORIZON.blend / 2;
  const a = smooth(HORIZON.midIn - b, HORIZON.midIn + b, z);
  const c = smooth(HORIZON.farIn - b, HORIZON.farIn + b, z);
  const l = fg + (mg - fg) * a + (bg - mg) * c;
  // The far layer fades gently into the haze toward the end of the march.
  return c > 0 ? l * (1 - 0.4 * smooth(HORIZON.farCrest, HORIZON.zFar, z)) : l;
}

/* ── camera ──────────────────────────────────────────────────────────────── */

export interface Camera {
  x: number;
  z: number;
  h: number;
  /** Small yaw, radians (parallax). */
  yaw: number;
}

/** Where the camera is at time t, given a parallax offset in [-1, 1]². */
export function cameraAt(t: number, parallaxX = 0, parallaxY = 0): Camera {
  const z = 400 + t * HORIZON.forwardSpeed;
  return {
    x: pathX(z) + parallaxX * 6,
    z,
    h: HORIZON.camHeight + parallaxY * 2.5,
    yaw: Math.atan2(pathX(z + 60) - pathX(z), 60) * 0.6 + parallaxX * 0.025,
  };
}

/* ── frame ───────────────────────────────────────────────────────────────── */

export interface Grid {
  cols: number;
  rows: number;
  /** Character cell aspect, height / width (≈ 1.7 for a monospace cell). */
  cellAspect: number;
}

/** Depth samples shared by every column. */
export function depthSteps(): Float32Array {
  const out: number[] = [];
  let z = HORIZON.zNear;
  let dz = 0.5;
  while (z < HORIZON.zFar) {
    out.push(z);
    z += dz;
    dz *= HORIZON.stepGrowth;
  }
  return Float32Array.from(out);
}

/** Fewer octaves with distance: far ranges are less detailed (and cheaper). */
export function octavesAt(z: number): number {
  return z < 50 ? 5 : z < 330 ? 4 : 3;
}

export interface FrameBuffers {
  /** Per-cell luminance, 0…1. Length cols × rows. */
  lum: Float32Array;
  /** Per-cell terrain coverage, 0…1 (0 = sky). */
  cov: Float32Array;
  /** Per-cell depth of the nearest surface drawn there (0 = none). */
  depth: Float32Array;
  /** Scratch copy of `lum` for the smoothing pass. */
  tmp: Float32Array;
  /** Per depth step, precomputed once: layer weights, height bound, layer
   *  brightness and octave count. */
  prof: {
    hills: Float32Array;
    mid: Float32Array;
    far: Float32Array;
    maxH: Float32Array;
    lum: Float32Array;
    oct: Uint8Array;
  };
  /** Height of the previous column at each depth step (scratch). */
  prevCol: Float32Array;
}

function depthProfile(steps: Float32Array): FrameBuffers["prof"] {
  const n = steps.length;
  const prof = {
    hills: new Float32Array(n),
    mid: new Float32Array(n),
    far: new Float32Array(n),
    maxH: new Float32Array(n),
    lum: new Float32Array(n),
    oct: new Uint8Array(n),
  };
  for (let s = 0; s < n; s++) {
    const z = steps[s];
    const [h, m, f] = depthWeights(z);
    prof.hills[s] = h;
    prof.mid[s] = m;
    prof.far[s] = f;
    prof.maxH[s] = maxHeightAt(z);
    prof.lum[s] = layerAt(z);
    prof.oct[s] = octavesAt(z);
  }
  return prof;
}

export function createBuffers(grid: Grid, steps: Float32Array): FrameBuffers {
  const n = grid.cols * grid.rows;
  return {
    lum: new Float32Array(n),
    cov: new Float32Array(n),
    depth: new Float32Array(n),
    tmp: new Float32Array(n),
    prevCol: new Float32Array(steps.length),
    prof: depthProfile(steps),
  };
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const clampS = (v: number, m: number) => (v < -m ? -m : v > m ? m : v);

/**
 * Renders one frame into `buf.lum` / `buf.cov`. `t` in seconds.
 * Returns the number of height samples taken (for profiling).
 */
export function renderFrame(
  noise: Noise2D,
  grid: Grid,
  steps: Float32Array,
  buf: FrameBuffers,
  t: number,
  cam: Camera,
): number {
  const { cols, rows, cellAspect } = grid;
  const { lum, cov, depth, prevCol, prof } = buf;
  lum.fill(0);
  cov.fill(0);
  depth.fill(0);

  const tanHalf = Math.tan(HORIZON.fov / 2);
  const focalCols = cols / (2 * tanHalf);
  const focalRows = focalCols / cellAspect;
  const horizonRow = rows * HORIZON.horizon;
  const fwdX = Math.sin(cam.yaw);
  const fwdZ = Math.cos(cam.yaw);
  const rightX = fwdZ;
  const rightZ = -fwdX;
  const lateralPerCol = (2 * tanHalf) / cols; // world units per column, per unit depth
  const mistT = t * 0.02;
  const [Lx, Ly, Lz] = LIGHT;
  let samples = 0;

  // Occlusion culling. `peakTop[s]` is where the tallest terrain possible at
  // step s would reach; `hiddenFrom[s]` is the highest of those from s on —
  // once the buffer is above it, nothing further can show.
  const peakTop = new Float32Array(steps.length);
  const hiddenFrom = new Float32Array(steps.length);
  for (let s = 0; s < steps.length; s++) {
    peakTop[s] = horizonRow + ((cam.h - prof.maxH[s]) / steps[s]) * focalRows;
  }
  for (let s = steps.length - 1, m = Infinity; s >= 0; s--) {
    m = Math.min(m, peakTop[s]);
    hiddenFrom[s] = m;
  }

  for (let c = 0; c < cols; c++) {
    const u = ((c + 0.5) / cols - 0.5) * 2 * tanHalf;
    const [aHills, aMid] = acrossWeights(Math.abs(u) / tanHalf);
    let ybuf = rows; // lowest row still uncovered, fractional
    let prevH = -1;
    let lastDrawn = -2;
    let prevShade = 0;
    let s = 0;

    for (; s < steps.length; s++) {
      if (hiddenFrom[s] >= ybuf) break; // fully occluded from here on
      if (peakTop[s] >= ybuf) {
        prevCol[s] = Number.NaN;
        prevH = -1;
        continue;
      }
      const z = steps[s];
      const wx = cam.x + (fwdX + rightX * u) * z;
      const wz = cam.z + (fwdZ + rightZ * u) * z;
      const h = heightWith(
        noise, wx, wz, t, prof.oct[s],
        prof.hills[s] * aHills, prof.mid[s] * aMid, prof.far[s], z < HORIZON.midIn,
      );
      const hc = heightCoarse;
      samples++;

      const top = horizonRow + ((cam.h - h) / z) * focalRows;
      if (top < ybuf) {
        // Surface normal from the lateral slope (across columns) and the
        // slope along the ray; Lambert against a light from the upper left,
        // so every slope has a lit and a shadowed side.
        const left = prevCol[s];
        const dhdx = c > 0 && left === left ? clampS((hc - left) / (lateralPerCol * z), 3) : 0;
        const dz = z - steps[s > 0 ? s - 1 : 0];
        const dhdz = prevH >= 0 && dz > 0 ? clampS((hc - prevH) / dz, 3) : 0;
        const inv = 1 / Math.sqrt(dhdx * dhdx + 1 + dhdz * dhdz);
        const lambert = Math.max(0, (-dhdx * Lx + Ly - dhdz * Lz) * inv);
        const maxH = prof.maxH[s];
        const alt = 0.74 + 0.26 * (h / maxH);
        let base = (AMBIENT + (1 - AMBIENT) * Math.pow(lambert, 1.25)) * alt;
        // Rock strata: a fixed, slightly tilted banding in (x, height). It
        // breaks broad, evenly lit slopes into texture and, being tied to the
        // ground, moves with it — it never shimmers.
        base *= 0.82 + 0.18 * (0.5 + 0.5 * noise(wx / 26 + wz / 90, h / 5.5));

        // Aerial perspective: beyond the foreground, the lower slopes of each
        // range sink into the dark valley haze and only the upper part
        // carries light — the crests stand clear of the layer in front.
        const rel = h / maxH;
        const sink = smooth(HORIZON.midIn * 0.6, HORIZON.midIn * 1.4, z);
        base *= 1 - sink * 0.55 * (1 - smooth(0.04, 0.5, rel));

        // Drifting mist in the low ground: soft, slow, depth-dependent.
        const lowness = 1 - rel / 0.4;
        if (lowness > 0) {
          const m = noise(wx / 150 + mistT, wz / 150 - mistT * 0.6);
          const amount = clamp01((m + 0.1) * 0.8) * lowness * (0.3 + 0.7 * smooth(30, 500, z));
          base += (0.2 - base) * amount * 0.5;
        }

        base = Math.max(0.07, base * prof.lum[s]);
        // A face that spans several rows is shaded as a gradient from this
        // sample (its top) to the one below it, when that one is the same
        // continuous surface — no flat blocks of a single shade.
        const contiguous = lastDrawn === s - 1;
        const span = ybuf - top;
        const startRow = top < 0 ? 0 : top;
        for (let r = Math.floor(startRow); r < ybuf && r < rows; r++) {
          const a = Math.max(r, startRow);
          const b = Math.min(r + 1, ybuf);
          if (b <= a) continue;
          const frac = b - a;
          // A face whose foot is hidden darkens toward the bottom instead.
          const p = span > 1 ? ((a + b) / 2 - top) / span : 0;
          const shade = contiguous ? base + (prevShade - base) * p : base * (1 - 0.3 * p);
          const i = r * cols + c;
          lum[i] += shade * frac;
          cov[i] += frac;
          if (depth[i] === 0) depth[i] = z;
        }
        ybuf = top;
        lastDrawn = s;
        prevShade = base;
      }
      prevCol[s] = hc;
      prevH = hc;
      if (ybuf <= 0) break;
    }
    // Steps this column never sampled have no height; mark them so the next
    // column does not read a stale value as a slope.
    if (s < steps.length && ybuf <= 0) s++;
    for (; s < steps.length; s++) prevCol[s] = Number.NaN;
  }

  // Soften column-to-column shading noise within a surface (neighbours at a
  // similar depth only, so silhouettes stay sharp): a steep face seen from
  // afar is a handful of samples per column, and without this it reads as
  // vertical streaks.
  const tmp = buf.tmp;
  tmp.set(lum);
  for (let r = 0; r < rows; r++) {
    const row = r * cols;
    for (let c = 1; c < cols - 1; c++) {
      const i = row + c;
      const d = depth[i];
      if (d === 0 || cov[i] < 0.99) continue;
      let sum = 2 * tmp[i];
      let w = 2;
      const dl = depth[i - 1];
      if (cov[i - 1] >= 0.99 && Math.abs(dl - d) < d * 0.12 + 2) {
        sum += tmp[i - 1];
        w++;
      }
      const dr = depth[i + 1];
      if (cov[i + 1] >= 0.99 && Math.abs(dr - d) < d * 0.12 + 2) {
        sum += tmp[i + 1];
        w++;
      }
      lum[i] = sum / w;
    }
  }

  // Ridgelines: a terrain cell whose upper neighbour is sky or a clearly
  // farther surface is a silhouette edge. Each layer's crest is drawn as a
  // continuous bright line (brightness by layer, so nearer crests are
  // stronger), with a softer second row beneath it. This is what makes the
  // peaks and the separate ranges read at a glance.
  for (let r = rows - 1; r >= 1; r--) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (cov[i] < 0.5) continue;
      const up = i - cols;
      const d = depth[i];
      if (cov[up] < 0.35 || depth[up] > d * 1.3 + 12) {
        const layer = layerAt(d);
        const l = lum[i] / cov[i];
        lum[i] = Math.min(1, Math.max(l * 1.3, 0.22 + 0.5 * layer)) * cov[i];
        const below = i + cols;
        if (r + 1 < rows && cov[below] > 0.99 && Math.abs(depth[below] - d) < d * 0.15 + 4) {
          lum[below] = Math.min(1, Math.max(lum[below] * 1.15, 0.18 + 0.35 * layer));
        }
      }
    }
  }
  return samples;
}

/** Cheap integer hash → [0, 1). */
function hash2(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The sky: a faint, fixed star field and slowly drifting haze near the
 *  horizon, only where the sky shows through. Adds to `lum`. */
export function addHaze(noise: Noise2D, grid: Grid, buf: FrameBuffers, t: number): void {
  const { cols, rows } = grid;
  const horizonRow = rows * HORIZON.horizon;
  // Stars: deterministic per cell, steady (no twinkle, no flicker), thinning
  // toward the horizon.
  const starRows = Math.min(rows, Math.floor(horizonRow * 0.9));
  for (let r = 0; r < starRows; r++) {
    const density = 0.02 * (1 - r / starRows);
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (buf.cov[i] > 0.02) continue;
      const v = hash2(c, r);
      if (v < density) buf.lum[i] += 0.05 + 0.08 * (v / density);
    }
  }
  const r0 = Math.max(0, Math.floor(horizonRow - rows * 0.2));
  const r1 = Math.min(rows, Math.ceil(horizonRow + rows * 0.04));
  for (let r = r0; r < r1; r++) {
    const band = 1 - Math.abs(r - (horizonRow - rows * 0.05)) / (rows * 0.16);
    if (band <= 0) continue;
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const sky = 1 - buf.cov[i];
      if (sky <= 0.02) continue;
      const m = noise(c * 0.03 + t * 0.016, r * 0.2 - t * 0.004);
      const mist = m > 0.05 ? (m - 0.05) * 0.2 : 0;
      buf.lum[i] += mist * band * sky;
    }
  }
}

/* ── glyph mapping ───────────────────────────────────────────────────────── */

/** Density ramp, dim → bright (index 0 = empty). */
export const HORIZON_RAMP = " .,-~=+*o#%@";

/** Luminance levels. More levels = smaller steps = calmer transitions. */
export const HORIZON_LEVELS = 24;

/** Muted emerald on charcoal: level 0 (invisible) → brightest foreground.
 *  Capped below the UI's term-green so windows always dominate. */
export function levelColor(level: number): string {
  const f = level / (HORIZON_LEVELS - 1);
  const r = Math.round(18 + (72 - 18) * Math.pow(f, 1.2));
  const g = Math.round(42 + (200 - 42) * Math.pow(f, 0.95));
  const b = Math.round(34 + (130 - 34) * Math.pow(f, 1.05));
  return `rgb(${r},${g},${b})`;
}

/** Level for a luminance, 0 = draw nothing. */
export function levelFor(l: number): number {
  if (!(l > 0.035)) return 0;
  // A gentle lift of the mid-tones: shadowed slopes stay readable.
  const v = Math.min(1, Math.pow(l, 0.9));
  return Math.max(1, Math.min(HORIZON_LEVELS - 1, Math.round(v * (HORIZON_LEVELS - 1))));
}

/** Ramp glyph for a level. */
export function glyphFor(level: number): number {
  if (level <= 0) return 0;
  // Glyph density rises faster than colour, so even dim surfaces are drawn
  // as solid texture; colour carries most of the light and shade.
  const f = Math.pow(level / (HORIZON_LEVELS - 1), 0.8);
  return Math.max(1, Math.min(HORIZON_RAMP.length - 1, Math.round(f * (HORIZON_RAMP.length - 1))));
}
