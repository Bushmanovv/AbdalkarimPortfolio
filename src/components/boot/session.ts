/**
 * Replay policy — unchanged from the original overlay:
 *   - first home-page visit in a browser session: full boot
 *   - internal navigation / returning home / refresh: no replay
 *   - new browser session: full boot again
 *   - reduced motion: never
 *
 * Plus a review-only override, `?boot=preview`, which replays on every load.
 * It is honoured only in `next dev`, or in a build made with
 * NEXT_PUBLIC_BOOT_PREVIEW=1 — never in a normal production build.
 *
 * The inline <head> script in app/layout.tsx mirrors this decision before
 * first paint; keep the two in step.
 */

export const SESSION_KEY = "portfolio:booted";
export const PREVIEW_PARAM = "boot";
export const PREVIEW_VALUE = "preview";

export const previewAllowed =
  process.env.NODE_ENV === "development" ||
  process.env.NEXT_PUBLIC_BOOT_PREVIEW === "1";

export function isPreviewRequest(search: string, allowed: boolean): boolean {
  if (!allowed) return false;
  try {
    return new URLSearchParams(search).get(PREVIEW_PARAM) === PREVIEW_VALUE;
  } catch {
    return false;
  }
}

export interface BootDecisionInput {
  reducedMotion: boolean;
  alreadyBooted: boolean;
  preview: boolean;
}

export function shouldBoot({ reducedMotion, alreadyBooted, preview }: BootDecisionInput): boolean {
  if (reducedMotion) return false;
  if (preview) return true;
  return !alreadyBooted;
}

/** `&tune=1` alongside `?boot=preview` opens the tuning panel (review builds
 *  only). The cinematic then holds on its last frame instead of completing. */
export function isTuneRequest(search: string, allowed: boolean): boolean {
  if (!allowed) return false;
  try {
    const p = new URLSearchParams(search);
    return p.get(PREVIEW_PARAM) === PREVIEW_VALUE && p.has("tune") && p.get("tune") !== "0";
  } catch {
    return false;
  }
}

/** `&preset=silk|hyperspace|ocean` (review builds only). */
export function presetParam(search: string, allowed: boolean): string | null {
  if (!allowed) return null;
  try {
    return new URLSearchParams(search).get("preset");
  } catch {
    return null;
  }
}
