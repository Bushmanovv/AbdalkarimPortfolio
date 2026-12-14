"use client";

/**
 * Interactive 3D ASCII avatar.
 *
 * Pipeline, per rendered frame:
 *   1. three.js renders the personal GLB into an off-screen WebGL canvas at
 *      2× the character grid (sRGB output, transparent background);
 *   2. that canvas is box-downsampled into a cols × rows 2D canvas, so every
 *      sample is one character cell;
 *   3. `toGlyphs` (./ascii.ts) maps luma → local contrast → normalised tone →
 *      a glyph from the density ramp and a shade of terminal green;
 *   4. glyphs are blitted from a pre-rendered atlas onto the visible canvas.
 *
 * Every visible mark is a real glyph. There is no photo, video or particle
 * layer, and nothing moves unless the visitor moves it (idle rotation is
 * opt-in). Frames are rendered on demand only: on drag, key press, resize,
 * mode change, or while an eased transition / opt-in idle spin is running.
 */

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

import {
  PITCH_LIMIT,
  RAMP,
  SHADES,
  type ToneLut,
  buildToneLut,
  clamp,
  toGlyphs,
  yawPerPixel,
} from "./ascii";

export interface AsciiAvatarProps {
  /** Public URL of the personal GLB (already base-path prefixed). */
  src: string;
  /** Yaw (radians) that turns the model to face the camera. */
  frontYaw?: number;
  /** Opt-in idle spin, one revolution per 36 s. Off by default. */
  autoRotate?: boolean;
  /**
   * false = show the plain shaded 3D model instead of ASCII, for reviewing
   * the model's likeness. Interaction and framing are identical.
   */
  ascii?: boolean;
  /** Called when the model or WebGL is unavailable; the parent hides us. */
  onUnavailable?: (reason: string) => void;
}

interface Api {
  rotate: (dx: number, dy: number) => void;
  setFace: (on: boolean) => void;
  /** Default view: portrait framing, facing front, level. */
  reset: () => void;
}

/** Character cell, CSS px. Small enough to hold eyes, brows and beard edge
 *  in the portrait view; never below MIN_CELL device px, so every mark stays
 *  a legible glyph. */
const CELL_W = 2.1;
const CELL_H = 3.5;
const MIN_CELL_W = 3;
const MIN_CELL_H = 5;
/** Glyphs are drawn slightly taller than the font's cap height so rows
 *  touch: the face reads as tone, not as ruled lines. */
const GLYPH_STRETCH_Y = 1.22;
/** Upper bound on cells per frame; touch devices get a lower budget. */
const MAX_CELLS_DESKTOP = 46_000;
const MAX_CELLS_TOUCH = 24_000;
const REVOLUTION_S = 36;
/** Portrait ↔ full-body camera move. */
const MODE_TRANSITION_MS = 700;
/** Model is normalised to 2 units tall, centred on the origin. */
const BODY_RADIUS = 0.24;
const HEAD_RADIUS = 0.09;

