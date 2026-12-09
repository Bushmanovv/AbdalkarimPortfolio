/**
 * Canvas 2D engine for the boot cinematic — ribbons of binary, not particles.
 *
 * MODEL
 *   Every loading line becomes a ribbon. A ribbon owns a precomputed path
 *   (screen-space samples at a uniform world arc step) whose first segment
 *   runs exactly along its source line, then curves away through a shared
 *   flow field toward a goal beyond a viewport edge. A ribbon's digits sit on
 *   a lattice — lanes across, fixed pitch along — and all of them advance by
 *   the ribbon's single tape offset `T`, so spacing is exact and neighbours
 *   move together. The tape is fed at its source from the line's own UTF-8
 *   bitstream. Further ribbons branch from existing ones at fixed junctions,
 *   each on a depth layer, projected with perspective.
 *
 *   Reconstruction lifts contiguous ribbon segments, along momentum-
 *   preserving cubic Béziers, onto contiguous runs of landing-page text.
 *
 * DETERMINISM
 *   Fixed 120 Hz simulation steps from a seeded PRNG. `seek(t)` rebuilds and
 *   fast-forwards, so the tuning panel can scrub the timeline exactly.
 *
 * PERFORMANCE
 *   Struct-of-arrays typed storage, no per-frame allocation, positions are
 *   evaluated analytically from (T, offset, lane). Digits are pre-rendered
 *   sprites at integer pixel sizes drawn 1:1 (crisp, no scaling). An overlap
 *   grid caps how many digits stack in one cell.
 */

import type { BootConfig, LayerConfig, QualityProfile } from "./boot-transition.config";
import { createRng, utf8Bits } from "./encoding";
import type { LandingTargets } from "./landing-targets";
import {
  clamp01,
  easeInOutCubic,
  easeOutCubic,
  phaseAt,
  progress,
  smoothstep,
  type BootPhase,
} from "./phases";
import type { MeasuredChar } from "./TextCoordinateExtractor";

/* particle states */
const FREE = 0;
const PENDING = 1; // still the terminal character; drawn as text
const RIBBON = 2;
const FLIGHT = 3; // travelling onto the landing page
const DRAIN = 4; // not needed for reconstruction; fading out along its ribbon

/* tones */
const T_MUTED = 0;
const T_DEEP = 1;
const T_ACCENT = 2;
const T_PALE = 3;

const STEP_MS = 1000 / 120;
const TAU = Math.PI * 2;
const MIN_SPRITE = 3;
const MAX_SPRITE = 40;

export interface EngineStats {
  frames: number;
  frameMs: number[];
  peakParticles: number;
  shed: boolean;
  dpr: number;
  quality: string;
  streams: number;
}

export interface EngineOptions {
  back: HTMLCanvasElement;
  front: HTMLCanvasElement;
  source: MeasuredChar[];
  targets: LandingTargets;
  config: BootConfig;
  quality: QualityProfile;
  qualityName: string;
  seed: number;
  /** Mono font family + weight of the terminal, for the digit sprites. */
  fontFamily: string;
  fontWeight: string;
  /** Tuning mode: stop on the last frame instead of completing. */
  hold?: boolean;
  onFirstFrame: () => void;
  onPhase: (phase: BootPhase) => void;
  onComplete: () => void;
  onError: (error: unknown) => void;
}

interface Glyph {
  ch: string;
  x: number;
  y: number;
  w: number;
  h: number;
  baseline: number;
  font: string;
  size: number;
  block: boolean;
  rgb: [number, number, number];
  bits: ("0" | "1")[];
  encodeAt: number;
  stream: number;
}

interface Stream {
  main: boolean;
  layer: number;
  /* path: screen-space samples at a uniform world arc step */
  n: number;
  px: Float32Array;
  py: Float32Array;
  sc: Float32Array;
  tx: Float32Array;
  ty: Float32Array;
  step: number;
  /* tape */
  started: boolean;
  releaseAt: number;
  T: number;
  v: number;
  speed: number;
  accelMs: number;
  /** Largest initial offset (the line's length) — where the head is. */
  headOff: number;
  parent: number;
  junctionS: number;
  /* lattice */
  lanes: Float32Array;
  emit: Float32Array;
  growMs: number;
  pitch: number;
  fill: number;
  bits: Uint8Array;
  cursor: number;
  /* look */
  size: number;
  opacity: number;
  glowShare: number;
  phase: number;
}

/* ── helpers ─────────────────────────────────────────────────────────────── */

