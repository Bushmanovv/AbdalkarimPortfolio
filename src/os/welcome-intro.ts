/**
 * KARIM.OS — WELCOME INITIALISATION SEQUENCE
 * ==========================================
 *
 * Pure timing and ASCII helpers for the Welcome window's short opening:
 *
 *   0 ms     the crane materialises from monospace characters
 *   ~300 ms  `~ $ whoami` types itself
 *   ~640 ms  name, then title
 *   ~900 ms  the two actions and the footer
 *   ~1150 ms the session dot; everything settled by ~1.35 s
 *
 * It plays once per browser session. Under the boot cinematic, the boot
 * itself reassembles the text (data-boot-target), so only the crane — which
 * the boot does not draw — materialises once the boot hands over. Reduced
 * motion, or a second opening in the same session, shows the final state.
 *
 * No DOM, no React: testable with `node --test`.
 */

/** sessionStorage flag: set once the sequence has been decided for this tab. */
export const INTRO_KEY = "karimos.welcome-intro";

export type IntroMode =
  /** The whole sequence: crane, typing, text, actions, session dot. */
  | "full"
  /** Crane only; the boot cinematic has just revealed the text. */
  | "logo"
  /** Final state, immediately. */
  | "none";

export function introMode({
  reducedMotion,
  played,
  booting,
}: {
  reducedMotion: boolean;
  played: boolean;
  booting: boolean;
}): IntroMode {
  if (reducedMotion || played) return "none";
  return booting ? "logo" : "full";
}

/** Milliseconds from the start of the sequence. All of it stays under 1.5 s. */
export const INTRO = {
  /** Crane: characters appear over [0, cellsBy], then cross-fade to the mark. */
  logo: { cellsBy: 300, settle: 120, fadeFrom: 300, fadeMs: 240 },
  /** `~ $ ` appears, then "whoami" types one key per `keyMs`. */
  prompt: 240,
  typeFrom: 300,
  keyMs: 45,
  name: 640,
  title: 720,
  actions: 900,
  footer: 900,
  dot: 1150,
  /** Duration of each fade (name, title, actions, footer, dot). */
  fadeMs: 200,
} as const;

/** When the last thing settles, in ms, for a command of `keys` characters. */
export function introEnd(keys = "whoami".length): number {
  const logo = INTRO.logo.fadeFrom + INTRO.logo.fadeMs;
  const typed = INTRO.typeFrom + keys * INTRO.keyMs;
  return Math.max(logo, typed, INTRO.dot + INTRO.fadeMs, INTRO.actions + INTRO.fadeMs);
}

/** Density ramp, light to heavy. */
export const ASCII_RAMP = ".:+*#" as const;
/** Characters a cell flickers through before it settles. */
export const ASCII_NOISE = "01<>/\\|=-" as const;

export interface AsciiCell {
  col: number;
  row: number;
  /** The settled character, by coverage. */
  glyph: string;
  /** ms after start at which the cell appears. */
  at: number;
}

/**
 * The crane as a character grid: one cell per `cols × rows` cell whose ink
 * coverage (0–1, row-major) reaches `threshold`. Appearance times are spread
 * over [0, spreadMs] in a shuffled order, so the shape materialises rather
 * than wipes. `random` is injectable for tests.
 */
export function asciiCells(
  coverage: ArrayLike<number>,
  cols: number,
  rows: number,
  { spreadMs = INTRO.logo.cellsBy, threshold = 0.12, random = Math.random } = {},
): AsciiCell[] {
  const cells: AsciiCell[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const v = coverage[row * cols + col] ?? 0;
      if (!(v >= threshold)) continue;
      const k = Math.min(ASCII_RAMP.length - 1, Math.floor(v * ASCII_RAMP.length));
      cells.push({ col, row, glyph: ASCII_RAMP[k], at: 0 });
    }
  }
  // Fisher–Yates, then evenly spaced times: every cell gets its own moment.
  const order = cells.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const n = Math.max(1, cells.length - 1);
  order.forEach((cellIndex, rank) => {
    cells[cellIndex].at = Math.round((rank / n) * spreadMs);
  });
  return cells;
}

/** The character a cell shows at time `t`: nothing, noise, then its glyph. */
export function glyphAt(cell: AsciiCell, t: number, settleMs: number = INTRO.logo.settle): string | null {
  if (t < cell.at) return null;
  if (t >= cell.at + settleMs) return cell.glyph;
  const step = Math.floor((t - cell.at) / 40);
  return ASCII_NOISE[(cell.col * 7 + cell.row * 13 + step) % ASCII_NOISE.length];
}

/**
 * Average alpha per cell from RGBA pixels sampled at `scale` pixels per cell
 * side (the image drawn at cols·scale × rows·scale).
 */
export function coverageFromPixels(
  rgba: ArrayLike<number>,
  cols: number,
  rows: number,
  scale: number,
): Float32Array {
  const out = new Float32Array(cols * rows);
  const width = cols * scale;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      let sum = 0;
      for (let y = 0; y < scale; y++) {
        for (let x = 0; x < scale; x++) {
          const px = (row * scale + y) * width + col * scale + x;
          sum += rgba[px * 4 + 3] ?? 0;
        }
      }
      out[row * cols + col] = sum / (scale * scale * 255);
    }
  }
  return out;
}
