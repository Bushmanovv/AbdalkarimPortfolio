"use client";

import { useEffect, useRef, useState } from "react";

import type { WallpaperEngineProps } from "./Wallpaper";

/**
 * ASCII SCENE — the KARIM.OS wallpaper.
 *
 * Each of the four workspaces has its own hand-made animated scene from
 * ascii.rest (https://github.com/bas3line/ascii, MIT, © 2026 bas3line). The
 * library draws a scene's 200×100 character grid onto a canvas from a glyph
 * atlas, and on each frame redraws only the cells that changed. It stops while
 * the tab is hidden or off screen, and shows a still for readers who prefer
 * reduced motion. Everything runs locally: the scenes are modules in the
 * bundle, and nothing is fetched from ascii.rest. Licence:
 * public/THIRD_PARTY_NOTICES.txt.
 *
 * What this component adds:
 *  - one scene a workspace, faded in when the workspace changes; each scene
 *    loads (~5 KB gzip) only when its workspace is first shown;
 *  - calm: scenes play at SPEED of their own pace, at a lower frame rate;
 *  - fit: on a wide screen the whole scene shows, a little smaller than the
 *    screen, its edges fading into its own night sky (smaller characters than
 *    a full-bleed crop). On a portrait phone it fills a band across the
 *    lower screen, centred on the scene's subject;
 *  - pixel cap: the canvas never exceeds ~4,000 device pixels across; CSS
 *    scales it up when needed;
 *  - rest: one still frame while the boot cinematic plays or a window covers
 *    the whole desktop (`covered`).
 */

type PieceModule = typeof import("ascii.rest/pieces/aurora-fjord");

interface Scene {
  load: () => Promise<PieceModule>;
  /** Where the subject sits across the scene, 0–1, for the portrait crop. */
  focus: number;
}

/** Workspace 1–4, in order. */
const SCENES: Scene[] = [
  { load: () => import("ascii.rest/pieces/aurora-fjord"), focus: 0.74 },
  { load: () => import("ascii.rest/pieces/alpine-dawn"), focus: 0.7 },
  { load: () => import("ascii.rest/pieces/night-coast"), focus: 0.3 },
  { load: () => import("ascii.rest/pieces/desert-night"), focus: 0.68 },
];

/** Play speed against the scene's own pace. */
const SPEED = 0.55;
/** Frames a second, at most. */
const FPS = 12;
/** On a wide screen: the scene's size against the largest that fits. */
const SIZE = 0.9;
/** Device pixels across, at most, for the canvas. */
const MAX_DEVICE_PX = 4096;
/** On a portrait phone: the scene's height against the screen's. */
const PORTRAIT_H = 0.6;
/** Bottom bar height, px: a wide-screen scene sits above it. */
const TASKBAR = 44;

function isBooting(): boolean {
  const root = document.documentElement;
  if (root.classList.contains("booting")) return true;
  const phase = root.dataset.bootPhase;
  return !!phase && phase !== "complete";
}

type Mount = typeof import("ascii.rest").mount;
interface Loaded {
  index: number;
  mount: Mount;
  piece: PieceModule;
}

/** The piece, played at SPEED. */
function slowed(piece: PieceModule): PieceModule {
  type Frame = ReturnType<PieceModule["default"]>;
  const make = piece.default as (options?: unknown) => Frame;
  const play = (options?: unknown): Frame => {
    const frame = make(options);
    return ((t, env) => frame(t * SPEED, env)) as Frame;
  };
  return { ...piece, default: play as PieceModule["default"] };
}

const EDGE_FADE =
  "linear-gradient(to right, transparent, #000 9%, #000 91%, transparent), linear-gradient(to bottom, transparent, #000 12%, #000 90%, transparent)";

const PORTRAIT_FADE = "linear-gradient(to bottom, transparent, #000 18%, #000 88%, transparent)";

export function AsciiScene({ covered = false, workspace = 0 }: WallpaperEngineProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [booting, setBooting] = useState(true);
  const [shown, setShown] = useState(false);
  const index = Math.min(Math.max(workspace, 0), SCENES.length - 1);

  // Load the library and this workspace's scene, after the first paint.
  useEffect(() => {
    let live = true;
    Promise.all([import("ascii.rest"), SCENES[index].load()]).then(
      ([{ mount }, piece]) => {
        if (live) setLoaded({ index, mount, piece: slowed(piece) });
      },
      () => {}, // stays on the plain background
    );
    return () => {
      live = false;
    };
  }, [index]);

  // Follow the boot cinematic.
  useEffect(() => {
    const update = () => setBooting(isBooting());
    update();
    const mo = new MutationObserver(update);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-boot-phase"] });
    return () => mo.disconnect();
  }, []);

  // Run the scene: animated normally, one still frame while at rest. The
  // canvas is fitted now and on every resize of the desktop.
  const resting = covered || booting;
  useEffect(() => {
    const box = boxRef.current;
    if (!box || !loaded) return;
    const { mount, piece, index: at } = loaded;
    const { cols, rows, cell = 2, ground = "#05080f" } = piece.meta;
    const ratio = cols / (rows * cell);
    const frame = document.createElement("div");
    frame.style.position = "absolute";
    frame.style.overflow = "hidden";
    const canvas = document.createElement("canvas");
    Object.assign(canvas.style, { position: "absolute", left: "0", top: "0", transformOrigin: "0 0" });
    frame.append(canvas);

    const fit = () => {
      const bw = box.clientWidth;
      const bh = box.clientHeight;
      let sw: number, left: number, top: number;
      if (bh > bw) {
        // Portrait: a band across the lower screen, PORTRAIT_H of its height,
        // centred on the subject and fading into the sky above and below.
        sw = Math.max(bw, bh * PORTRAIT_H * ratio);
        left = Math.min(0, Math.max(bw - sw, bw / 2 - sw * SCENES[at].focus));
        top = (bh - sw / ratio) * 0.7;
        frame.style.maskImage = PORTRAIT_FADE;
      } else {
        // Wide: the whole scene, a little smaller, centred above the taskbar.
        sw = Math.min(bw, (bh - TASKBAR) * ratio) * SIZE;
        left = (bw - sw) / 2;
        top = Math.max(0, (bh - TASKBAR - sw / ratio) / 2);
        frame.style.maskImage = EDGE_FADE;
      }
      const sh = sw / ratio;
      Object.assign(frame.style, { left: `${left}px`, top: `${top}px`, width: `${sw}px`, height: `${sh}px` });
      const layoutW = Math.min(sw, MAX_DEVICE_PX / (window.devicePixelRatio || 1));
      canvas.style.width = `${layoutW}px`;
      canvas.style.transform = `scale(${sw / layoutW})`;
    };

    box.style.background = ground;
    box.replaceChildren(frame);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    const stop = mount(canvas, piece, resting ? { fps: 0 } : { fps: FPS });
    setShown(true);
    return () => {
      ro.disconnect();
      stop();
    };
  }, [loaded, resting]);

  return (
    <div
      ref={boxRef}
      className="absolute inset-0 overflow-hidden transition-opacity duration-500"
      style={{ background: "#05080f", opacity: shown && loaded?.index === index ? 1 : 0 }}
    />
  );
}
