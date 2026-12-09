/**
 * Canvas particle engine for the boot cinematic. Framework-free: React mounts
 * it once and never re-renders per frame. All per-particle state lives in
 * preallocated typed arrays (struct-of-arrays), so the frame loop allocates
 * nothing.
 *
 * Two canvases:
 *  - back:  the opaque near-black backdrop. The landing page sits beneath it,
 *           already laid out; the reveal is this layer being erased, character
 *           by character, exactly where the particles resolve.
 *  - front: the terminal text (redrawn here at its measured positions once the
 *           DOM copy is hidden) and every binary particle, with trails.
 */

import {
  adaptive,
  bootTimeline,
  look,
  motion,
  type QualityProfile,
} from "./boot-transition.config";
import { createRng, sampleBits, utf8Bits } from "./encoding";
import {
  clamp01,
  easeInCubic,
  easeInOutCubic,
  easeOutCubic,
  phaseAt,
  progress,
  smoothstep,
  type BootPhase,
} from "./phases";
import type { LandingTargets } from "./landing-targets";
import type { MeasuredChar } from "./TextCoordinateExtractor";

/* Particle states */
const FREE = 0;
const PENDING = 1; // belongs to a glyph that has not released it yet
const FLOW = 2; // free-flowing in the field
const SEEK = 3; // steering to a landing-page target
const DISSOLVE = 4; // surplus particle fading into a region

/* Target kinds */
const T_NONE = 0;
const T_POINT = 1;
const T_AREA = 2;

const TAU = Math.PI * 2;
const MAX_DT = 1 / 30; // seconds; clamps physics and the clock after stalls

export interface EngineStats {
  frames: number;
  frameMs: number[];
  peakParticles: number;
  shed: boolean;
  dpr: number;
  quality: string;
}

export interface EngineOptions {
  back: HTMLCanvasElement;
  front: HTMLCanvasElement;
  source: MeasuredChar[];
  targets: LandingTargets;
  quality: QualityProfile;
  qualityName: string;
  seed: number;
  /** Mono font family, for the digit sprites — same face as the terminal. */
  fontFamily: string;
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
  cx: number;
  cy: number;
  baseline: number;
  font: string;
  size: number;
  block: boolean;
  rgb: [number, number, number];
  bits: ("0" | "1")[];
  encodeAt: number;
  releaseAt: number;
  released: boolean;
}

/* ── colour helpers ──────────────────────────────────────────────────────── */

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

const ACCENT = parseColor(look.accent, [57, 255, 136]);
const PALE: [number, number, number] = [196, 255, 222];
const TMP: [number, number, number] = [0, 0, 0];

function mixRgb(a: [number, number, number], b: [number, number, number], t: number): string {
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `rgb(${r},${g},${bl})`;
}

/* ── sprites ─────────────────────────────────────────────────────────────── */

/** Pre-rendered digits: [bit][tone][glow]. Glow is baked in once here, never
 *  computed per particle per frame. */
interface SpriteSet {
  sprites: HTMLCanvasElement[];
  /** Sprite em-size in CSS px; sprites are drawn scaled from this. */
  em: number;
  /** Padding around the glyph cell, in em. */
  pad: number;
}

const TONES = [look.accentDeep, look.accent, "#c4ffde"];

function buildSprites(fontFamily: string, dpr: number): SpriteSet {
  const em = 32;
  const pad = 0.5;
  const px = Math.ceil(em * (1 + pad * 2) * dpr);
  const sprites: HTMLCanvasElement[] = [];
  for (let bit = 0; bit < 2; bit += 1) {
    for (let tone = 0; tone < TONES.length; tone += 1) {
      for (let glow = 0; glow < 2; glow += 1) {
        const c = document.createElement("canvas");
        c.width = px;
        c.height = px;
        const g = c.getContext("2d");
        if (g) {
          g.scale(dpr, dpr);
          g.font = `500 ${em}px ${fontFamily}`;
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.fillStyle = TONES[tone];
          const mid = (em * (1 + pad * 2)) / 2;
          if (glow && look.glow > 0) {
            g.shadowColor = TONES[tone];
            g.shadowBlur = em * 0.45 * look.glow;
            g.fillText(bit ? "1" : "0", mid, mid);
            g.shadowBlur = 0;
          }
          g.fillText(bit ? "1" : "0", mid, mid);
        }
        sprites.push(c);
      }
    }
  }
  return { sprites, em, pad };
}

