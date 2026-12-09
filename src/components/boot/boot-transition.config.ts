/**
 * CINEMATIC BOOT TRANSITION — every tunable value lives here.
 *
 * Text → Binary → Fluid Data → Interface.
 *
 * All times are milliseconds from the moment the cinematic starts (after the
 * "Launching interface..." line has held for `launchHold`). Stages overlap on
 * purpose: each particle runs its own staggered clock inside these windows,
 * so the sequence reads as one continuous movement rather than a chain of
 * cuts. Tune here; nothing in the engine hard-codes a duration.
 */

export const bootTimeline = {
  /** How long "Launching interface... █" holds before anything moves. */
  launchHold: 220,

  /** Characters begin flickering into their UTF-8 bits. A glyph's start time
   *  is spread across `encodeSpread`; each glyph then takes `encodeDuration`
   *  to settle on a bit. */
  encodeStart: 0,
  encodeSpread: 300,
  encodeDuration: 170,

  /** After it has encoded, each glyph releases its bits within this window. */
  releaseJitter: 140,

  /** Slow, local drift → acceleration → full-screen flow. */
  detachStart: 230,
  expandStart: 520,
  expandEnd: 1220,

  /** Streams turn toward the landing page's text and controls. */
  reorganizeStart: 1100,
  reorganizeEnd: 1720,

  /** Landing page materialises, region by region (see `revealOrder`). */
  revealStart: 1560,
  revealEnd: 2120,

  /** Overlay removed, loops stopped, resources released. */
  complete: 2200,

  /** Hard ceiling. If the cinematic has not completed by then — a stalled
   *  tab, a thrown error, a frozen rAF — the page is revealed regardless. */
  watchdog: 4500,
} as const;

/**
 * Landing-page destinations, in the order they materialise. `delay` is
 * relative to `revealStart`; `spread` staggers the characters inside the
 * region left → right. `weight` is the share of free-flowing particles routed
 * to the region beyond the ones that land on individual characters.
 *
 * `mode`:
 *  - "strokes" — particles land on the rasterised letter shapes (large type)
 *  - "chars"   — one digit per character, sized like the character
 */
export const revealOrder = [
  { id: "name", selector: '[data-boot-target="name"]', mode: "strokes", delay: 0, spread: 220, weight: 0.36 },
  { id: "title", selector: '[data-boot-target="title"]', mode: "chars", delay: 90, spread: 160, weight: 0.12 },
  { id: "meta", selector: '[data-boot-target="meta"]', mode: "chars", delay: 150, spread: 180, weight: 0.08 },
  { id: "intro", selector: '[data-boot-target="intro"]', mode: "chars", delay: 210, spread: 200, weight: 0.12 },
  { id: "actions", selector: '[data-boot-target="actions"]', mode: "chars", delay: 280, spread: 140, weight: 0.08 },
  { id: "nav", selector: '[data-chrome="sidebar"]', mode: "chars", delay: 290, spread: 160, weight: 0.1 },
  { id: "header", selector: '[data-chrome="header"]', mode: "chars", delay: 300, spread: 150, weight: 0.06 },
  { id: "terminal", selector: '[data-chrome="terminal"]', mode: "chars", delay: 320, spread: 140, weight: 0.08 },
] as const satisfies readonly RevealRegionConfig[];

export interface RevealRegionConfig {
  id: string;
  selector: string;
  mode: "strokes" | "chars";
  delay: number;
  spread: number;
  weight: number;
}

/** Everything not covered by a region fades in over this tail. */
export const revealTail = { start: 300, duration: 260 } as const;

export interface QualityProfile {
  /** Hard cap on live particles. */
  maxParticles: number;
  /** Bits released per source character (≤ 8 — a UTF-8 byte). */
  bitsPerGlyph: number;
  /** Canvas backing-store DPR cap. */
  maxDpr: number;
  /** Digit size range, CSS px. Particles get a depth `z` ∈ [0,1] that maps
   *  onto this range — larger digits are nearer, brighter and faster. */
  minSize: number;
  maxSize: number;
  /** Raster step for "strokes" regions, as a fraction of the font size. */
  strokeStep: number;
}

