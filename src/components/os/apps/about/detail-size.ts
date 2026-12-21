/** Width of the engineering detail window on a desktop (reference: 460–500). */
export const DETAIL_WIDTH = 460;

/** Last fitted height per discipline, so the next opening is placed with
 *  the right size before it is measured. */
const heights = new Map<string, number>();

export function detailHeight(id: string): number {
  return heights.get(id) ?? 540;
}

export function rememberDetailHeight(id: string, h: number) {
  heights.set(id, h);
}

/** The About Me area the window was placed in, so the height fit keeps it
 *  inside that window where it can. */
let bounds: { x: number; y: number; w: number; h: number } | null = null;

export function setDetailBounds(b: typeof bounds) {
  bounds = b;
}

export function detailBounds() {
  return bounds;
}