const spriteIndex = (bit: number, tone: number, glow: number) => (bit * TONES.length + tone) * 2 + glow;

/* ── engine ──────────────────────────────────────────────────────────────── */

export class BinaryParticleEngine {
  private o: EngineOptions;
  private back: CanvasRenderingContext2D;
  private front: CanvasRenderingContext2D;
  private dpr = 1;
  private vw = 0;
  private vh = 0;
  private diag = 1;

  private rng: () => number;
  private glyphs: Glyph[] = [];
  private sprites: SpriteSet;
  private originX = 0;
  private originY = 0;

  /* struct-of-arrays particle store */
  private cap: number;
  private liveCap: number;
  private st: Uint8Array;
  private bit: Uint8Array;
  private glow: Uint8Array;
  private tkind: Uint8Array;
  private x: Float32Array;
  private y: Float32Array;
  private vx: Float32Array;
  private vy: Float32Array;
  private z: Float32Array;
  private size0: Float32Array;
  private born: Float32Array;
  private speedJ: Float32Array;
  private tx: Float32Array;
  private ty: Float32Array;
  private tsize: Float32Array;
  private seekStart: Float32Array;
  private seekEnd: Float32Array;
  private revealAt: Float32Array;
  private glyphOf: Int16Array;
  /** Absolute heading of the stream a particle belongs to. */
  private lane: Float32Array;
  private live = 0;
  private scratch: Int32Array;
  private angles: Float32Array;

  private raf = 0;
  private last = 0;
  private clock = 0;
  private phase: BootPhase = "encoding";
  private assigned = false;
  private disposed = false;
  private firstFrame = true;
  readonly stats: EngineStats;

  constructor(o: EngineOptions) {
    this.o = o;
    const back = o.back.getContext("2d", { alpha: true });
    const front = o.front.getContext("2d", { alpha: true });
    if (!back || !front) throw new Error("Canvas 2D unavailable");
    this.back = back;
    this.front = front;
    this.rng = createRng(o.seed);

    this.cap = o.quality.maxParticles;
    this.liveCap = this.cap;
    const n = this.cap;
    this.st = new Uint8Array(n);
    this.bit = new Uint8Array(n);
    this.glow = new Uint8Array(n);
    this.tkind = new Uint8Array(n);
    this.x = new Float32Array(n);
    this.y = new Float32Array(n);
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.z = new Float32Array(n);
    this.size0 = new Float32Array(n);
    this.born = new Float32Array(n);
    this.speedJ = new Float32Array(n);
    this.tx = new Float32Array(n);
    this.ty = new Float32Array(n);
    this.tsize = new Float32Array(n);
    this.seekStart = new Float32Array(n);
    this.seekEnd = new Float32Array(n);
    this.revealAt = new Float32Array(n);
    this.glyphOf = new Int16Array(n).fill(-1);
    this.lane = new Float32Array(n);
    this.scratch = new Int32Array(n);
    this.angles = new Float32Array(n);

    this.resize();
    this.sprites = buildSprites(o.fontFamily, this.dpr);
    this.stats = {
      frames: 0,
      frameMs: [],
      peakParticles: 0,
      shed: false,
      dpr: this.dpr,
      quality: o.qualityName,
    };
    this.prepareGlyphs();
  }

  /* ── setup ─────────────────────────────────────────────────────────────── */