export const quality: Record<"desktop" | "mobile", QualityProfile> = {
  desktop: {
    maxParticles: 2600,
    bitsPerGlyph: 8,
    maxDpr: 2,
    minSize: 7,
    maxSize: 17,
    strokeStep: 0.085,
  },
  mobile: {
    maxParticles: 1100,
    bitsPerGlyph: 5,
    maxDpr: 1.5,
    minSize: 6,
    maxSize: 13,
    strokeStep: 0.11,
  },
};

/** Viewports narrower than this, or coarse-pointer devices, use `mobile`. */
export const mobileBreakpoint = 768;

export const motion = {
  /** Initial outward drift while bits peel away from their characters, as a
   *  fraction of the viewport diagonal per second. */
  detachSpeed: 0.055,
  /** Peak flow speed at the climax of the expansion (diagonal / s). */
  expandSpeed: 0.62,
  /** Flow speed as particles leave the climax and turn toward targets. */
  cruiseSpeed: 0.3,
  /** How strongly the curl field bends trajectories (radians). */
  flowIntensity: 1.35,
  /** Spatial frequency of the field, in waves per viewport diagonal. */
  flowScale: 2.4,
  /** How fast the field itself evolves (radians / s). */
  flowDrift: 0.9,
  /** Constant rotation added to the radial direction — makes the expansion
   *  spiral into ribbons instead of bursting straight out. */
  swirl: 0.55,
  /** Steering responsiveness (1/s). Higher = snappier, lower = more fluid. */
  steer: 5.5,
  /** Lateral bow added to target-seeking paths, so they arrive along curves. */
  seekCurve: 0.45,
  /** Speed multiplier for the nearest (z = 1) and farthest (z = 0) digits. */
  parallaxNear: 1.25,
  parallaxFar: 0.14,
  /** Extra swirl for far digits (radians). Near π/2 they orbit rather than
   *  leave, which keeps the centre of the screen populated at the climax. */
  orbitFar: 1.4,
  /** 0 = headings follow each character's position exactly; 1 = headings are
   *  spread perfectly evenly round the circle (rank-preserving). */
  laneEqualize: 0.75,
  /** Spread of headings each character's bits fan across (radians). */
  laneFan: 1.5,
  /** Random wobble on each lane (radians). */
  laneJitter: 0.35,
  /** Horizontal compression when choosing a character's heading from its
   *  position in the (wide, short) terminal block. Lower = more vertical. */
  laneAspect: 0.4,
  /** Heading change when a stream branches or re-seeds (radians). */
  branchAngle: 0.9,
  /** Fraction of particles that spawn offspring along their stream during
   *  the expansion so the climax can fill the viewport. */
  spawnPerSecond: 2.2,
} as const;

export const look = {
  /** Terminal green, matches --color-term-green. */
  accent: "#39ff88",
  /** Deeper green for far-away (low-z) digits. */
  accentDeep: "#1f9d5a",
  /** Matches --color-bg; the backdrop the page is revealed through. */
  background: "#080b0f",
  /** 0 = no glow sprites; 1 = full. Glow is pre-rendered once per sprite,
   *  never computed per particle per frame. */
  glow: 0.55,
  /** Share of particles drawn with the glow sprite. */
  glowShare: 0.18,
  /** 0 = no trails, 0.9 = long trails. Implemented as a per-frame
   *  destination-out fade on the particle layer. */
  trailPersistence: 0.62,
  /** Peak brightness lift on a character as it encodes (0–1). */
  encodeBrightness: 0.35,
  /** Global opacity ceiling for particles. */
  maxOpacity: 0.92,
} as const;

export const reducedMotion = {
  /** "skip": no overlay at all (current behaviour, the page is simply there). */
  behavior: "skip" as const,
};

/** Adaptive quality: if the median frame time during the first part of the
 *  expansion exceeds this, the live particle cap is cut by `shedFactor`. */
export const adaptive = {
  sampleFrames: 18,
  budgetMs: 21,
  shedFactor: 0.6,
} as const;