/** Ease-in-out cubic: the camera starts and settles gently. */
const ease = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export default function AsciiAvatar({
  src,
  frontYaw = 0,
  autoRotate = false,
  ascii = true,
  onUnavailable,
}: AsciiAvatarProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const apiRef = useRef<Api | null>(null);
  const unavailableRef = useRef(onUnavailable);
  useEffect(() => {
    unavailableRef.current = onUnavailable;
  }, [onUnavailable]);

  const [ready, setReady] = useState(false);
  /** Portrait (head and shoulders) is the default view. */
  const [face, setFace] = useState(true);
  const faceRef = useRef(setFace);

  useEffect(() => {
    const host = hostRef.current;
    const out = canvasRef.current;
    if (!host || !out) return;
    const fail = (reason: string) => unavailableRef.current?.(reason);

    const ctx = out.getContext("2d");
    const sample = document.createElement("canvas");
    const sampleCtx = sample.getContext("2d", { willReadFrequently: true });
    if (!ctx || !sampleCtx) return fail("canvas-2d");

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        premultipliedAlpha: false,
        powerPreference: "low-power",
      });
    } catch {
      return fail("webgl");
    }
    renderer.setPixelRatio(1);
    if (!ascii) {
      const gl = renderer.domElement;
      gl.setAttribute("aria-hidden", "true");
      gl.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
      host.appendChild(gl);
    }
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;

    // ── Scene: soft, mostly frontal light so the skin texture (brows, eyes,
    //    beard, hairline) carries the face; a gentle key from the upper left
    //    models the nose and cheekbones, and a low rim holds the outline
    //    without lighting the top of the head.
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 40);
    const pivot = new THREE.Group();
    scene.add(pivot);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x4a4a4a, 0.85));
    const key = new THREE.DirectionalLight(0xffffff, 1.55);
    key.position.set(-1.6, 1.4, 5);
    const fill = new THREE.DirectionalLight(0xffffff, 0.85);
    fill.position.set(2.2, 0.3, 4);
    const rim = new THREE.DirectionalLight(0xffffff, 0.45);
    rim.position.set(0, 0.6, -5);
    camera.add(key, fill, rim); // lights follow the viewer, not the model
    scene.add(camera);

    // ── Mutable render state (never React state).
    let dead = false;
    let loaded = false;
    let visible = true;
    let raf = 0;
    let lastT = 0;
    let yaw = frontYaw;
    let pitch = 0;
    let spinning = autoRotate;
    let blend = 1; // 0 = full body, 1 = face (the default view)
    let blendTarget = 1;
    let halfWidth = 0.5;
    let head = { x: 0, z: 0, y: 0.86 };

    let cssW = 1, cssH = 1, dpr = 1;
    let cols = 1, rows = 1, cellW = 3, cellH = 5, offX = 0, offY = 0, ss = 2;
    let glyphs = new Int8Array(1);
    let shades = new Uint8Array(1);
    let scratch = new Float32Array(2);
    let atlas: HTMLCanvasElement | null = null;
    let lut: ToneLut | undefined;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const coarse = window.matchMedia("(pointer: coarse)");
    if (reduceMotion.matches) spinning = false;

    function buildAtlas() {
      const a = document.createElement("canvas");
      a.width = cellW * RAMP.length;
      a.height = cellH * SHADES.length;
      const c = a.getContext("2d")!;
      const family = getComputedStyle(host!).fontFamily || "monospace";
      const size = Math.min(cellH * 0.98, cellW / 0.6) / GLYPH_STRETCH_Y;
      c.font = `500 ${size}px ${family}`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      SHADES.forEach((shade, s) => {
        c.fillStyle = shade;
        for (let g = 1; g < RAMP.length; g++) {
          c.save();
          c.translate(g * cellW + cellW / 2, s * cellH + cellH / 2);
          c.scale(1, GLYPH_STRETCH_Y);
          c.fillText(RAMP[g], 0, size * 0.04);
          c.restore();
        }
      });
      atlas = a;

      // Measure each glyph's real ink at this cell size (brightest row of the
      // atlas, alpha only) for the calibrated tone table.
      const brightest = SHADES.length - 1;
      const ink = c.getImageData(0, brightest * cellH, cellW * RAMP.length, cellH).data;
      const coverage = RAMP.split("").map((_, g) => {
        let sum = 0;
        for (let y = 0; y < cellH; y++) {
          for (let x = g * cellW; x < (g + 1) * cellW; x++) {
            sum += ink[(y * cellW * RAMP.length + x) * 4 + 3];
          }
        }
        return g === 0 ? 0 : sum / (255 * cellW * cellH);
      });
      lut = buildToneLut(coverage, SHADES.length);
    }

    function frame() {
      const aspect = cssW / cssH;
      const k = ease(blend);
      // Full body: whole figure plus a little air; widen if the pose is wide.
      const bodyH = Math.max(2.08, (halfWidth * 2.16) / aspect);
      // Face: head and a hint of collar.
      const faceH = Math.max(0.5, 0.36 / aspect);
      const height = bodyH + (faceH - bodyH) * k;
      // Head offset turns with the model so the face stays centred.
      const hx = head.x * Math.cos(yaw) + head.z * Math.sin(yaw);
      return { height, aspect, x: hx * k, y: (head.y - 0.04) * k };
    }

    function resize() {
      const r = host!.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) return;
      cssW = r.width;
      cssH = r.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      out!.width = Math.round(cssW * dpr);
      out!.height = Math.round(cssH * dpr);

      // Integer device-pixel cells keep glyphs crisp (no resampling on blit).
      let cw = Math.max(MIN_CELL_W, Math.round(CELL_W * dpr));
      let ch = Math.max(MIN_CELL_H, Math.round(CELL_H * dpr));
      const budget = coarse.matches ? MAX_CELLS_TOUCH : MAX_CELLS_DESKTOP;
      while (Math.floor(out!.width / cw) * Math.floor(out!.height / ch) > budget) {
        cw += 1;
        ch = Math.round(cw * (CELL_H / CELL_W));
      }
      cellW = cw;
      cellH = ch;
      cols = Math.floor(out!.width / cw);
      rows = Math.floor(out!.height / ch);
      offX = Math.floor((out!.width - cols * cw) / 2);
      offY = Math.floor((out!.height - rows * ch) / 2);
      // Supersampling per cell: 3×3 renders keep thin features (lash line,
      // brow) from aliasing into single bright or dark cells.
      const cells = cols * rows;
      ss = cells > 40_000 ? 1 : cells > 30_000 ? 2 : 3;

      sample.width = cols;
      sample.height = rows;
      if (ascii) renderer.setSize(cols * ss, rows * ss, false);
      else renderer.setSize(out!.width, out!.height, false);
      glyphs = new Int8Array(cols * rows);
      shades = new Uint8Array(cols * rows);
      scratch = new Float32Array(cols * rows * 2);
      buildAtlas();
      schedule();
    }

    function schedule() {
      if (!raf && !dead && loaded && visible && !document.hidden) {
        raf = requestAnimationFrame(tick);
      }
    }

    function tick(now: number) {
      raf = 0;
      if (dead || !loaded || !visible || document.hidden) return;
      const dt = lastT ? Math.min((now - lastT) / 1000, 0.05) : 0;
      lastT = now;
      let again = false;

      if (spinning) {
        yaw += (dt * Math.PI * 2) / REVOLUTION_S;
        again = true;
      }
      if (blend !== blendTarget) {
        if (reduceMotion.matches) blend = blendTarget;
        else {
          const step = (dt * 1000) / MODE_TRANSITION_MS || 1 / 60;
          blend = blendTarget > blend
            ? Math.min(blendTarget, blend + step)
            : Math.max(blendTarget, blend - step);
        }
        again = blend !== blendTarget;
      }

      draw();
      if (again) schedule();
      else lastT = 0;
    }

    function draw() {
      pivot.rotation.y = yaw;
      const f = frame();
      camera.left = (-f.height * f.aspect) / 2;
      camera.right = (f.height * f.aspect) / 2;
      camera.top = f.height / 2;
      camera.bottom = -f.height / 2;
      camera.position.set(f.x, f.y + 8 * Math.sin(pitch), 8 * Math.cos(pitch));
      camera.lookAt(f.x, f.y, 0);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      if (!ascii) return; // model preview: the WebGL canvas itself is shown

      // Same task as the render, so the drawing buffer is still intact.
      sampleCtx!.imageSmoothingEnabled = true;
      sampleCtx!.imageSmoothingQuality = "high";
      sampleCtx!.clearRect(0, 0, cols, rows);
      sampleCtx!.drawImage(renderer.domElement, 0, 0, cols, rows);
      const rgba = sampleCtx!.getImageData(0, 0, cols, rows).data;

      // Portrait: tones are normalised on the face window (the head sits in
      // the upper middle of the frame), so the white shirt and dark suit
      // can't compress the range the face needs.
      const focus = blend > 0.5
        ? {
            x0: Math.floor(cols * 0.28), x1: Math.ceil(cols * 0.72),
            y0: Math.floor(rows * 0.2), y1: Math.ceil(rows * 0.66),
          }
        : undefined;
      toGlyphs(
        rgba, cols, rows,
        // Full body: a slightly lifted gamma keeps the dark suit's folds legible.
        { sharpen: 0.35 + 0.25 * blend, gamma: 0.85 + 0.15 * blend, focus, lut },
        glyphs, shades, scratch,
      );

      ctx!.clearRect(0, 0, out!.width, out!.height);
      if (!atlas) return;
      for (let y = 0; y < rows; y++) {
        const dy = offY + y * cellH;
        for (let x = 0; x < cols; x++) {
          const i = y * cols + x;
          const g = glyphs[i];
          if (g < 0) continue;
          ctx!.drawImage(
            atlas,
            g * cellW, shades[i] * cellH, cellW, cellH,
            offX + x * cellW, dy, cellW, cellH,
          );
        }
      }
    }

    // ── Public controls.
    const rotate = (dx: number, dy: number) => {
      spinning = false;
      const f = frame();
      const radius = BODY_RADIUS + (HEAD_RADIUS - BODY_RADIUS) * ease(blend);
      yaw += dx * yawPerPixel(radius, f.height, cssH);
      pitch = clamp(pitch + dy * 0.004, -PITCH_LIMIT, PITCH_LIMIT);
      schedule();
    };
    apiRef.current = {
      rotate,
      setFace: (on) => {
        spinning = false;
        blendTarget = on ? 1 : 0;
        lastT = 0;
        schedule();
      },
      reset: () => {
        spinning = false;
        yaw = frontYaw;
        pitch = 0;
        blendTarget = 1;
        lastT = 0;
        faceRef.current(true);
        schedule();
      },
    };

    // ── Pointer: capture only inside the viewport. `touch-action: pan-y`
    //    (set in JSX) keeps vertical page scrolling on phones.
    let active: number | null = null;
    let px = 0, py = 0;
    const down = (e: PointerEvent) => {
      if (!loaded || active !== null) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      active = e.pointerId;
      px = e.clientX;
      py = e.clientY;
      spinning = false;
      host.setPointerCapture(e.pointerId);
      host.dataset.dragging = "true";
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== active) return;
      rotate(e.clientX - px, e.clientY - py);
      px = e.clientX;
      py = e.clientY;
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== active) return;
      active = null;
      delete host.dataset.dragging;
      if (host.hasPointerCapture(e.pointerId)) host.releasePointerCapture(e.pointerId);
    };
    const key_ = (e: KeyboardEvent) => {
      if (!loaded) return;
      const step = Math.PI / 12; // 15°
      const f = frame();
      const radius = BODY_RADIUS + (HEAD_RADIUS - BODY_RADIUS) * ease(blend);
      const px15 = step / yawPerPixel(radius, f.height, cssH);
      const map: Record<string, [number, number]> = {
        ArrowLeft: [-px15, 0],
        ArrowRight: [px15, 0],
        ArrowUp: [0, -20],
        ArrowDown: [0, 20],
      };
      const d = map[e.key];
      if (d) {
        e.preventDefault();
        rotate(d[0], d[1]);
      } else if (e.key === "Home") {
        e.preventDefault();
        apiRef.current?.reset();
      }
    };
    const onVisibility = () => {
      lastT = 0;
      schedule();
    };
    const onMotion = () => {
      if (reduceMotion.matches) spinning = false;
    };

    host.addEventListener("pointerdown", down);
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerup", up);
    host.addEventListener("pointercancel", up);
    host.addEventListener("lostpointercapture", up);
    host.addEventListener("keydown", key_);
    document.addEventListener("visibilitychange", onVisibility);
    reduceMotion.addEventListener("change", onMotion);
    document.fonts?.ready.then(() => { if (!dead) { buildAtlas(); schedule(); } });

    const ro = new ResizeObserver(resize);
    ro.observe(host);
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      lastT = 0;
      schedule();
    });
    io.observe(host);
    resize();

    // ── Load and normalise: 2 units tall, centred, head located for face mode.
    new GLTFLoader()
      .loadAsync(src)
      .then((gltf) => {
        if (dead) return disposeTree(gltf.scene);
        const root = gltf.scene;
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        const size = box.getSize(new THREE.Vector3());
        const centre = box.getCenter(new THREE.Vector3());
        if (!(size.y > 0) || !Number.isFinite(size.y)) {
          disposeTree(root);
          return fail("invalid-model");
        }
        const s = 2 / size.y;
        const holder = new THREE.Group();
        holder.add(root);
        holder.scale.setScalar(s);
        holder.position.copy(centre).multiplyScalar(-s);
        pivot.add(holder);
        pivot.updateMatrixWorld(true);
        halfWidth = (Math.max(size.x, size.z) * s) / 2;
        head = locateHead(holder);
        loaded = true;
        setReady(true);
        resize();
      })
      .catch(() => {
        if (!dead) fail("missing-model");
      });

    return () => {
      dead = true;
      apiRef.current = null;
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      host.removeEventListener("pointerdown", down);
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerup", up);
      host.removeEventListener("pointercancel", up);
      host.removeEventListener("lostpointercapture", up);
      host.removeEventListener("keydown", key_);
      document.removeEventListener("visibilitychange", onVisibility);
      reduceMotion.removeEventListener("change", onMotion);
      disposeTree(pivot);
      if (!ascii) renderer.domElement.remove();
      renderer.dispose();
      renderer.forceContextLoss();
    };
  }, [src, frontYaw, autoRotate, ascii]);

  const toggleFace = () => {
    const next = !face;
    apiRef.current?.setFace(next);
    setFace(next);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        ref={hostRef}
        tabIndex={0}
        role="group"
        aria-roledescription="3D viewer"
        aria-label="ASCII 3D avatar of Abdalkarim Dwikat. Drag, or use the arrow keys, to rotate. Home resets the view."
        className="relative min-h-0 flex-1 cursor-grab touch-pan-y select-none outline-none focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-term-green/60 data-[dragging=true]:cursor-grabbing"
      >
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-700 motion-reduce:transition-none ${ready ? "opacity-100" : "opacity-0"}`}
        />
        {!ready && (
          <p
            role="status"
            className="absolute inset-0 grid place-items-center font-mono text-[11px] text-fg-muted"
          >
            loading model…
          </p>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 font-mono text-[11px] tracking-[0.12em]">
        <button
          type="button"
          disabled={!ready}
          onClick={toggleFace}
          aria-label={face ? "Show full body" : "Show face close-up"}
          className="w-[17ch] py-1.5 text-fg-secondary transition-colors hover:text-fg disabled:opacity-40"
        >
          {face ? "[ FULL BODY ]" : "[ FACE ]"}
        </button>
        <button
          type="button"
          disabled={!ready}
          onClick={() => apiRef.current?.reset()}
          className="py-1.5 text-fg-secondary transition-colors hover:text-fg disabled:opacity-40"
        >
          [ RESET ]
        </button>
        <span aria-hidden="true" className="text-fg-muted">
          DRAG TO ROTATE
        </span>
      </div>
    </div>
  );
}

/** Head centre in pivot space: median x/z and top of the upper 14% slab. */
function locateHead(holder: THREE.Object3D): { x: number; z: number; y: number } {
  const xs: number[] = [];
  const zs: number[] = [];
  let top = -Infinity;
  const v = new THREE.Vector3();
  const pts: THREE.Vector3[] = [];
  holder.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const pos = o.geometry.getAttribute("position");
    if (!pos) return;
    const stride = Math.max(1, Math.floor(pos.count / 40_000));
    for (let i = 0; i < pos.count; i += stride) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      pts.push(v.clone());
      if (v.y > top) top = v.y;
    }
  });
  const slab = top - 0.28;
  for (const p of pts) {
    if (p.y >= slab) {
      xs.push(p.x);
      zs.push(p.z);
    }
  }
  const median = (a: number[]) => {
    if (!a.length) return 0;
    a.sort((m, n) => m - n);
    return a[a.length >> 1];
  };
  return { x: median(xs), z: median(zs), y: top - 0.13 };
}

function disposeTree(root: THREE.Object3D) {
  const textures = new Set<THREE.Texture>();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.geometry.dispose();
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      for (const value of Object.values(m)) {
        if (value instanceof THREE.Texture) textures.add(value);
      }
      m.dispose();
    }
  });
  textures.forEach((t) => {
    const img = t.image as unknown;
    t.dispose();
    if (typeof ImageBitmap !== "undefined" && img instanceof ImageBitmap) img.close();
  });
}