  resize(): void {
    this.vw = window.innerWidth;
    this.vh = window.innerHeight;
    this.diag = Math.hypot(this.vw, this.vh);
    this.dpr = Math.min(window.devicePixelRatio || 1, this.o.quality.maxDpr);
    for (const c of [this.o.back, this.o.front]) {
      c.width = Math.round(this.vw * this.dpr);
      c.height = Math.round(this.vh * this.dpr);
    }
    this.back.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.front.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  private prepareGlyphs(): void {
    const tl = bootTimeline;
    const src = this.o.source;
    if (!src.length) {
      this.originX = this.vw / 2;
      this.originY = this.vh / 2;
      return;
    }
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const c of src) {
      x0 = Math.min(x0, c.x);
      y0 = Math.min(y0, c.y);
      x1 = Math.max(x1, c.x + c.w);
      y1 = Math.max(y1, c.y + c.h);
    }
    this.originX = (x0 + x1) / 2;
    this.originY = (y0 + y1) / 2;
    const spanY = Math.max(1, y1 - y0);
    const spanX = Math.max(1, x1 - x0);

    const perGlyph = Math.max(1, Math.min(8, this.o.quality.bitsPerGlyph));
    // If the text has more bits than the pool, release fewer per glyph.
    const budget = Math.max(1, Math.floor(this.cap / src.length));
    const bitsEach = Math.min(perGlyph, budget);

    // Heading equalisation. The terminal text is left-aligned, so raw angles
    // from the block's centre cluster on the left and the right of the screen
    // would starve. Rank the characters by their natural angle and spread the
    // ranks evenly round the circle: each character still leaves roughly in
    // the direction it sits, but the streams together cover all 360°.
    const natural = src.map((c) =>
      Math.atan2(c.y + c.h / 2 - this.originY, (c.x + c.w / 2 - this.originX) * motion.laneAspect),
    );
    const byAngle = natural.map((_, i) => i).sort((a, b) => natural[a] - natural[b]);
    const heading = new Float32Array(src.length);
    byAngle.forEach((gi, r) => {
      const even = -Math.PI + ((r + 0.5) / src.length) * TAU;
      heading[gi] = natural[gi] + (even - natural[gi]) * motion.laneEqualize;
    });

    let slot = 0;
    src.forEach((c, gi) => {
      // Progressive decomposition: reading order sets the broad sweep, noise
      // keeps it from looking like a wipe.
      const order = ((c.y - y0) / spanY) * 0.65 + ((c.x - x0) / spanX) * 0.35;
      const encodeAt = tl.encodeStart + (order * 0.6 + this.rng() * 0.4) * tl.encodeSpread;
      const releaseAt = encodeAt + tl.encodeDuration + this.rng() * tl.releaseJitter;
      const bits = c.kind === "block" ? (["1", "1", "1", "1", "1", "1", "1", "1"] as ("0" | "1")[]) : utf8Bits(c.ch);
      const g: Glyph = {
        ch: c.ch,
        x: c.x,
        y: c.y,
        w: c.w,
        h: c.h,
        cx: c.x + c.w / 2,
        cy: c.y + c.h / 2,
        baseline: c.baseline,
        font: c.font,
        size: c.fontSize,
        block: c.kind === "block",
        rgb: parseColor(c.color, [139, 148, 158]),
        bits,
        encodeAt,
        releaseAt,
        released: false,
      };
      this.glyphs.push(g);

      const released = sampleBits(bits, bitsEach);
      // Each character fans its bits out across a spread of headings around
      // its own direction from the block's centre. The block is wide and
      // short, so horizontal offsets are compressed — otherwise every stream
      // would leave sideways and the top and bottom of the screen stay empty.
      const own = heading[gi];
      released.forEach((b, k) => {
        if (slot >= this.cap) return;
        const i = slot;
        slot += 1;
        this.st[i] = PENDING;
        this.glyphOf[i] = gi;
        this.bit[i] = b === "1" ? 1 : 0;
        // The first bit takes over the character's own cell; the rest trail
        // out behind it so each character unspools into a short stream.
        this.born[i] = releaseAt + k * (14 + this.rng() * 10);
        this.z[i] = k === 0 ? 0.85 : 0.2 + this.rng() * 0.8;
        const fan = released.length > 1 ? k / (released.length - 1) - 0.5 : 0;
        this.lane[i] = own + fan * motion.laneFan + (this.rng() - 0.5) * motion.laneJitter;
        this.initParticleLook(i);
        // The lead bit is exactly the character's size; the rest start
        // smaller so a character unspools instead of smudging in place.
        this.size0[i] = k === 0 ? g.size : g.size * 0.55;
      });
    });
    this.live = slot;
  }

  private initParticleLook(i: number): void {
    const { minSize, maxSize } = this.o.quality;
    const z = this.z[i];
    this.tsize[i] = minSize + (maxSize - minSize) * z;
    this.speedJ[i] = 0.75 + this.rng() * 0.5;
    this.glow[i] = this.rng() < look.glowShare * (0.4 + z) ? 1 : 0;
  }

  /* ── lifecycle ─────────────────────────────────────────────────────────── */

