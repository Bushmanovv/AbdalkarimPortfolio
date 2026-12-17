/**
 * KARIM.OS — ASCII LOGO
 * =====================
 *
 * The wordmark as text, for the terminal (Batch B prints it on start-up and
 * in `neofetch`-style output) and anywhere a text logo is wanted. Built from
 * a small original 5-row bitmap font rather than stored as art, so every
 * line has exactly the same width and the style can change in one place.
 *
 * Pure data and string functions — no DOM, no React — so it is testable and
 * usable from the shell, the server and the client alike.
 */

/** 5×5 glyphs ("#" = ink). Width varies per glyph; rows never do. */
const FONT: Record<string, readonly string[]> = {
  K: ["#  #", "# # ", "##  ", "# # ", "#  #"],
  A: [" ## ", "#  #", "####", "#  #", "#  #"],
  R: ["### ", "#  #", "### ", "# # ", "#  #"],
  I: ["###", " # ", " # ", " # ", "###"],
  M: ["#   #", "## ##", "# # #", "#   #", "#   #"],
  O: [" ## ", "#  #", "#  #", "#  #", " ## "],
  S: [" ###", "#   ", " ## ", "   #", "### "],
  ".": [" ", " ", " ", " ", "#"],
  " ": ["  ", "  ", "  ", "  ", "  "],
};

export const LOGO_ROWS = 5;

export type LogoStyle =
  /** Full blocks — the on-screen wordmark. */
  | "block"
  /** Plain ASCII, for terminals and copy-paste that must stay 7-bit. */
  | "ascii";

const INK: Record<LogoStyle, string> = { block: "█", ascii: "#" };

/**
 * Renders `text` in the logo font. Each glyph cell is doubled horizontally
 * (monospace cells are about twice as tall as wide, so this keeps the
 * letterforms square) and glyphs are separated by one blank column.
 */
export function renderLogo(text = "KARIM.OS", style: LogoStyle = "block"): string[] {
  const ink = INK[style];
  const rows: string[] = Array.from({ length: LOGO_ROWS }, () => "");
  const chars = [...text.toUpperCase()];
  chars.forEach((ch, i) => {
    const glyph = FONT[ch];
    if (!glyph) throw new Error(`renderLogo: no glyph for ${JSON.stringify(ch)}`);
    for (let r = 0; r < LOGO_ROWS; r++) {
      let line = "";
      for (const cell of glyph[r]) line += cell === "#" ? ink + ink : "  ";
      rows[r] += line + (i < chars.length - 1 ? "  " : "");
    }
  });
  return rows;
}

/** The wordmark, ready to print. */
export const LOGO_BLOCK = renderLogo("KARIM.OS", "block");
export const LOGO_ASCII = renderLogo("KARIM.OS", "ascii");

/** One-line mark for narrow terminals and prompts. */
export const LOGO_MARK = "[■] KARIM.OS";
