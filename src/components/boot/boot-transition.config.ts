/**
 * CINEMATIC BOOT TRANSITION — every artistic and timing value lives here.
 *
 * Text → Binary → Flowing information → Interface.
 *
 * Model (see BinaryParticleEngine.ts):
 *  - Each line of the loading screen becomes a RIBBON. Its path starts by
 *    running exactly along the line, so the encoded line slides off as a
 *    tape, then curves away through a shared flow field toward the viewport
 *    edges. The tape is fed from the line's own UTF-8 bitstream.
 *  - Further ribbons BRANCH from existing ones at fixed junctions, each on a
 *    depth layer (background / middle / foreground) under perspective.
 *  - Digits sit on a lattice inside each ribbon (lanes × spacing), so spacing
 *    is consistent and nothing stacks.
 *  - Reconstruction lifts contiguous ribbon segments onto contiguous runs of
 *    landing-page text along momentum-preserving Bézier paths.
 *
 * Times are ms on the cinematic clock, which starts after `launchHold`.
 * Distances are CSS px unless noted; speeds are fractions of the viewport
 * diagonal per second so the composition scales with the screen.
 */

export type PresetName = "silk" | "hyperspace" | "ocean";

export interface LayerConfig {
  /** Share of branch ribbons on this layer (layers are normalised). */
  share: number;
  /** Depth 0 (far) … 1 (near). Drives perspective scale. */
  z: number;
  /** Digit size multiplier (on top of perspective). */
  size: number;
  /** Opacity ceiling. */
  opacity: number;
  /** Tape speed multiplier. */
  speed: number;
  /** Density multiplier: scales lanes and fill of ribbons on this layer. */
  density: number;
  /** Share of digits drawn with the pre-rendered glow sprite. */
  glowShare: number;
}

export interface RevealRegionConfig {
  id: string;
  selector: string;
  /** "strokes": particles land on the rasterised letter shapes (large type).
   *  "chars": one digit per character, sized like the character. */
  mode: "strokes" | "chars";
  /** Relative to revealStart. */
  delay: number;
  /** Left→right stagger of characters inside the region. */
  spread: number;
}

export interface EdgeConfig {
  selector: string;
  edge: "top" | "bottom" | "left" | "right";
  /** Relative to revealStart: when the line starts drawing. */
  delay: number;
}

export interface BootConfig {
  timeline: {
    /** "Launching interface... █" holds this long before anything moves. */
    launchHold: number;
    encodeStart: number;
    detachStart: number;
    expandStart: number;
    reorganizeStart: number;
    reorganizeEnd: number;
    revealStart: number;
    complete: number;
    /** Hard ceiling — the page is revealed by then whatever happens. */
    watchdog: number;
  };

  encoding: {
    /** Per-line delay of the transformation wave (top line first). */
    lineStagger: number;
    /** Time for the wave to cross one line left → right. */
    waveSpread: number;
    /** Random offset per character on top of the wave. */
    jitter: number;
    /** How long one character flickers before it settles on a bit. */
    duration: number;
    /** Restrained brightness lift while encoding (0–1). */
    brightness: number;
  };

  streams: {
    /** Total ribbons, including one per loading line. */
    count: number;
    /** "alternate": lines leave right, left, right… */
    lineDirection: "alternate" | "right" | "left";
    /** Delay between consecutive lines starting to unravel. */
    lineStagger: number;
    /** Max turn rate of a ribbon's path, radians per 100 px. */
    curvature: number;
    /** How strongly paths steer toward their edge goals (0–1). */
    goalPull: number;
    /** Max lanes (rows of digits) in a line ribbon. */
    width: number;
    /** 0 = every ribbon the same width, 1 = widths vary a lot. */
    widthVariation: number;
    /** How long a loading line keeps unspooling from its source before it
     *  runs dry — after that its tail leaves the centre, so the climax
     *  spreads outward instead of knotting around the terminal. */
    lineFeedMs: number;
    /** Time for a ribbon to grow from 1 lane to full width. */
    widthGrowMs: number;
    /** 1 = digits move as rigid ribbons, 0 = individually jittered. */
    coherence: number;
    /** Digit pitch along a lane, as a multiple of the mono advance. */
    spacing: number;
    /** Lane pitch, as a multiple of the digit size. */
    laneGap: number;
    /** Fraction of lattice slots that receive a digit (0–1). */
    releaseRate: number;
    /** Cruise tape speed, viewport diagonals per second. */
    speed: number;
    /** Ease-in time from rest to cruise. */
    accelMs: number;
    /** Lateral wave amplitude (px) and frequency (waves per 1000 px). */
    oscillation: number;
    oscillationFreq: number;
    oscillationSpeed: number;
    /** 0–1: ribbons twist about their axis, narrowing edge-on (silk). */
    twist: number;
    twistFreq: number;
    /** Branch angle range from the parent ribbon (radians). */
    branchAngle: [number, number];
    /** Where on the parent a branch may split, as a fraction of its path. */
    junctionRange: [number, number];
  };