  start(): void {
    this.o.onPhase(this.phase);
    // Warm-up frame: the first use of a canvas pays for backing-store
    // allocation, sprite upload and font setup (measured at 33–66 ms). Pay it
    // while the DOM terminal is still on top and nothing is moving; the
    // visible handoff happens on the next frame.
    this.raf = requestAnimationFrame(() => {
      if (this.disposed) return;
      try {
        this.drawBack(0);
        const g = this.front;
        g.globalAlpha = 0.001;
        for (const sp of this.sprites.sprites) g.drawImage(sp, 0, 0, 4, 4);
        for (const gl of this.glyphs) {
          g.font = gl.font;
          g.fillText(gl.ch, -100, -100);
        }
        g.globalAlpha = 1;
        g.clearRect(0, 0, this.vw, this.vh);
      } catch (error) {
        this.o.onError(error);
        return;
      }
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    });
  }

  get currentPhase(): BootPhase {
    return this.phase;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    // Release backing stores — a 2× full-screen canvas is tens of MB.
    for (const c of [this.o.back, this.o.front]) {
      c.width = 0;
      c.height = 0;
    }
    for (const s of this.sprites.sprites) {
      s.width = 0;
      s.height = 0;
    }
    this.sprites.sprites.length = 0;
    this.glyphs.length = 0;
  }

  private frame = (now: number): void => {
    if (this.disposed) return;
    try {
      const rawMs = now - this.last;
      this.last = now;
      const dt = Math.min(MAX_DT, Math.max(0, rawMs / 1000));
      // The cinematic clock advances by clamped time, so a background tab
      // pauses the sequence rather than skipping it.
      this.clock += this.firstFrame ? 0 : dt * 1000;
      const t = this.clock;

      if (!this.firstFrame) {
        this.stats.frames += 1;
        if (this.stats.frameMs.length < 600) this.stats.frameMs.push(rawMs);
      }

      const phase = phaseAt(t, bootTimeline);
      if (phase !== this.phase) {
        this.phase = phase;
        this.o.onPhase(phase);
      }
      if (phase === "complete") {
        this.o.onComplete();
        return;
      }

      this.adapt(t);
      this.update(t, dt);
      this.drawBack(t);
      this.drawFront(t, dt);

      if (this.firstFrame) {
        this.firstFrame = false;
        this.o.onFirstFrame();
      }
      this.raf = requestAnimationFrame(this.frame);
    } catch (error) {
      this.o.onError(error);
    }
  };

  /** Measures real frame cost during the expansion; sheds particles if the
   *  device cannot keep up. Performance beats particle count. */
  private adapt(t: number): void {
    if (this.stats.shed || t < bootTimeline.expandStart) return;
    const f = this.stats.frameMs;
    if (f.length < adaptive.sampleFrames + 4) return;
    const recent = f.slice(-adaptive.sampleFrames).sort((a, b) => a - b);
    const median = recent[recent.length >> 1];
    if (median > adaptive.budgetMs) {
      this.stats.shed = true;
      this.liveCap = Math.floor(this.cap * adaptive.shedFactor);
      let alive = 0;
      for (let i = 0; i < this.live; i += 1) {
        if (this.st[i] === FREE) continue;
        alive += 1;
        if (alive > this.liveCap && this.st[i] === FLOW) this.st[i] = FREE;
      }
    }
  }

  /* ── simulation ────────────────────────────────────────────────────────── */

  /** Global flow speed (px/s) on the cinematic clock: slow peel → surge →
   *  cruise. Eased, never linear. */
  private flowSpeed(t: number): number {
    const tl = bootTimeline;
    const d = this.diag;
    const detach = motion.detachSpeed * d;
    const peak = motion.expandSpeed * d;
    const cruise = motion.cruiseSpeed * d;
    if (t < tl.expandStart) {
      return detach * (0.3 + 0.7 * easeOutCubic(progress(t, tl.detachStart - 120, tl.expandStart)));
    }
    const p = progress(t, tl.expandStart, tl.expandEnd);
    if (p < 0.55) return detach + (peak - detach) * easeInCubic(p / 0.55) ** 0.6;
    return peak + (cruise - peak) * easeInOutCubic((p - 0.55) / 0.45);
  }

