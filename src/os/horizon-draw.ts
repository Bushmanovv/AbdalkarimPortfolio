/**
 * DIGITAL HORIZON — glyph blit, shared by the main thread and the worker.
 *
 * Maps each cell's luminance to a (glyph, shade) level and copies that glyph
 * from a pre-rendered atlas (columns = ramp glyphs, rows = shade levels).
 * DOM-free: it only needs a 2D context, on-screen or offscreen.
 */
import { glyphFor, levelFor, type Grid } from "./horizon";

type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export function blitFrame(
  ctx: Ctx2D,
  atlas: CanvasImageSource,
  lum: Float32Array,
  grid: Grid,
  cellPxW: number,
  cellPxH: number,
): void {
  const { cols, rows } = grid;
  for (let r = 0; r < rows; r++) {
    const y = r * cellPxH;
    const row = r * cols;
    for (let c = 0; c < cols; c++) {
      const lv = levelFor(lum[row + c]);
      if (!lv) continue;
      ctx.drawImage(atlas, glyphFor(lv) * cellPxW, lv * cellPxH, cellPxW, cellPxH, c * cellPxW, y, cellPxW, cellPxH);
    }
  }
}
