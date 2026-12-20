"use client";

import { useEffect, useRef, useState } from "react";

import type { WallpaperEngineProps } from "./Wallpaper";

/**
 * ASCII SCENE — the KARIM.OS wallpaper.
 *
 * Plays "aurora fjord", a hand-made animated piece from ascii.rest
 * (https://github.com/bas3line/ascii, MIT, © 2026 bas3line): aurora curtains
 * rippling over a still fjord, with a cabin lit on the shore. The library draws
 * the piece's 200×100 character grid onto a canvas from a glyph atlas, and on
 * each frame redraws only the cells that changed. It stops while the tab is
 * hidden or off screen, and shows a still for readers who prefer reduced
 * motion. Everything runs locally: the piece is a module in the bundle, and
 * nothing is fetched from ascii.rest. Licence: public/THIRD_PARTY_NOTICES.txt.
 *
 * What this component adds:
 *  - fit: the scene covers the screen like a photo (2:1, cropped at the sides
 *    on most screens, centred a little right of the middle so the cabin stays
 *    in view);
 *  - pixel cap: the canvas's layout size is capped so it never exceeds
 *    ~4,000 device pixels across, and CSS scales it up to cover (otherwise a
 *    phone in portrait would allocate a 5,000-pixel canvas);
 *  - code split: the library and the piece (~35 KB) load after the first
 *    paint, so the desktop's first-load bundle doesn't grow; the scene fades
 *    in;
 *  - rest: one still frame while the boot cinematic plays or a window covers
 *    the whole desktop (`covered`), animation otherwise.
 */

/** Where the focus sits across the scene, 0–1. On a wide screen, a little
 *  right of the middle keeps the peaks and the cabin; a portrait phone sees a
 *  quarter of the width, centred on the cabin under the aurora. */
const FOCUS_X = 0.58;
const FOCUS_X_PORTRAIT = 0.74;
/** Device pixels across, at most, for the canvas. */
const MAX_DEVICE_PX = 4096;

function isBooting(): boolean {
  const root = document.documentElement;
  if (root.classList.contains("booting")) return true;
  const phase = root.dataset.bootPhase;
  return !!phase && phase !== "complete";
}

type Lib = {
  mount: typeof import("ascii.rest").mount;
  piece: typeof import("ascii.rest/pieces/aurora-fjord");
};

export function AsciiScene({ covered = false }: WallpaperEngineProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [lib, setLib] = useState<Lib | null>(null);
  const [booting, setBooting] = useState(true);
  const [shown, setShown] = useState(false);

  // Load the library and the piece after the first paint.
  useEffect(() => {
    let live = true;
    Promise.all([import("ascii.rest"), import("ascii.rest/pieces/aurora-fjord")]).then(
      ([{ mount }, piece]) => live && setLib({ mount, piece }),
      () => {}, // stays on the plain background
    );
    return () => {
      live = false;
    };
  }, []);

  // Follow the boot cinematic.
  useEffect(() => {
    const update = () => setBooting(isBooting());
    update();
    const mo = new MutationObserver(update);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-boot-phase"] });
    return () => mo.disconnect();
  }, []);

  // Run the piece: animated normally, one still frame while at rest. The
  // canvas is fitted now and on every resize of the desktop.
  const resting = covered || booting;
  useEffect(() => {
    const box = boxRef.current;
    if (!box || !lib) return;
    const { cols, rows, cell = 2 } = lib.piece.meta;
    const ratio = cols / (rows * cell);
    const canvas = document.createElement("canvas");
    Object.assign(canvas.style, { position: "absolute", left: "0", top: "0", transformOrigin: "0 0" });
    const fit = () => {
      const bw = box.clientWidth;
      const bh = box.clientHeight;
      const coverW = Math.max(bw, bh * ratio);
      const layoutW = Math.min(coverW, MAX_DEVICE_PX / (window.devicePixelRatio || 1));
      const focus = bh > bw ? FOCUS_X_PORTRAIT : FOCUS_X;
      const left = Math.min(0, Math.max(bw - coverW, bw / 2 - coverW * focus));
      const top = (bh - coverW / ratio) / 2;
      canvas.style.width = `${layoutW}px`;
      canvas.style.transform = `translate(${left}px, ${top}px) scale(${coverW / layoutW})`;
    };
    box.replaceChildren(canvas);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    const stop = lib.mount(canvas, lib.piece, resting ? { fps: 0 } : {});
    setShown(true);
    return () => {
      ro.disconnect();
      stop();
    };
  }, [lib, resting]);

  return (
    <div
      ref={boxRef}
      className="absolute inset-0 overflow-hidden transition-opacity duration-700"
      style={{ background: "#05080f", opacity: shown ? 1 : 0 }}
    />
  );
}