  /** Direction of the curl-like field at (x, y). Radial from the terminal,
   *  rotated by a swirl, and bent by two layered sinusoids — smooth in space,
   *  so neighbours travel together as ribbons. */
  private fieldAngle(x: number, y: number, z: number, lane: number, t: number): number {
    const k = (TAU * motion.flowScale) / this.diag;
    const w = motion.flowDrift * (t / 1000);
    // Swirl grows with distance from the terminal, bending straight lanes
    // into spiral arms as they travel.
    const r = Math.hypot(x - this.originX, y - this.originY) / this.diag;
    const bend =
      Math.sin(x * k + w) * Math.cos(y * k * 0.83 - w * 0.7) +
      0.5 * Math.sin((x + y) * k * 1.7 + w * 1.3);
    return (
      lane +
      motion.swirl * Math.min(1, r * 2.2 + 0.25) +
      motion.orbitFar * (1 - z) * (1 - z) +
      motion.flowIntensity * 0.5 * bend
    );
  }

  private spawnFrom(parent: number, t: number): void {
    if (this.live >= this.cap) return;
    const i = this.live;
    this.live += 1;
    this.st[i] = FLOW;
    this.glyphOf[i] = -1;
    this.bit[i] = this.rng() < 0.5 ? 1 : 0;
    this.z[i] = Math.min(1, Math.max(0, this.z[parent] + (this.rng() - 0.5) * 0.5));
    this.initParticleLook(i);
    this.size0[i] = this.tsize[i] * 0.4;
    // Offspring appear just behind the parent, along its own path.
    const back = 4 + this.rng() * 14;
    const sp = Math.hypot(this.vx[parent], this.vy[parent]) || 1;
    this.x[i] = this.x[parent] - (this.vx[parent] / sp) * back + (this.rng() - 0.5) * 6;
    this.y[i] = this.y[parent] - (this.vy[parent] / sp) * back + (this.rng() - 0.5) * 6;
    this.vx[i] = this.vx[parent] * 0.9;
    this.vy[i] = this.vy[parent] * 0.9;
    // Offspring branch slightly off the parent's lane: streams widen into
    // ribbons and gradually reach the parts of the screen between them.
    this.lane[i] = this.lane[parent] + (this.rng() - 0.5) * motion.branchAngle;
    this.born[i] = t;
  }

  /** Re-inject a particle that left the screen into a live stream. */
  private recycle(i: number): boolean {
    for (let tries = 0; tries < 6; tries += 1) {
      const j = Math.floor(this.rng() * this.live);
      if (j === i || this.st[j] !== FLOW) continue;
      const xj = this.x[j];
      const yj = this.y[j];
      if (xj < 0 || yj < 0 || xj > this.vw || yj > this.vh) continue;
      this.x[i] = xj + (this.rng() - 0.5) * 16;
      this.y[i] = yj + (this.rng() - 0.5) * 16;
      this.vx[i] = this.vx[j];
      this.vy[i] = this.vy[j];
      this.lane[i] = this.lane[j] + (this.rng() - 0.5) * motion.branchAngle;
      this.bit[i] = this.rng() < 0.5 ? 1 : 0;
      return true;
    }
    return false;
  }