function parseColor(color: string, fallback: [number, number, number]): [number, number, number] {
  const m = color.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  const h = color.match(/^#([0-9a-f]{6})$/i);
  if (h) {
    const v = parseInt(h[1], 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  }
  return fallback;
}

function rgbStr(a: [number, number, number], b: [number, number, number], t: number): string {
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * t)},${Math.round(a[1] + (b[1] - a[1]) * t)},${Math.round(a[2] + (b[2] - a[2]) * t)})`;
}

function angleDiff(a: number, b: number): number {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

/* ── engine ──────────────────────────────────────────────────────────────── */

export class BinaryParticleEngine {
  private o: EngineOptions;
  private cfg: BootConfig;
  private back: CanvasRenderingContext2D;
  private front: CanvasRenderingContext2D;
  private dpr = 1;
  private vw = 0;
  private vh = 0;
  private diag = 1;

  private rng: () => number = Math.random;
  private glyphs: Glyph[] = [];
  private streams: Stream[] = [];
  private fieldPh = [0, 0, 0];
  private fillScale = 1;
  private accent: [number, number, number] = [57, 255, 136];
  private pale: [number, number, number] = [196, 255, 222];
  private tmp: [number, number, number] = [0, 0, 0];

  /* sprites: lazily built, indexed by (size, tone, bit, glow) */
  private sprites: (HTMLCanvasElement | null)[] = [];
  private spriteHalf: Float32Array;

  /* particle store */
  private cap: number;
  private live = 0;
  private st: Uint8Array;
  private bit: Uint8Array;
  private glow: Uint8Array;
  private stream: Int16Array;
  private glyphOf: Int16Array;
  private off: Float32Array;
  private lane: Float32Array;
  private sizeJ: Float32Array;
  private jit: Float32Array;
  private born: Float32Array;
  /* flight */
  private b0x: Float32Array;
  private b0y: Float32Array;
  private c1x: Float32Array;
  private c1y: Float32Array;
  private c2x: Float32Array;
  private c2y: Float32Array;
  private ex: Float32Array;
  private ey: Float32Array;
  private f0: Float32Array;
  private f1: Float32Array;
  private sz0: Float32Array;
  private sz1: Float32Array;
  private a0: Float32Array;
  private revealAt: Float32Array;
  /* per-frame evaluated */
  private qx: Float32Array;
  private qy: Float32Array;
  private qs: Float32Array;
  private qa: Float32Array;
  private qt: Uint8Array;
  private qv: Uint8Array;
  private qlayer: Uint8Array;
  private grid: Uint8Array = new Uint8Array(0);
  private gridW = 0;
  private gridH = 0;

  /* clock */
  private raf = 0;
  private last = 0;
  private acc = 0;
  private t = 0;
  private paused = false;
  private assigned = false;
  private disposed = false;
  private firstFrame = true;
  private phase: BootPhase = "encoding";
  private fpsEma = 60;
  readonly stats: EngineStats;

  constructor(o: EngineOptions) {
    this.o = o;
    this.cfg = o.config;
    const back = o.back.getContext("2d");
    const front = o.front.getContext("2d");
    if (!back || !front) throw new Error("Canvas 2D unavailable");
    this.back = back;
    this.front = front;

    const n = (this.cap = o.quality.maxParticles);
    this.st = new Uint8Array(n);
    this.bit = new Uint8Array(n);
    this.glow = new Uint8Array(n);
    this.stream = new Int16Array(n);
    this.glyphOf = new Int16Array(n);
    this.off = new Float32Array(n);
    this.lane = new Float32Array(n);
    this.sizeJ = new Float32Array(n);
    this.jit = new Float32Array(n);
    this.born = new Float32Array(n);
    this.b0x = new Float32Array(n);
    this.b0y = new Float32Array(n);
    this.c1x = new Float32Array(n);
    this.c1y = new Float32Array(n);
    this.c2x = new Float32Array(n);
    this.c2y = new Float32Array(n);
    this.ex = new Float32Array(n);
    this.ey = new Float32Array(n);
    this.f0 = new Float32Array(n);
    this.f1 = new Float32Array(n);
    this.sz0 = new Float32Array(n);
    this.sz1 = new Float32Array(n);
    this.a0 = new Float32Array(n);
    this.revealAt = new Float32Array(n);
    this.qx = new Float32Array(n);
    this.qy = new Float32Array(n);
    this.qs = new Float32Array(n);
    this.qa = new Float32Array(n);
    this.qt = new Uint8Array(n);
    this.qv = new Uint8Array(n);
    this.qlayer = new Uint8Array(n);
    this.spriteHalf = new Float32Array((MAX_SPRITE + 1) * 4 * 2 * 2);

    this.stats = {
      frames: 0,
      frameMs: [],
      peakParticles: 0,
      shed: false,
      dpr: 1,
      quality: o.qualityName,
      streams: 0,
    };
    this.resize();
    this.reset();
  }

  /* ── public control ────────────────────────────────────────────────────── */

  get time(): number {
    return this.t;
  }
  get currentPhase(): BootPhase {
    return this.phase;
  }
  get fps(): number {
    return this.fpsEma;
  }
  get particleCount(): number {
    let n = 0;
    for (let i = 0; i < this.live; i += 1) if (this.st[i] !== FREE) n += 1;
    return n;
  }
  get isPaused(): boolean {
    return this.paused;
  }
  get config(): BootConfig {
    return this.cfg;
  }

  start(): void {
    this.o.onPhase(this.phase);
    // Warm-up frame: first use of a canvas pays for backing-store allocation,
    // sprite rasterisation and font setup. Pay it while the DOM terminal is
    // still on top and nothing moves; the visible handoff is the next frame.
    this.raf = requestAnimationFrame(() => {
      if (this.disposed) return;
      try {
        this.warmUp();
      } catch (error) {
        this.o.onError(error);
        return;
      }
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    });
  }

  pause(): void {
    this.paused = true;
  }
  resume(): void {
    this.paused = false;
    this.last = performance.now();
  }

  /** Deterministic: rebuild from the seed and fast-forward to `t`. */
  seek(t: number): void {
    const target = Math.max(0, Math.min(t, this.cfg.timeline.complete - 1));
    this.reset();
    while (this.t + STEP_MS <= target) this.step(STEP_MS);
    // Land exactly on the target, not on the step grid below it — otherwise
    // seeking to a phase boundary shows the end of the previous phase.
    if (target - this.t > 0.01) this.step(target - this.t);
    this.front.clearRect(0, 0, this.vw, this.vh);
    this.render(0);
    this.emitPhase();
  }

  /** Apply a new configuration (tuning panel) and keep the current time. */
  reconfigure(config: BootConfig, targets: LandingTargets): void {
    this.cfg = config;
    this.o.config = config;
    this.o.targets = targets;
    this.seek(this.t);
  }

  resize(): void {
    this.vw = window.innerWidth;
    this.vh = window.innerHeight;
    this.diag = Math.hypot(this.vw, this.vh);
    this.dpr = Math.min(window.devicePixelRatio || 1, this.o.quality.maxDpr);
    this.stats.dpr = this.dpr;
    for (const c of [this.o.back, this.o.front]) {
      c.width = Math.round(this.vw * this.dpr);
      c.height = Math.round(this.vh * this.dpr);
    }
    this.back.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.front.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.sizeGrid();
  }

  private sizeGrid(): void {
    const cell = this.cfg.look.overlapCell;
    this.gridW = Math.ceil(this.vw / cell) + 1;
    this.gridH = Math.ceil(this.vh / cell) + 1;
    this.grid = new Uint8Array(this.gridW * this.gridH);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    for (const c of [this.o.back, this.o.front]) {
      c.width = 0;
      c.height = 0;
    }
    for (const s of this.sprites) {
      if (s) {
        s.width = 0;
        s.height = 0;
      }
    }
    this.sprites.length = 0;
    this.glyphs.length = 0;
    this.streams.length = 0;
  }

  /* ── build ─────────────────────────────────────────────────────────────── */

  private scaleAt(z: number): number {
    return Math.exp(this.cfg.layers.perspective * (z - 0.5) * 1.6);
  }

  private fieldAt(x: number, y: number): number {
    const k = (TAU * this.cfg.field.frequency) / this.diag;
    const [a, b, c] = this.fieldPh;
    return Math.sin(x * k + a) * Math.cos(y * k * 0.87 + b) + 0.5 * Math.sin((x * 0.6 - y) * k * 1.9 + c);
  }

  /** A point on a rectangle just outside the viewport, u ∈ [0, 1). */
  private perimeter(u: number): [number, number] {
    const m = 70;
    const w = this.vw + m * 2;
    const h = this.vh + m * 2;
    let d = (((u % 1) + 1) % 1) * 2 * (w + h);
    if (d < w) return [d - m, -m];
    d -= w;
    if (d < h) return [this.vw + m, d - m];
    d -= h;
    if (d < w) return [this.vw + m - d, this.vh + m];
    d -= w;
    return [-m, this.vh + m - d];
  }

  /** Integrates a ribbon path through the shared field. */
  private buildPath(
    sx: number,
    sy: number,
    heading: number,
    z0: number,
    lead: number,
    goalX: number,
    goalY: number,
  ): Pick<Stream, "n" | "px" | "py" | "sc" | "tx" | "ty" | "step"> {
    const { curvature, goalPull } = this.cfg.streams;
    const { strength } = this.cfg.field;
    const zDrift = this.cfg.layers.zDrift;
    const step = 5;
    const maxTurn = (curvature / 100) * step;
    const cx = this.vw / 2;
    const cy = this.vh / 2;
    const s0 = this.scaleAt(z0);
    // World coordinates: the screen point projected back to this depth.
    let x = cx + (sx - cx) / s0;
    let y = cy + (sy - cy) / s0;
    const gx = cx + (goalX - cx) / s0;
    const gy = cy + (goalY - cy) / s0;
    let h = heading;
    const maxN = Math.ceil((this.diag * 4) / step);
    const px = new Float32Array(maxN);
    const py = new Float32Array(maxN);
    const sc = new Float32Array(maxN);
    const margin = 60;
    let n = 0;
    for (let s = 0; n < maxN; s += step) {
      const z = z0 + zDrift * smoothstep(clamp01((s - lead) / this.diag));
      const k = this.scaleAt(z);
      const X = cx + (x - cx) * k;
      const Y = cy + (y - cy) * k;
      px[n] = X;
      py[n] = Y;
      sc[n] = k;
      n += 1;
      if (s > lead && (X < -margin || Y < -margin || X > this.vw + margin || Y > this.vh + margin)) break;
      if (s > lead) {
        const ramp = smoothstep(clamp01((s - lead) / 90));
        const ga = Math.atan2(gy - y, gx - x);
        const target = h + goalPull * angleDiff(ga, h) + strength * 0.6 * this.fieldAt(x, y);
        const turn = Math.max(-maxTurn, Math.min(maxTurn, angleDiff(target, h)));
        h += turn * ramp;
      }
      x += Math.cos(h) * step;
      y += Math.sin(h) * step;
    }
    const tx = new Float32Array(n);
    const ty = new Float32Array(n);
    for (let i = 0; i < n; i += 1) {
      const a = Math.max(0, i - 1);
      const b = Math.min(n - 1, i + 1);
      const dx = px[b] - px[a];
      const dy = py[b] - py[a];
      const l = Math.hypot(dx, dy) || 1;
      tx[i] = dx / l;
      ty[i] = dy / l;
    }
    return { n, px: px.slice(0, n), py: py.slice(0, n), sc: sc.slice(0, n), tx, ty, step };
  }

  private laneOffsets(count: number, gap: number): Float32Array {
    // 0, +1, −1, +2, −2 … so a ribbon widens symmetrically as lanes open.
    const out = new Float32Array(count);
    for (let k = 0; k < count; k += 1) {
      const r = Math.ceil(k / 2);
      out[k] = (k % 2 ? r : -r) * gap;
    }
    return out;
  }

  /** Rebuilds everything from the seed. Called on start, seek and
   *  reconfigure — all three must produce the same scene for the same t. */
  private reset(): void {
    const cfg = this.cfg;
    const q = this.o.quality;
    this.rng = createRng(this.o.seed);
    this.fieldPh = [this.rng() * TAU, this.rng() * TAU, this.rng() * TAU];
    this.accent = parseColor(cfg.look.accent, [57, 255, 136]);
    this.pale = parseColor(cfg.look.pale, [196, 255, 222]);
    this.t = 0;
    this.acc = 0;
    this.assigned = false;
    this.phase = "encoding";
    this.st.fill(FREE);
    this.live = 0;
    this.glyphs = [];
    this.streams = [];
    this.fillScale = 1;
    // Colours or glow may have changed (tuning panel).
    this.sprites.length = 0;
    this.sizeGrid();

    const src = this.o.source;
    const tl = cfg.timeline;
    const enc = cfg.encoding;
    const sc = cfg.streams;

    /* 1. group the terminal characters into lines */
    const rows: MeasuredChar[][] = [];
    for (const c of [...src].sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2) || a.x - b.x)) {
      const row = rows[rows.length - 1];
      const cy = c.y + c.h / 2;
      if (row && Math.abs(row[0].y + row[0].h / 2 - cy) < c.h * 0.5) row.push(c);
      else rows.push([c]);
    }
    rows.forEach((r) => r.sort((a, b) => a.x - b.x));
    let by0 = Infinity;
    let by1 = -Infinity;
    for (const c of src) {
      by0 = Math.min(by0, c.y);
      by1 = Math.max(by1, c.y + c.h);
    }
    const blockCy = (by0 + by1) / 2;
    const blockH = Math.max(1, by1 - by0);

    /* 2. goal slots spread round the perimeter so ribbons reach all edges */
    const branchCount = Math.max(0, Math.round((sc.count - rows.length) * q.density));
    const totalStreams = rows.length + branchCount;
    const slotU: number[] = [];
    const uOff = this.rng();
    for (let k = 0; k < totalStreams; k += 1) slotU.push(uOff + (k + 0.25 + this.rng() * 0.5) / totalStreams);
    const slotUsed = new Uint8Array(totalStreams);
    const pickGoal = (fromX: number, fromY: number, preferred: number): [number, number] => {
      let best = -1;
      let bestScore = -Infinity;
      for (let k = 0; k < totalStreams; k += 1) {
        if (slotUsed[k]) continue;
        const [gx, gy] = this.perimeter(slotU[k]);
        const score = Math.cos(angleDiff(Math.atan2(gy - fromY, gx - fromX), preferred)) + this.rng() * 0.35;
        if (score > bestScore) {
          bestScore = score;
          best = k;
        }
      }
      if (best < 0) return this.perimeter(this.rng());
      slotUsed[best] = 1;
      return this.perimeter(slotU[best]);
    };

    const layerCfgs: LayerConfig[] = [cfg.layers.background, cfg.layers.middle, cfg.layers.foreground];
    const diag = this.diag;

    /* 3. one ribbon per line */
    rows.forEach((row, ri) => {
      const first = row[0];
      const lastC = row[row.length - 1];
      const x0 = first.x;
      const x1 = lastC.x + lastC.w;
      const y = row.reduce((s, c) => s + c.y + c.h / 2, 0) / row.length;
      const right = sc.lineDirection === "right" ? true : sc.lineDirection === "left" ? false : ri % 2 === 0;
      const rowNorm = Math.max(-1, Math.min(1, ((y - blockCy) / blockH) * 2));
      const preferred = right ? rowNorm * 1.05 : Math.PI - rowNorm * 1.05;
      const startX = right ? x0 : x1;
      const [gx, gy] = pickGoal(startX, y, preferred);
      const lineLen = x1 - x0;
      const path = this.buildPath(startX, y, right ? 0 : Math.PI, 0.5, lineLen + 18, gx, gy);

      const fontSize = first.fontSize;
      const advance = fontSize * 0.6;
      const lanes = Math.max(1, Math.round(sc.width * (1 - sc.widthVariation * this.rng())));
      const bits: number[] = [];
      for (const c of row) {
        for (const b of c.kind === "block" ? "11111111" : utf8Bits(c.ch).join("")) bits.push(b === "1" ? 1 : 0);
      }

      // Encoding wave: top line first, crossing each line left → right.
      let encodeEnd = 0;
      const si = this.streams.length;
      for (const c of row) {
        const along = (c.x + c.w / 2 - x0) / Math.max(1, lineLen);
        const encodeAt = tl.encodeStart + ri * enc.lineStagger + along * enc.waveSpread + this.rng() * enc.jitter;
        encodeEnd = Math.max(encodeEnd, encodeAt + enc.duration);
        this.glyphs.push({
          ch: c.ch,
          x: c.x,
          y: c.y,
          w: c.w,
          h: c.h,
          baseline: c.baseline,
          font: c.font,
          size: c.fontSize,
          block: c.kind === "block",
          rgb: parseColor(c.color, [139, 148, 158]),
          bits: c.kind === "block" ? ["1"] : utf8Bits(c.ch),
          encodeAt,
          stream: si,
        });
      }

      const mid = layerCfgs[1];
      this.streams.push({
        main: true,
        layer: 1,
        ...path,
        started: false,
        releaseAt: Math.max(tl.detachStart + ri * sc.lineStagger, encodeEnd + 20),
        T: 0,
        v: 0,
        speed: sc.speed * diag * mid.speed * (0.9 + this.rng() * 0.2),
        accelMs: sc.accelMs,
        headOff: lineLen,
        parent: -1,
        junctionS: 0,
        lanes: this.laneOffsets(lanes, fontSize * sc.laneGap),
        emit: new Float32Array(lanes).map((_, k) => (k % 2) * advance * sc.spacing * 0.5),
        growMs: sc.widthGrowMs,
        pitch: advance * sc.spacing,
        fill: sc.releaseRate * mid.density,
        bits: Uint8Array.from(bits),
        cursor: 0,
        size: fontSize * mid.size,
        opacity: mid.opacity,
        glowShare: mid.glowShare,
        phase: this.rng() * TAU,
      });
    });

    /* 4. branches */
    const shares = layerCfgs.map((l) => Math.max(0, l.share));
    const shareSum = shares.reduce((a, b) => a + b, 0) || 1;
    const baseSize = q.digitSize;
    for (let b = 0; b < branchCount; b += 1) {
      const pool = this.streams.length;
      const parentIdx = this.rng() < 0.7 ? Math.floor(this.rng() * rows.length) : Math.floor(this.rng() * pool);
      const parent = this.streams[parentIdx];
      if (!parent || parent.n < 8) continue;
      let j = 0;
      for (let tries = 0; tries < 8; tries += 1) {
        const [a, c] = sc.junctionRange;
        j = Math.floor(parent.n * (a + (c - a) * this.rng()));
        const X = parent.px[j];
        const Y = parent.py[j];
        if (X > 10 && Y > 10 && X < this.vw - 10 && Y < this.vh - 10) break;
      }
      j = Math.max(1, Math.min(parent.n - 2, j));
      let r = this.rng() * shareSum;
      let layer = 0;
      while (layer < 2 && r > shares[layer]) {
        r -= shares[layer];
        layer += 1;
      }
      const L = layerCfgs[layer];
      const z0 = Math.max(0, Math.min(1, L.z + (this.rng() - 0.5) * 0.12));
      const X = parent.px[j];
      const Y = parent.py[j];
      const pa = Math.atan2(parent.ty[j], parent.tx[j]);
      const [amin, amax] = sc.branchAngle;
      const heading = pa + (this.rng() < 0.5 ? -1 : 1) * (amin + (amax - amin) * this.rng());
      const [gx, gy] = pickGoal(X, Y, heading);
      const path = this.buildPath(X, Y, heading, z0, 0, gx, gy);
      const size = baseSize * L.size;
      const lanes = Math.max(
        1,
        Math.round(sc.width * L.density * q.density * (1 - sc.widthVariation * this.rng()) * (0.6 + this.rng() * 0.6)),
      );
      const advance = size * 0.6;
      this.streams.push({
        main: false,
        layer,
        ...path,
        started: false,
        releaseAt: Infinity,
        T: 0,
        v: 0,
        speed: sc.speed * diag * L.speed * (0.85 + this.rng() * 0.3),
        accelMs: sc.accelMs * 0.6,
        headOff: 0,
        parent: parentIdx,
        junctionS: j * parent.step,
        lanes: this.laneOffsets(lanes, size * sc.laneGap),
        emit: new Float32Array(lanes).map((_, k) => (k % 2) * advance * sc.spacing * 0.5),
        growMs: sc.widthGrowMs * 0.8,
        pitch: advance * sc.spacing,
        fill: sc.releaseRate * Math.min(1, L.density),
        bits: parent.bits,
        cursor: Math.floor(this.rng() * parent.bits.length),
        size,
        opacity: L.opacity,
        glowShare: L.glowShare,
        phase: this.rng() * TAU,
      });
    }
    this.stats.streams = this.streams.length;

    /* 5. normalise density to the particle budget — by CONCURRENCY: a digit
     *    lives only as long as it takes to run off the end of its path, and
     *    freed slots are reused, so the budget bounds rate × lifetime, not
     *    the total ever emitted. */
    let expected = this.glyphs.length;
    for (const s of this.streams) {
      const start = s.main ? s.releaseAt : tl.expandStart - 150;
      const feedSecs = Math.max(0, (tl.reorganizeStart - start - s.accelMs * 0.5) / 1000);
      const lifeSecs = (s.n * s.step) / Math.max(1, s.speed);
      expected += (s.speed / s.pitch) * s.lanes.length * s.fill * Math.min(feedSecs, lifeSecs);
    }
    this.fillScale = Math.min(1, (this.cap * 0.9) / Math.max(1, expected));

    /* 6. the terminal characters themselves: one digit each, in place */
    this.glyphs.forEach((g, gi) => {
      if (this.live >= this.cap) return;
      const s = this.streams[g.stream];
      const right = s.tx[0] > 0;
      const cx = g.x + g.w / 2;
      const i = this.live++;
      this.st[i] = PENDING;
      this.stream[i] = g.stream;
      this.glyphOf[i] = gi;
      this.off[i] = right ? cx - s.px[0] : s.px[0] - cx;
      this.lane[i] = 0;
      this.bit[i] = g.bits[0] === "1" ? 1 : 0;
      this.sizeJ[i] = 1;
      this.jit[i] = this.rng() * TAU;
      this.born[i] = -1e6;
      this.glow[i] = 0;
    });
  }

  /* ── simulation ────────────────────────────────────────────────────────── */

  private spawn(si: number, laneIdx: number, offset: number): void {
    let i = this.live;
    if (i >= this.cap) {
      // Reuse a freed slot below the high-water mark.
      i = -1;
      for (let k = 0; k < this.live; k += 1) {
        if (this.st[k] === FREE) {
          i = k;
          break;
        }
      }
      if (i < 0) return;
    } else this.live += 1;
    const s = this.streams[si];
    this.st[i] = RIBBON;
    this.stream[i] = si;
    this.glyphOf[i] = -1;
    this.off[i] = offset;
    this.lane[i] = s.lanes[laneIdx];
    this.bit[i] = s.bits[s.cursor % s.bits.length];
    s.cursor += 1;
    this.sizeJ[i] = 0.92 + this.rng() * 0.16;
    this.jit[i] = this.rng() * TAU;
    this.born[i] = this.t;
    this.glow[i] = this.rng() < s.glowShare ? 1 : 0;
  }

  private step(dt: number): void {
    const cfg = this.cfg;
    const tl = cfg.timeline;
    this.t += dt;
    const t = this.t;
    const feeding = t < tl.reorganizeStart - 30;

    for (let si = 0; si < this.streams.length; si += 1) {
      const s = this.streams[si];
      if (!s.started) {
        if (s.main) {
          if (t >= s.releaseAt) s.started = true;
        } else if (t >= tl.detachStart + 200) {
          const p = this.streams[s.parent];
          if (p.started && p.T + p.headOff >= s.junctionS) {
            s.started = true;
            s.releaseAt = t;
          }
        }
        if (!s.started) continue;
      }
      // Gradual acceleration, then a gentle settle once reconstruction starts.
      const ramp = progress(t, s.releaseAt, s.releaseAt + s.accelMs);
      let v = s.speed * ramp * ramp * (3 - 2 * ramp);
      if (t > tl.reorganizeStart) v *= 1 - 0.45 * smoothstep(progress(t, tl.reorganizeStart, tl.reorganizeEnd));
      s.v = v;
      s.T += (v * dt) / 1000;

      if (!feeding || (s.main && t > s.releaseAt + cfg.streams.lineFeedMs)) continue;
      const active = 1 + Math.floor((s.lanes.length - 1) * smoothstep(progress(t, s.releaseAt, s.releaseAt + s.growMs)));
      const fill = s.fill * this.fillScale;
      for (let k = 0; k < s.lanes.length; k += 1) {
        while (s.T - s.emit[k] >= s.pitch) {
          s.emit[k] += s.pitch;
          if (k < active && this.rng() < fill) this.spawn(si, k, -s.emit[k]);
        }
      }
    }

    // Hand terminal characters over to their ribbons as they start moving;
    // retire digits that have run off the end of their path.
    for (let i = 0; i < this.live; i += 1) {
      const state = this.st[i];
      if (state === FREE) continue;
      if (state === FLIGHT) {
        if (t > this.revealAt[i] + cfg.reveal.charMs + 40) this.st[i] = FREE;
        continue;
      }
      const s = this.streams[this.stream[i]];
      if (state === PENDING) {
        if (s.started) {
          this.bit[i] = this.glyphBit(this.glyphs[this.glyphOf[i]], this.glyphOf[i], t);
          this.st[i] = RIBBON;
          this.born[i] = -1e6;
        }
        continue;
      }
      const idx = (s.T + this.off[i]) / s.step;
      if (idx >= s.n - 1) this.st[i] = FREE;
      else if (state === DRAIN && t > this.born[i] + cfg.reconstruction.drainMs) this.st[i] = FREE;
    }

    if (!this.assigned && t >= tl.reorganizeStart) this.assign();
    while (this.live > 0 && this.st[this.live - 1] === FREE) this.live -= 1;
  }

  /** The bit a terminal character is showing at time t (flicker cadence). */
  private glyphBit(g: Glyph, gi: number, t: number): number {
    const tick = Math.floor((t + gi * 17) / 45);
    return g.bits[tick % g.bits.length] === "1" ? 1 : 0;
  }

  /** Evaluates particle i at time t into the q* scratch arrays. */
  private evaluate(i: number, t: number): boolean {
    const state = this.st[i];
    const cfg = this.cfg;
    if (state === FLIGHT) {
      const u = easeInOutCubic(progress(t, this.f0[i], this.f1[i]));
      const a = 1 - u;
      const b0 = a * a * a;
      const b1 = 3 * a * a * u;
      const b2 = 3 * a * u * u;
      const b3 = u * u * u;
      this.qx[i] = b0 * this.b0x[i] + b1 * this.c1x[i] + b2 * this.c2x[i] + b3 * this.ex[i];
      this.qy[i] = b0 * this.b0y[i] + b1 * this.c1y[i] + b2 * this.c2y[i] + b3 * this.ey[i];
      this.qs[i] = this.sz0[i] + (this.sz1[i] - this.sz0[i]) * u;
      let alpha = this.a0[i] + (0.95 - this.a0[i]) * u;
      const toReveal = this.revealAt[i] - t;
      if (toReveal <= 0) alpha *= 1 - easeOutCubic(clamp01(-toReveal / cfg.reveal.charMs));
      this.qa[i] = alpha;
      this.qt[i] = u > 0.5 ? T_ACCENT : T_DEEP;
      // Decoding chatter just before the character resolves.
      if (toReveal < 200 && toReveal > 0) this.bit[i] = ((t / 40 + i) | 0) & 1;
      this.qlayer[i] = 2;
      return alpha > 0.02;
    }

    const s = this.streams[this.stream[i]];
    const sPos = s.T + this.off[i];
    const f = sPos / s.step;
    const i0 = f | 0;
    if (i0 < 0 || i0 >= s.n - 1) return false;
    const fr = f - i0;
    const x = s.px[i0] + (s.px[i0 + 1] - s.px[i0]) * fr;
    const y = s.py[i0] + (s.py[i0 + 1] - s.py[i0]) * fr;
    const k = s.sc[i0] + (s.sc[i0 + 1] - s.sc[i0]) * fr;
    const nx = -s.ty[i0];
    const ny = s.tx[i0];
    const sc = cfg.streams;
    // Motion ramps in with the tape, so characters start exactly in place.
    const ar = smoothstep(clamp01(s.T / 140));
    const tw = sc.twist * ar;
    const twc = Math.cos(s.phase + sPos * sc.twistFreq * 0.001 * TAU - t * 0.0011);
    const lateral =
      this.lane[i] * (1 - tw + tw * twc) +
      sc.oscillation * ar * Math.sin(sPos * sc.oscillationFreq * 0.001 * TAU - t * 0.001 * sc.oscillationSpeed + s.phase);
    const tb = cfg.field.turbulence * (1 - sc.coherence) * ar * 4;
    const j = this.jit[i];
    this.qx[i] = x + nx * lateral * k + tb * Math.sin(t * 0.004 + j);
    this.qy[i] = y + ny * lateral * k + tb * Math.cos(t * 0.0037 + j * 1.7);
    this.qs[i] = s.size * k * this.sizeJ[i];
    // Ribbons brighten face-on and dim edge-on as they twist.
    const face = 1 - tw * 0.5 * (1 - Math.abs(twc));
    let alpha = s.opacity * face;
    if (this.glyphOf[i] < 0) alpha *= clamp01((t - this.born[i]) / 140);
    if (state === DRAIN) alpha *= 1 - smoothstep(clamp01((t - this.born[i]) / cfg.reconstruction.drainMs));
    // Ease out near the end of the path rather than popping at the edge.
    alpha *= clamp01((s.n - 1 - f) / 12);
    this.qa[i] = alpha;
    this.qlayer[i] = s.layer;
    this.qt[i] =
      s.layer === 0
        ? twc > 0.3
          ? T_DEEP
          : T_MUTED
        : s.layer === 1
          ? face > 0.8
            ? T_ACCENT
            : T_DEEP
          : face > 0.985
            ? T_PALE
            : T_ACCENT;
    return alpha > 0.02;
  }

  private pathIndex(i: number): number {
    const s = this.streams[this.stream[i]];
    return Math.min(s.n - 1, Math.max(0, ((s.T + this.off[i]) / s.step) | 0));
  }

  /** Reconstruction: contiguous ribbon segments → contiguous runs of text. */
  private assign(): void {
    this.assigned = true;
    const cfg = this.cfg;
    const rc = cfg.reconstruction;
    const t = this.t;
    const { points, regions } = this.o.targets;
    const cand: number[] = [];
    for (let i = 0; i < this.live; i += 1) {
      if (this.st[i] === PENDING) {
        this.st[i] = RIBBON;
        this.born[i] = -1e6;
      }
      if (this.st[i] !== RIBBON) continue;
      const visible = this.evaluate(i, t);
      const x = this.qx[i];
      const y = this.qy[i];
      if (!visible || x < 0 || y < 0 || x > this.vw || y > this.vh) {
        this.st[i] = DRAIN;
        this.born[i] = t;
        continue;
      }
      cand.push(i);
    }
    const used = new Uint8Array(this.live);
    const dist = new Float32Array(this.live);

    for (const r of regions) {
      const N = r.to - r.from;
      if (N <= 0) continue;
      const pool = cand.filter((i) => !used[i]);
      if (!pool.length) break;
      for (const i of pool) {
        const dx = this.qx[i] - r.cx;
        const dy = this.qy[i] - r.cy;
        dist[i] = dx * dx + dy * dy;
      }
      pool.sort((a, b) => dist[a] - dist[b]);
      const K = Math.min(N, pool.length);
      const chosen = pool.slice(0, K);
      // Ribbon order: by ribbon, then head-first along it, so each ribbon
      // segment lays down as one contiguous run of the region's text.
      chosen.sort((a, b) => this.stream[a] - this.stream[b] || this.off[b] - this.off[a]);
      chosen.forEach((i, rank) => {
        used[i] = 1;
        const p = points[r.from + (K === N ? rank : Math.floor((rank * N) / K))];
        const s = this.streams[this.stream[i]];
        const pi = this.pathIndex(i);
        const k = s.sc[pi];
        const vx = s.tx[pi] * s.v * k;
        const vy = s.ty[pi] * s.v * k;
        const start = cfg.timeline.reorganizeStart + (rank / Math.max(1, K - 1)) * rc.stagger;
        const end = Math.min(start + rc.travelMs * (0.85 + this.rng() * 0.3), p.revealAt - 40);
        const begin = Math.min(start, end - 180);
        this.st[i] = FLIGHT;
        this.b0x[i] = this.qx[i];
        this.b0y[i] = this.qy[i];
        // Momentum-preserving cubic: the first control point continues the
        // ribbon's motion, the second approaches the destination.
        const momentum = (1 - rc.attraction) * 0.55 * ((end - begin) / 1000);
        this.c1x[i] = this.qx[i] + vx * momentum;
        this.c1y[i] = this.qy[i] + vy * momentum;
        this.c2x[i] = p.x + (this.c1x[i] - p.x) * 0.25 * (1 - rc.attraction * 0.6);
        this.c2y[i] = p.y + (this.c1y[i] - p.y) * 0.25 * (1 - rc.attraction * 0.6);
        this.ex[i] = p.x;
        this.ey[i] = p.y;
        this.f0[i] = begin;
        this.f1[i] = end;
        this.sz0[i] = this.qs[i];
        this.sz1[i] = p.size;
        this.a0[i] = this.qa[i];
        this.revealAt[i] = p.revealAt;
      });
    }
    for (const i of cand) {
      if (!used[i]) {
        this.st[i] = DRAIN;
        this.born[i] = t;
      }
    }
  }

  /* ── frame loop ────────────────────────────────────────────────────────── */

  private emitPhase(): void {
    const p = phaseAt(this.t, this.cfg.timeline);
    if (p !== this.phase) {
      this.phase = p;
      this.o.onPhase(p);
    }
  }

  private frame = (now: number): void => {
    if (this.disposed) return;
    try {
      const rawMs = now - this.last;
      this.last = now;
      if (!this.firstFrame) {
        this.stats.frames += 1;
        if (this.stats.frameMs.length < 900) this.stats.frameMs.push(rawMs);
        this.fpsEma += (1000 / Math.max(1, rawMs) - this.fpsEma) * 0.08;
      }
      const tl = this.cfg.timeline;
      let dtSim = 0;
      if (!this.paused && !this.firstFrame) {
        // The cinematic clock advances by clamped time: a background tab
        // pauses the sequence rather than skipping it.
        this.acc += Math.min(50, rawMs);
        let steps = 0;
        while (this.acc >= STEP_MS && steps < 10) {
          if (this.o.hold && this.t + STEP_MS >= tl.complete - 1) {
            this.acc = 0;
            this.paused = true;
            break;
          }
          this.step(STEP_MS);
          this.acc -= STEP_MS;
          dtSim += STEP_MS;
          steps += 1;
        }
        if (steps >= 10) this.acc = 0;
      }
      this.emitPhase();
      if (this.phase === "complete" && !this.o.hold) {
        this.o.onComplete();
        return;
      }
      this.adapt();
      this.render(dtSim);
      if (this.firstFrame) {
        this.firstFrame = false;
        this.o.onFirstFrame();
      }
      this.raf = requestAnimationFrame(this.frame);
    } catch (error) {
      this.o.onError(error);
    }
  };

  /** Measures real frame cost once the climax builds; if the device cannot
   *  keep up, thins the ribbons. Smoothness beats density. */
  private adapt(): void {
    const { adaptive } = this.cfg.quality;
    if (this.stats.shed || this.o.hold || this.t < this.cfg.timeline.expandStart) return;
    const f = this.stats.frameMs;
    if (f.length < adaptive.sampleFrames + 4) return;
    const recent = f.slice(-adaptive.sampleFrames).sort((a, b) => a - b);
    if (recent[recent.length >> 1] <= adaptive.budgetMs) return;
    this.stats.shed = true;
    this.fillScale *= adaptive.shedFactor;
    // Thin the background layer first — it carries the least information.
    for (let i = 0; i < this.live; i += 1) {
      if (this.st[i] === RIBBON && this.streams[this.stream[i]].layer === 0 && this.rng() > adaptive.shedFactor) {
        this.st[i] = FREE;
      }
    }
  }

  /* ── rendering ─────────────────────────────────────────────────────────── */

  private warmUp(): void {
    this.drawBack(0);
    const sizes = new Set<number>();
    for (const s of this.streams) sizes.add(Math.round(s.size));
    for (const g of this.glyphs) sizes.add(Math.round(g.size));
    const g = this.front;
    g.globalAlpha = 0.001;
    for (const size of sizes) {
      for (let tone = 0; tone < 4; tone += 1) {
        for (let b = 0; b < 2; b += 1) {
          const sp = this.sprite(size, tone, b, 0);
          if (sp) g.drawImage(sp, 0, 0, 2, 2);
        }
      }
    }
    for (const gl of this.glyphs) {
      g.font = gl.font;
      g.fillText(gl.ch, -100, -100);
    }
    g.globalAlpha = 1;
    g.clearRect(0, 0, this.vw, this.vh);
  }

  private spriteKey(size: number, tone: number, b: number, glow: number): number {
    return ((size * 4 + tone) * 2 + b) * 2 + glow;
  }

  /** Lazily rasterised digit at an integer CSS-px size, drawn 1:1 later so
   *  glyphs stay sharp. Glow is baked in once, never computed per frame. */
  private sprite(size: number, tone: number, b: number, glow: number): HTMLCanvasElement | null {
    const sz = Math.max(MIN_SPRITE, Math.min(MAX_SPRITE, size));
    const key = this.spriteKey(sz, tone, b, glow);
    const hit = this.sprites[key];
    if (hit) return hit;
    const look = this.cfg.look;
    const color = [look.muted, look.deep, look.accent, look.pale][tone];
    const box = Math.ceil(sz * (glow ? 2.2 : 1.5));
    const c = document.createElement("canvas");
    c.width = Math.ceil(box * this.dpr);
    c.height = c.width;
    const g = c.getContext("2d");
    if (!g) return null;
    g.scale(this.dpr, this.dpr);
    g.font = `${this.o.fontWeight} ${sz}px ${this.o.fontFamily}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = color;
    if (glow && look.glow > 0) {
      g.shadowColor = color;
      g.shadowBlur = sz * 0.5 * look.glow;
      g.fillText(b ? "1" : "0", box / 2, box / 2);
      g.shadowBlur = 0;
    }
    g.fillText(b ? "1" : "0", box / 2, box / 2);
    this.sprites[key] = c;
    this.spriteHalf[key] = box / 2;
    return c;
  }

  private render(dtSim: number): void {
    this.drawBack(this.t);
    this.drawFront(dtSim);
  }

  private drawBack(t: number): void {
    const g = this.back;
    const { erase, tailStart, tailDuration } = this.o.targets;
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, this.vw, this.vh);
    const tail = easeInOutCubic(progress(t, tailStart, tailStart + tailDuration));
    if (tail >= 1) return;
    g.globalAlpha = 1 - tail;
    g.fillStyle = this.cfg.look.background;
    g.fillRect(0, 0, this.vw, this.vh);
    if (t < this.cfg.timeline.revealStart - 10) {
      g.globalAlpha = 1;
      return;
    }
    // The page beneath shows through exactly where digits resolve.
    g.globalCompositeOperation = "destination-out";
    g.fillStyle = "#000";
    for (const r of erase) {
      if (t < r.revealAt) continue;
      const a = easeOutCubic(clamp01((t - r.revealAt) / r.duration));
      if (a <= 0) continue;
      g.globalAlpha = a;
      g.fillRect(r.x, r.y, r.w, r.h);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  }

  private drawFront(dtSim: number): void {
    const g = this.front;
    const t = this.t;
    const tl = this.cfg.timeline;

    // Trails: fade what is there instead of clearing. Off while text must be
    // legible (encoding, reveal), on through the flow. Paused: hold the frame.
    const persist =
      this.cfg.look.trail *
      smoothstep(progress(t, tl.detachStart, tl.expandStart)) *
      (1 - smoothstep(progress(t, tl.reorganizeStart, tl.revealStart)));
    g.globalCompositeOperation = "destination-out";
    g.fillStyle = "#000";
    g.globalAlpha = persist > 0.001 && dtSim > 0 ? 1 - Math.pow(persist, dtSim / 16.67) : 1;
    g.fillRect(0, 0, this.vw, this.vh);
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;

    this.drawGlyphs(t);
    this.drawParticles(t);
    this.drawEdges(t);
  }

  /** The terminal text itself, decomposing in place. */
  private drawGlyphs(t: number): void {
    const g = this.front;
    const enc = this.cfg.encoding;
    g.textBaseline = "alphabetic";
    let font = "";
    for (let gi = 0; gi < this.glyphs.length; gi += 1) {
      const gl = this.glyphs[gi];
      if (this.streams[gl.stream].started) continue;
      const p = clamp01((t - gl.encodeAt) / enc.duration);
      const tick = Math.floor((t + gi * 17) / 45);
      const noise = ((tick * 2654435761 + gi * 40503) >>> 0) / 4294967296;
      const showBit = p >= 1 || (p > 0 && noise < p * 1.15);
      const lift = Math.sin(Math.PI * p) * enc.brightness;
      const q = showBit ? Math.min(1, p * 1.2) : 0;
      this.tmp[0] = gl.rgb[0] + (this.accent[0] - gl.rgb[0]) * q;
      this.tmp[1] = gl.rgb[1] + (this.accent[1] - gl.rgb[1]) * q;
      this.tmp[2] = gl.rgb[2] + (this.accent[2] - gl.rgb[2]) * q;
      g.fillStyle = rgbStr(this.tmp, this.pale, lift);
      if (!showBit && gl.block) {
        g.fillRect(gl.x, gl.y, gl.w, gl.h);
        continue;
      }
      if (font !== gl.font) {
        font = gl.font;
        g.font = font;
      }
      // Mono digits share the character's advance, so a bit sits exactly in
      // the cell the character occupied.
      const ch = showBit ? String(this.glyphBit(gl, gi, t)) : gl.ch;
      const dx = gl.block ? (gl.w - gl.size * 0.6) / 2 : 0;
      g.fillText(ch, gl.x + dx, gl.block ? gl.y + gl.h * 0.82 : gl.baseline);
    }
  }

  private drawParticles(t: number): void {
    const g = this.front;
    const cell = this.cfg.look.overlapCell;
    const maxOverlap = this.cfg.look.maxOverlap;
    const gw = this.gridW;
    const gh = this.gridH;
    this.grid.fill(0);
    const n = this.live;
    let alive = 0;

    // Pass 1: evaluate everything, then admit nearest layer first so the
    // overlap cap drops the farthest digits in a crowded cell.
    for (let i = 0; i < n; i += 1) {
      this.qv[i] = 0;
      const state = this.st[i];
      if (state === FREE || state === PENDING) continue;
      alive += 1;
      if (this.evaluate(i, t)) this.qv[i] = 2;
    }
    for (let layer = 2; layer >= 0; layer -= 1) {
      for (let i = 0; i < n; i += 1) {
        if (this.qv[i] !== 2 || this.qlayer[i] !== layer) continue;
        const x = this.qx[i];
        const y = this.qy[i];
        if (x < -40 || y < -40 || x > this.vw + 40 || y > this.vh + 40) {
          this.qv[i] = 0;
          continue;
        }
        if (this.st[i] !== FLIGHT) {
          const cx = Math.max(0, Math.min(gw - 1, (x / cell) | 0));
          const cy = Math.max(0, Math.min(gh - 1, (y / cell) | 0));
          const c = cy * gw + cx;
          if (this.grid[c] >= maxOverlap) {
            this.qv[i] = 0;
            continue;
          }
          this.grid[c] += 1;
        }
        this.qv[i] = 1;
      }
    }
    if (alive > this.stats.peakParticles) this.stats.peakParticles = alive;

    // Pass 2: draw far → near.
    const dpr = this.dpr;
    for (let layer = 0; layer <= 2; layer += 1) {
      for (let i = 0; i < n; i += 1) {
        if (this.qv[i] !== 1 || this.qlayer[i] !== layer) continue;
        const size = Math.max(MIN_SPRITE, Math.min(MAX_SPRITE, Math.round(this.qs[i])));
        const tone = this.qt[i];
        const glow = this.glow[i] && tone >= T_ACCENT ? 1 : 0;
        const b = this.bit[i];
        const sp = this.sprite(size, tone, b, glow);
        if (!sp) continue;
        const half = this.spriteHalf[this.spriteKey(size, tone, b, glow)];
        g.globalAlpha = Math.min(1, this.qa[i]);
        // Snap to device pixels: sprites are drawn 1:1, never resampled.
        const x = Math.round((this.qx[i] - half) * dpr) / dpr;
        const y = Math.round((this.qy[i] - half) * dpr) / dpr;
        g.drawImage(sp, x, y, half * 2, half * 2);
      }
    }
    g.globalAlpha = 1;
  }

  /** Interface boundaries drawn as short directional lines. */
  private drawEdges(t: number): void {
    const g = this.front;
    const fadeMs = 240;
    for (const l of this.o.targets.lines) {
      if (t < l.startAt || t > l.startAt + l.duration + fadeMs) continue;
      const p = easeOutCubic(clamp01((t - l.startAt) / l.duration));
      const fade = 1 - clamp01((t - l.startAt - l.duration) / fadeMs);
      const x = l.x0 + (l.x1 - l.x0) * p;
      const y = l.y0 + (l.y1 - l.y0) * p;
      g.globalAlpha = 0.55 * fade;
      g.strokeStyle = this.cfg.look.accent;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(l.x0, l.y0);
      g.lineTo(x, y);
      g.stroke();
      // A brighter leading point.
      g.globalAlpha = 0.9 * fade * (1 - p * 0.6);
      g.fillStyle = this.cfg.look.pale;
      g.fillRect(x - 1, y - 1, 2, 2);
    }
    g.globalAlpha = 1;
  }
}