  field: {
    /** Spatial frequency (waves per viewport diagonal). */
    frequency: number;
    /** Bend applied to paths (radians at full strength). */
    strength: number;
    /** Small per-digit wander, px (scaled by 1 - coherence). */
    turbulence: number;
  };

  layers: {
    background: LayerConfig;
    middle: LayerConfig;
    foreground: LayerConfig;
    /** 0 = flat, 1 = strong perspective. */
    perspective: number;
    /** Depth change along a ribbon's path (+ = towards the viewer). */
    zDrift: number;
  };

  look: {
    accent: string;
    deep: string;
    muted: string;
    pale: string;
    background: string;
    /** Glow sprite strength, 0–1. Baked once into sprites. */
    glow: number;
    /** Motion trail persistence, 0 (crisp) – 0.9 (long smears). */
    trail: number;
    /** Max digits drawn per overlap cell; extra (farthest) are skipped. */
    maxOverlap: number;
    overlapCell: number;
  };

  reconstruction: {
    /** 0 = particles keep their momentum longest (wide arcs), 1 = home in
     *  directly. */
    attraction: number;
    /** Flight time onto the page. */
    travelMs: number;
    /** Spread of departure times across a region's particles. */
    stagger: number;
    /** Unassigned digits fade out over this long. */
    drainMs: number;
    /** Line draw along interface boundaries. */
    edgeLineMs: number;
  };

  reveal: {
    regions: RevealRegionConfig[];
    edges: EdgeConfig[];
    /** Each character's backdrop opening time. */
    charMs: number;
    boxMs: number;
    /** Everything not covered by a region fades in over this tail. */
    tailStart: number;
    tailDuration: number;
  };

  quality: {
    desktop: QualityProfile;
    mobile: QualityProfile;
    mobileBreakpoint: number;
    /** If the median frame over `sampleFrames` exceeds `budgetMs`, density
     *  is cut by `shedFactor`. */
    adaptive: { sampleFrames: number; budgetMs: number; shedFactor: number };
  };
}

export interface QualityProfile {
  maxParticles: number;
  maxDpr: number;
  /** Scales branch count and lanes. */
  density: number;
  /** Base digit size (px) for the middle layer. */
  digitSize: number;
  /** Raster step for "strokes" regions, as a fraction of the font size. */
  strokeStep: number;
}

/* ── base: Digital Silk ──────────────────────────────────────────────────── */

const silk: BootConfig = {
  timeline: {
    launchHold: 200,
    encodeStart: 0,
    detachStart: 330,
    expandStart: 760,
    reorganizeStart: 1560,
    reorganizeEnd: 2060,
    revealStart: 1960,
    complete: 2440,
    watchdog: 5500,
  },
  encoding: {
    lineStagger: 26,
    waveSpread: 170,
    jitter: 50,
    duration: 150,
    brightness: 0.3,
  },
  streams: {
    count: 38,
    lineDirection: "alternate",
    lineStagger: 55,
    curvature: 0.62,
    goalPull: 0.7,
    width: 5,
    widthVariation: 0.5,
    lineFeedMs: 760,
    widthGrowMs: 520,
    coherence: 0.92,
    spacing: 1.12,
    laneGap: 1.3,
    releaseRate: 0.85,
    speed: 0.5,
    accelMs: 440,
    oscillation: 9,
    oscillationFreq: 1.6,
    oscillationSpeed: 3.2,
    twist: 0.55,
    twistFreq: 2.2,
    branchAngle: [0.35, 0.85],
    junctionRange: [0.1, 0.55],
  },
  field: {
    frequency: 1.7,
    strength: 0.95,
    turbulence: 3,
  },
  layers: {
    background: { share: 0.47, z: 0.12, size: 0.65, opacity: 0.46, speed: 0.62, density: 1.9, glowShare: 0 },
    middle: { share: 0.37, z: 0.5, size: 1, opacity: 0.85, speed: 1, density: 1, glowShare: 0.04 },
    foreground: { share: 0.18, z: 0.88, size: 1.4, opacity: 0.95, speed: 1.3, density: 0.7, glowShare: 0.22 },
    perspective: 0.4,
    zDrift: 0,
  },
  look: {
    accent: "#39ff88",
    deep: "#1e8a52",
    muted: "#4f6f5d",
    pale: "#8dffbf",
    background: "#080b0f",
    glow: 0.45,
    trail: 0.18,
    maxOverlap: 2,
    overlapCell: 9,
  },
  reconstruction: {
    attraction: 0.55,
    travelMs: 430,
    stagger: 170,
    drainMs: 420,
    edgeLineMs: 260,
  },
  reveal: {
    regions: [
      { id: "name", selector: '[data-boot-target="name"]', mode: "strokes", delay: 0, spread: 200 },
      { id: "title", selector: '[data-boot-target="title"]', mode: "chars", delay: 80, spread: 150 },
      { id: "meta", selector: '[data-boot-target="meta"]', mode: "chars", delay: 130, spread: 170 },
      { id: "nav", selector: '[data-chrome="sidebar"]', mode: "chars", delay: 150, spread: 170 },
      { id: "intro", selector: '[data-boot-target="intro"]', mode: "chars", delay: 190, spread: 130 },
      { id: "actions", selector: '[data-boot-target="actions"]', mode: "chars", delay: 230, spread: 100 },
      { id: "header", selector: '[data-chrome="header"]', mode: "chars", delay: 235, spread: 95 },
      { id: "terminal", selector: '[data-chrome="terminal"]', mode: "chars", delay: 240, spread: 90 },
    ],
    edges: [
      { selector: '[data-chrome="header"]', edge: "bottom", delay: 120 },
      { selector: '[data-chrome="sidebar"]', edge: "right", delay: 150 },
      { selector: '[data-chrome="terminal"]', edge: "top", delay: 200 },
    ],
    charMs: 150,
    boxMs: 200,
    tailStart: 250,
    tailDuration: 210,
  },
  quality: {
    desktop: { maxParticles: 4800, maxDpr: 2, density: 1, digitSize: 13, strokeStep: 0.085 },
    mobile: { maxParticles: 1900, maxDpr: 1.5, density: 0.55, digitSize: 11, strokeStep: 0.11 },
    mobileBreakpoint: 768,
    adaptive: { sampleFrames: 18, budgetMs: 21, shedFactor: 0.6 },
  },
};