  private assignTargets(t: number): void {
    this.assigned = true;
    const tl = bootTimeline;
    const { points, areas } = this.o.targets;
    const cx = this.vw / 2;
    const cy = this.vh / 2;

    // Candidates: everything already flowing. Pending bits that never got to
    // leave their glyph are released now so nothing is stranded.
    let m = 0;
    for (let i = 0; i < this.live; i += 1) {
      if (this.st[i] === PENDING) this.releaseParticle(i, t);
      if (this.st[i] === FLOW) {
        this.scratch[m] = i;
        this.angles[i] = Math.atan2(this.y[i] - cy, this.x[i] - cx);
        m += 1;
      }
    }
    const order = Array.from(this.scratch.subarray(0, m));
    order.sort((a, b) => this.angles[a] - this.angles[b]);

    // Pair angularly-sorted particles with angularly-sorted targets: streams
    // keep their neighbours and sweep into regions instead of criss-crossing.
    const P = points.length;
    const pointsUsed = Math.min(P, m);
    const assignAsPoint = new Uint8Array(m);
    for (let k = 0; k < pointsUsed; k += 1) {
      const slot = pointsUsed === m ? k : Math.floor((k * m) / pointsUsed);
      assignAsPoint[slot] = 1;
    }
    // If there are more targets than particles, keep an even subsample.
    let pk = 0;
    const totalWeight = areas.reduce((s, a) => s + a.weight, 0) || 1;

    for (let s = 0; s < m; s += 1) {
      const i = order[s];
      const startJ = tl.reorganizeStart + this.rng() * 180;
      this.seekStart[i] = Math.max(t, startJ);
      if (assignAsPoint[s]) {
        const tp = points[pointsUsed === P ? pk : Math.floor((pk * P) / pointsUsed)];
        pk += 1;
        this.tkind[i] = T_POINT;
        this.tx[i] = tp.x;
        this.ty[i] = tp.y;
        this.revealAt[i] = tp.revealAt;
        this.seekEnd[i] = Math.max(this.seekStart[i] + 260, Math.min(tl.reorganizeEnd, tp.revealAt - 40));
        this.sizeTarget(i, tp.size);
        this.st[i] = SEEK;
      } else if (areas.length) {
        let r = this.rng() * totalWeight;
        let a = areas[0];
        for (const cand of areas) {
          r -= cand.weight;
          if (r <= 0) {
            a = cand;
            break;
          }
        }
        this.tkind[i] = T_AREA;
        this.tx[i] = a.x + this.rng() * a.w;
        this.ty[i] = a.y + this.rng() * a.h;
        this.revealAt[i] = a.revealAt;
        this.seekEnd[i] = tl.reorganizeEnd;
        this.st[i] = DISSOLVE;
      } else {
        this.tkind[i] = T_NONE;
        this.st[i] = DISSOLVE;
        this.revealAt[i] = tl.revealStart;
        this.seekEnd[i] = tl.reorganizeEnd;
      }
    }
  }

  /** Settled digits take the size of what they resolve into. Stored in
   *  `size0` as the end size; the draw lerps toward it during the seek. */
  private sizeTarget(i: number, size: number): void {
    this.size0[i] = size;
  }

  private releaseParticle(i: number, t: number): void {
    const gi = this.glyphOf[i];
    const g = gi >= 0 ? this.glyphs[gi] : undefined;
    this.st[i] = FLOW;
    const cx = g ? g.cx : this.originX;
    const cy = g ? g.cy : this.originY;
    this.x[i] = cx + (g ? (this.rng() - 0.5) * g.w * 0.3 : 0);
    this.y[i] = cy + (g ? (this.rng() - 0.5) * g.h * 0.2 : 0);
    const a = this.lane[i] + (this.rng() - 0.5) * 0.5;
    const s = motion.detachSpeed * this.diag * (0.5 + this.rng() * 0.8);
    this.vx[i] = Math.cos(a) * s;
    this.vy[i] = Math.sin(a) * s;
    this.born[i] = Math.min(this.born[i], t);
  }

  private update(t: number, dt: number): void {
    const tl = bootTimeline;
    if (dt <= 0) return;

    // Glyph release bookkeeping.
    for (const g of this.glyphs) if (!g.released && t >= g.releaseAt) g.released = true;

    if (!this.assigned && t >= tl.reorganizeStart) this.assignTargets(t);

    const speed = this.flowSpeed(t);
    const steer = 1 - Math.exp(-motion.steer * dt);
    const spawning = t >= tl.expandStart && t < tl.reorganizeStart;
    const spawnP = motion.spawnPerSecond * dt;
    const margin = 40;
    const flip = 2.5 * dt;
    const n = this.live;
    let alive = 0;

    for (let i = 0; i < n; i += 1) {
      const st = this.st[i];
      if (st === FREE) continue;
      if (st === PENDING) {
        if (t >= this.born[i]) this.releaseParticle(i, t);
        else {
          alive += 1;
          continue;
        }
      }
      alive += 1;

      const z = this.z[i];
      const x = this.x[i];
      const y = this.y[i];
      // Depth parallax: far (low-z) digits drift slowly and keep the centre
      // populated while near ones race outward.
      const sp = speed * (motion.parallaxNear * z + motion.parallaxFar * (1 - z)) * this.speedJ[i];
      const ang = this.fieldAngle(x, y, z, this.lane[i], t);
      let dvx = Math.cos(ang) * sp;
      let dvy = Math.sin(ang) * sp;

      const cur = this.st[i];
      if (cur === SEEK || cur === DISSOLVE) {
        const b = smoothstep(progress(t, this.seekStart[i], this.seekEnd[i]));
        if (b > 0) {
          const ex = this.tx[i] - x;
          const ey = this.ty[i] - y;
          const dist = Math.hypot(ex, ey) || 1;
          const remain = Math.max(0.06, (this.seekEnd[i] - t) / 1000);
          // Speed needed to arrive on time, with a sideways bow so paths
          // curve in rather than arrow straight at the target.
          const need = Math.min(dist / remain, this.diag * 2.2);
          const curve = motion.seekCurve * (1 - b) * Math.min(1, dist / 200);
          const sx = (ex / dist) * need - (ey / dist) * need * curve;
          const sy = (ey / dist) * need + (ex / dist) * need * curve;
          dvx += (sx - dvx) * b;
          dvy += (sy - dvy) * b;
        }
        const k = b > 0.7 ? 1 - Math.exp(-((b - 0.7) / 0.3) * 18 * dt) : steer;
        this.vx[i] += (dvx - this.vx[i]) * Math.max(steer, k);
        this.vy[i] += (dvy - this.vy[i]) * Math.max(steer, k);
        this.x[i] = x + this.vx[i] * dt;
        this.y[i] = y + this.vy[i] * dt;
        if (t >= this.seekEnd[i] && cur === SEEK) {
          // Locked on: sit exactly on the character until it resolves.
          this.x[i] = this.tx[i];
          this.y[i] = this.ty[i];
          this.vx[i] = 0;
          this.vy[i] = 0;
        }
        if (cur === DISSOLVE && t > this.seekEnd[i] + 200) this.st[i] = FREE;
        if (cur === SEEK && t > this.revealAt[i] + 220) this.st[i] = FREE;
      } else {
        this.vx[i] += (dvx - this.vx[i]) * steer;
        this.vy[i] += (dvy - this.vy[i]) * steer;
        this.x[i] = x + this.vx[i] * dt;
        this.y[i] = y + this.vy[i] * dt;
        const out =
          this.x[i] < -margin || this.y[i] < -margin || this.x[i] > this.vw + margin || this.y[i] > this.vh + margin;
        if (out && !this.assigned && t > tl.expandStart && !this.recycle(i)) {
          this.st[i] = FREE;
        }
        if (spawning && alive < this.liveCap && this.rng() < spawnP) this.spawnFrom(i, t);
      }

      if (this.rng() < flip) this.bit[i] ^= 1;
    }

    // Compact the tail so the loop shrinks as particles retire.
    while (this.live > 0 && this.st[this.live - 1] === FREE) this.live -= 1;
    if (alive > this.stats.peakParticles) this.stats.peakParticles = alive;
  }

  /* ── rendering ─────────────────────────────────────────────────────────── */

  private drawBack(t: number): void {
    const g = this.back;
    const { erase, tailStart, tailDuration } = this.o.targets;
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, this.vw, this.vh);
    const tail = easeInOutCubic(progress(t, tailStart, tailStart + tailDuration));
    if (tail >= 1) return;
    g.globalAlpha = 1 - tail;
    g.fillStyle = look.background;
    g.fillRect(0, 0, this.vw, this.vh);

    if (t < bootTimeline.revealStart - 10) {
      g.globalAlpha = 1;
      return;
    }
    // The page beneath shows through, character by character, exactly where
    // the digits resolve.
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

  private drawFront(t: number, dt: number): void {
    const g = this.front;
    const tl = bootTimeline;

    // Trails: fade what is there instead of clearing it. Persistence ramps up
    // with the flow and drops away for the reveal so resolved text is crisp.
    const persist =
      look.trailPersistence *
      smoothstep(progress(t, tl.expandStart, tl.expandStart + (tl.expandEnd - tl.expandStart) * 0.45)) *
      (1 - smoothstep(progress(t, tl.reorganizeEnd - 300, tl.revealStart)));
    g.globalCompositeOperation = "destination-out";
    g.globalAlpha = persist > 0.001 ? 1 - Math.pow(persist, dt * 60 || 1) : 1;
    g.fillStyle = "#000";
    g.fillRect(0, 0, this.vw, this.vh);
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;

    this.drawGlyphs(t);
    this.drawParticles(t);
  }