type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends readonly unknown[] ? T[K] : T[K] extends object ? DeepPartial<T[K]> : T[K];
};

/** Presets are overrides on Digital Silk — one engine, three directions. */
const overrides: Record<PresetName, DeepPartial<BootConfig>> = {
  /** Smooth, elongated ribbons; controlled curvature; restrained glow. */
  silk: {},

  /** Stronger depth: ribbons rush toward the viewer, straighter and faster,
   *  more foreground, longer motion streaks. */
  hyperspace: {
    streams: {
      count: 28,
      curvature: 0.26,
      goalPull: 0.75,
      width: 3,
      speed: 0.78,
      twist: 0.25,
      oscillation: 5,
      spacing: 1.25,
    },
    field: { strength: 0.55 },
    layers: {
      background: { share: 0.4, z: 0.05, size: 0.55, opacity: 0.32, speed: 0.55, density: 1.2, glowShare: 0 },
      middle: { share: 0.34, z: 0.45, size: 1, opacity: 0.85, speed: 1, density: 1, glowShare: 0.06 },
      foreground: { share: 0.26, z: 0.85, size: 1.5, opacity: 0.95, speed: 1.4, density: 0.65, glowShare: 0.3 },
      perspective: 0.85,
      zDrift: 0.55,
    },
    look: { trail: 0.42, glow: 0.55 },
  },

  /** Broad interconnected sheets: many lanes, long slow swells, gentle
   *  acceleration. */
  ocean: {
    streams: {
      count: 15,
      width: 9,
      widthVariation: 0.35,
      widthGrowMs: 700,
      laneGap: 1.15,
      releaseRate: 0.5,
      curvature: 0.3,
      goalPull: 0.45,
      speed: 0.5,
      accelMs: 720,
      oscillation: 26,
      oscillationFreq: 0.7,
      oscillationSpeed: 2.2,
      twist: 0.2,
      twistFreq: 0.8,
    },
    field: { frequency: 0.95, strength: 1.2 },
    layers: {
      background: { share: 0.5, z: 0.12, size: 0.6, opacity: 0.34, speed: 0.6, density: 1.1, glowShare: 0 },
      middle: { share: 0.38, z: 0.5, size: 1, opacity: 0.8, speed: 1, density: 1, glowShare: 0.03 },
      foreground: { share: 0.12, z: 0.85, size: 1.3, opacity: 0.9, speed: 1.15, density: 0.6, glowShare: 0.15 },
      perspective: 0.35,
      zDrift: 0,
    },
    look: { trail: 0.25 },
  },
};

export const PRESET_NAMES: readonly PresetName[] = ["silk", "hyperspace", "ocean"];

/** The preset production visitors see. */
export const defaultPreset: PresetName = "silk";

export const presetLabels: Record<PresetName, string> = {
  silk: "A — Digital Silk",
  hyperspace: "B — Binary Hyperspace",
  ocean: "C — Digital Ocean",
};

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Deep merge: objects merge, arrays and primitives replace. */
export function mergeConfig<T>(base: T, patch: DeepPartial<T> | undefined): T {
  if (!patch) return structuredClone(base);
  const out = structuredClone(base) as Record<string, unknown>;
  for (const [k, v] of Object.entries(patch as Record<string, unknown>)) {
    if (v === undefined) continue;
    const cur = out[k];
    out[k] = isPlainObject(cur) && isPlainObject(v) ? mergeConfig(cur, v as never) : structuredClone(v);
  }
  return out as T;
}

export function resolveBootConfig(preset: PresetName = defaultPreset, extra?: DeepPartial<BootConfig>): BootConfig {
  return mergeConfig(mergeConfig(silk, overrides[preset]), extra);
}

export function isPresetName(v: string | null | undefined): v is PresetName {
  return v === "silk" || v === "hyperspace" || v === "ocean";
}

export type { DeepPartial };