  /** Stage B: the terminal text itself, decomposing in place. */
  private drawGlyphs(t: number): void {
    const g = this.front;
    const tl = bootTimeline;
    g.textBaseline = "alphabetic";
    let font = "";
    for (let gi = 0; gi < this.glyphs.length; gi += 1) {
      const gl = this.glyphs[gi];
      if (gl.released) continue;
      const p = clamp01((t - gl.encodeAt) / tl.encodeDuration);
      // Flicker cadence ~45 ms; the chance of showing a bit rises with p.
      const tick = Math.floor((t + gi * 17) / 45);
      const noise = ((tick * 2654435761 + gi * 40503) >>> 0) / 4294967296;
      const showBit = p >= 1 || (p > 0 && noise < p * 1.15);
      const lift = Math.sin(Math.PI * p) * look.encodeBrightness;

      if (!showBit) {
        g.fillStyle = mixRgb(gl.rgb, PALE, lift);
        if (gl.block) {
          g.fillRect(gl.x, gl.y, gl.w, gl.h);
          continue;
        }
        if (font !== gl.font) {
          font = gl.font;
          g.font = font;
        }
        g.fillText(gl.ch, gl.x, gl.baseline);
        continue;
      }

      const b = gl.bits[tick % gl.bits.length];
      // Colour migrates from the line's own colour to terminal green, with a
      // restrained brightness lift mid-transition.
      const q = Math.min(1, p * 1.2);
      TMP[0] = gl.rgb[0] + (ACCENT[0] - gl.rgb[0]) * q;
      TMP[1] = gl.rgb[1] + (ACCENT[1] - gl.rgb[1]) * q;
      TMP[2] = gl.rgb[2] + (ACCENT[2] - gl.rgb[2]) * q;
      g.fillStyle = mixRgb(TMP, PALE, lift);
      if (font !== gl.font) {
        font = gl.font;
        g.font = font;
      }
      // Mono digits share the character's advance, so the bit sits exactly
      // in the cell the letter occupied.
      g.fillText(b, gl.x + (gl.block ? (gl.w - gl.size * 0.6) / 2 : 0), gl.baseline - (gl.block ? gl.h * 0.15 : 0));
    }
  }

  private drawParticles(t: number): void {
    const g = this.front;
    const { sprites, em, pad } = this.sprites;
    const n = this.live;
    for (let i = 0; i < n; i += 1) {
      const st = this.st[i];
      if (st === FREE || st === PENDING) continue;
      const z = this.z[i];
      const age = t - this.born[i];

      // Size: from the source character's size (or a seed size for
      // offspring) toward its depth size, then toward the target's size.
      let size = this.size0[i] + (this.tsize[i] - this.size0[i]) * smoothstep(clamp01(age / 420));
      let alpha = (0.35 + 0.65 * z) * look.maxOpacity;
      if (this.glyphOf[i] < 0) alpha *= clamp01(age / 140);
      else if (this.size0[i] < this.tsize[i] && age < 160 && st === FLOW) alpha *= 0.35 + 0.65 * (age / 160);
      let tone = z < 0.35 ? 0 : z > 0.94 ? 2 : 1;
      let bit = this.bit[i];

      if (st === SEEK || st === DISSOLVE) {
        const b = smoothstep(progress(t, this.seekStart[i], this.seekEnd[i]));
        if (st === SEEK) {
          size = size + (this.size0[i] - size) * b;
          alpha = alpha + (look.maxOpacity - alpha) * b;
          tone = b > 0.6 ? 1 : tone;
          const toReveal = this.revealAt[i] - t;
          // Decoding: digits chatter faster as their character resolves…
          if (toReveal < 220 && toReveal > 0) bit = ((t / 38 + i) | 0) & 1;
          // …then give way to the real letter beneath.
          if (toReveal <= 0) alpha *= 1 - easeOutCubic(clamp01(-toReveal / 170));
        } else {
          alpha *= 1 - smoothstep(clamp01((b - 0.45) / 0.55));
        }
      }
      if (alpha < 0.02 || size < 1) continue;

      const s = sprites[spriteIndex(bit, tone, this.glow[i])];
      if (!s) continue;
      const scale = size / em;
      const box = em * (1 + pad * 2) * scale;
      g.globalAlpha = alpha;
      g.drawImage(s, this.x[i] - box / 2, this.y[i] - box / 2, box, box);
    }
    g.globalAlpha = 1;
  }
}
