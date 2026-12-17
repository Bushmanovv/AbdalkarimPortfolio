/**
 * KARIM.OS — 3D WORKSHOP ENGINE
 * =============================
 *
 * The room viewer, ported from the validated v006.1 preview
 * (`workshop/web/preview/main.js` on the feat/workshop line) without its
 * measurement and device-test harness. Same three.js version, same shader
 * adjustments, same lighting set-up — so the room looks as it did in
 * validation — but sized to a container instead of the window, and fully
 * disposable so the desktop can open and close it.
 *
 * Framework-free: React only mounts it (see WorkshopView.tsx).
 *
 * Assets come from `<base>/build/<variant>/` (scene.json, workshop.glb, HDRs,
 * lightmaps, interaction registry) and decoders from `<base>/vendor/`;
 * `scripts/workshop/sync-assets.sh` installs both.
 */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

/* ── types ───────────────────────────────────────────────────────────────── */

interface SceneConfig {
  lightmaps: Record<string, { file: string; scale: number }>;
  sky: { strength: number; mappingRotationDeg?: number[] };
  colour: { exposure: number };
  camera: string;
  cameraParams?: { lens: number; sensorWidth: number; sensorHeight: number; sensorFit: string };
  portrait?: {
    vfovDeg: number;
    positionGltf: number[];
    targetGltf: number[];
    distanceRange: [number, number];
    panXRange: [number, number];
    panYRange: [number, number];
  };
  localProbes?: { file: string; objects: string[] }[];
  specularLights?: {
    name: string;
    type: "point" | "spot";
    color: [number, number, number];
    intensity: number;
    rangeM?: number;
    angleDeg: number;
    penumbra: number;
    positionGltf: number[];
    directionGltf: number[];
  }[];
  roughnessCompensation?: Record<string, number>;
  windowBackgroundScale?: number;
}

export interface InteractionObject {
  id: string;
  label: string;
  aabbGltf: { min: number[]; max: number[] };
  focus: { camera: number[]; target: number[] };
}

export interface WorkshopOptions {
  container: HTMLElement;
  /** URL of the installed assets, e.g. `/workshop` (base path included). */
  base: string;
  coarse: boolean;
  onStatus?: (text: string) => void;
  onHover?: (object: InteractionObject | null) => void;
  /** Called after a tap/click focuses an object (the camera has arrived). */
  onActivate?: (object: InteractionObject) => void;
  /** The audio cluster (speaker/receiver) toggled; meters animate while on. */
  onPlayingChange?: (playing: boolean) => void;
}

export interface WorkshopHandle {
  variant: string;
  objects: InteractionObject[];
  goHome(): void;
  /** Glides to an object's focus camera; resolves on arrival. */
  focus(id: string): Promise<void>;
  setPaused(paused: boolean): void;
  dispose(): void;
}

export class WorkshopAssetsMissing extends Error {}

const deg = (d: number) => (d * Math.PI) / 180;

/* ── shader adjustments (global, applied once) ───────────────────────────── */

let patched = false;
function patchShaders() {
  if (patched) return;
  patched = true;
  const C = THREE.ShaderChunk as unknown as Record<string, string>;
  // Baked lightmaps carry the diffuse irradiance: environment for specular only.
  C.lights_fragment_maps = C.lights_fragment_maps.replace(
    "iblIrradiance += getIBLIrradiance( geometryNormal );",
    "#ifndef USE_LIGHTMAP\n\t\tiblIrradiance += getIBLIrradiance( geometryNormal );\n\t#endif",
  );
  // Real-time lights add specular only on lightmapped materials.
  C.lights_physical_pars_fragment = C.lights_physical_pars_fragment.replace(
    "\treflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F );",
    "\t#ifndef USE_LIGHTMAP\n\treflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F );\n\t#endif",
  );
  // Blender AgX "Medium High Contrast": contrast 1.2 in AgX log space.
  const pivot = (Math.log2(0.18) + 12.47393) / (4.026069 + 12.47393);
  C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace(
    "color = clamp( color, 0.0, 1.0 );\n\tcolor = agxDefaultContrastApprox( color );",
    `color = clamp( color, 0.0, 1.0 );\n\tcolor = clamp( ( color - ${pivot.toFixed(5)} ) * 1.2000 + ${pivot.toFixed(5)}, 0.0, 1.0 );\n\tcolor = agxDefaultContrastApprox( color );`,
  );
}

/* ── engine ──────────────────────────────────────────────────────────────── */

export async function createWorkshop(opts: WorkshopOptions): Promise<WorkshopHandle> {
  const { container, base, coarse } = opts;
  const status = opts.onStatus ?? (() => {});
  patchShaders();

  // Which variants this build has.
  const manifest = await fetch(`${base}/manifest.json`).then(
    (r) => (r.ok ? (r.json() as Promise<{ variants: string[] }>) : null),
    () => null,
  );
  if (!manifest?.variants?.length) throw new WorkshopAssetsMissing("workshop assets are not installed");
  // Variant order from the v006.1 measurements (Chrome, M1):
  //  - fine pointer: WebP "desktop" first. desktop-ktx2 downloads +14 MB
  //    (44.4 vs 29.9 MB) and renders slower (10.0 vs 8.3 ms) for no visible
  //    gain on desktop GPUs.
  //  - coarse pointer: "mobile-ktx2" first. ~188 MB GPU textures instead of
  //    ~342 MB at the same PSNR vs Blender; WebP "mobile" as the fallback.
  const preferred = coarse ? ["mobile-ktx2", "mobile"] : ["desktop", "desktop-ktx2"];
  const candidates = [...preferred, ...manifest.variants].filter(
    (v, i, a) => manifest.variants.includes(v) && a.indexOf(v) === i,
  );

  const size = () => [Math.max(1, container.clientWidth), Math.max(1, container.clientHeight)] as const;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2));
  renderer.setSize(...size());
  renderer.domElement.style.display = "block";
  renderer.domElement.style.touchAction = "none";
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene();

  const ktx2 = new KTX2Loader().setTranscoderPath(`${base}/vendor/basis/`).detectSupport(renderer);
  const draco = new DRACOLoader().setDecoderPath(`${base}/vendor/draco/`);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx2).setDRACOLoader(draco);
  const hdr = (url: string) => new HDRLoader().loadAsync(url);

  const disposeLoaders = () => {
    ktx2.dispose();
    draco.dispose();
  };

  type Loaded = {
    v: string;
    cfg: SceneConfig;
    gltf: GLTF;
    probe: THREE.DataTexture;
    sky: THREE.DataTexture;
    reg: { objects: InteractionObject[] };
    LM: Record<string, { t: THREE.Texture; scale: number }>;
    local: { file: string; objects: string[]; tex: THREE.DataTexture }[];
  };

  async function loadVariant(v: string): Promise<Loaded> {
    const u = (f: string) => `${base}/build/${v}/${f}`;
    const r = await fetch(u("scene.json"));
    if (!r.ok) throw new Error(`${v}: scene.json ${r.status}`);
    const cfg = (await r.json()) as SceneConfig;
    const tl = new THREE.TextureLoader();
    let done = 0;
    const total = 5 + Object.keys(cfg.lightmaps).length + (cfg.localProbes?.length ?? 0);
    const tick = <T,>(p: Promise<T>) =>
      p.then((x) => {
        done++;
        status(`loading the workshop… ${Math.round((done / total) * 100)}%`);
        return x;
      });
    const lms = Promise.all(
      Object.entries(cfg.lightmaps).map(async ([g, l]) => {
        const t: THREE.Texture = await tick<THREE.Texture>(
          l.file.endsWith(".ktx2") ? ktx2.loadAsync(u(l.file)) : tl.loadAsync(u(l.file)),
        );
        t.flipY = false;
        t.colorSpace = THREE.SRGBColorSpace;
        t.channel = 1;
        return [g, { t, scale: l.scale }] as const;
      }),
    );
    const [gltf, probe, sky, reg, lm, local] = await Promise.all([
      tick(loader.loadAsync(u("workshop.glb"))),
      tick(hdr(u("room_probe.hdr"))),
      tick(hdr(u("sky.hdr"))),
      tick(fetch(u("interaction-registry.json")).then((x) => x.json())),
      lms,
      Promise.all((cfg.localProbes ?? []).map(async (p) => ({ ...p, tex: await tick(hdr(u(p.file))) }))),
    ]);
    return { v, cfg, gltf, probe, sky, reg, LM: Object.fromEntries(lm), local };
  }

  let A: Loaded | null = null;
  const errors: string[] = [];
  status("loading the workshop…");
  for (const v of candidates) {
    try {
      A = await loadVariant(v);
      break;
    } catch (e) {
      errors.push(`${v}: ${String((e as Error)?.message ?? e)}`);
    }
  }
  if (!A) {
    renderer.dispose();
    renderer.domElement.remove();
    disposeLoaders();
    throw new Error(`could not load the workshop (${errors.join("; ")})`);
  }
  const { v: VARIANT, cfg, gltf, probe, sky, reg, LM, local } = A;
  renderer.toneMappingExposure = Math.pow(2, cfg.colour.exposure);

  /* materials: lightmaps, roughness compensation, local probes */
  const up = (o: THREE.Object3D | null, key: string): unknown => {
    for (let p = o; p; p = p.parent) if (p.userData && p.userData[key] !== undefined) return p.userData[key];
    return undefined;
  };
  const LMC: Record<string, THREE.Texture> = {};
  gltf.scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const g = up(o, "kos_group") as string | undefined;
    for (const m of ([] as THREE.Material[]).concat(mesh.material)) {
      const sm = m as THREE.MeshStandardMaterial;
      if (g && LM[g] && sm.aoMap) {
        const ch = sm.aoMap.channel;
        const key = `${g}:${ch}`;
        if (!LMC[key]) {
          LMC[key] = LM[g].t.clone();
          LMC[key].channel = ch;
        }
        sm.lightMap = LMC[key];
        sm.lightMapIntensity = LM[g].scale * Math.PI;
        sm.aoMap = null;
      }
      for (const [k, f] of Object.entries(cfg.roughnessCompensation ?? {})) if (m.name.startsWith(k)) sm.roughness = f;
      m.needsUpdate = true;
    }
  });
  scene.add(gltf.scene);

  const pmrem = new THREE.PMREMGenerator(renderer);
  probe.mapping = THREE.EquirectangularReflectionMapping;
  const envRT = pmrem.fromEquirectangular(probe);
  const ENV_ROT = deg(180);
  scene.environment = envRT.texture;
  scene.environmentRotation.y = ENV_ROT;
  const localRT: THREE.WebGLRenderTarget[] = [];
  for (const p of local) {
    p.tex.mapping = THREE.EquirectangularReflectionMapping;
    const rt = pmrem.fromEquirectangular(p.tex);
    localRT.push(rt);
    for (const name of p.objects)
      gltf.scene.getObjectByName(name)?.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const mats = ([] as THREE.Material[]).concat(mesh.material).map((m) => {
          const c = m.clone() as THREE.MeshStandardMaterial;
          c.envMap = rt.texture;
          c.envMapRotation.y = ENV_ROT;
          return c;
        });
        mesh.material = mats.length === 1 ? mats[0] : mats;
      });
  }
  for (const L of cfg.specularLights ?? []) {
    const col = new THREE.Color().setRGB(L.color[0], L.color[1], L.color[2], THREE.LinearSRGBColorSpace);
    const l =
      L.type === "point"
        ? new THREE.PointLight(col, L.intensity, L.rangeM || 0, 2)
        : new THREE.SpotLight(col, L.intensity, L.rangeM || 0, deg(Math.min(L.angleDeg, 89.9)), L.penumbra, 2);
    l.position.fromArray(L.positionGltf);
    l.name = L.name;
    if (l instanceof THREE.SpotLight) {
      l.target.position.fromArray(L.positionGltf).add(new THREE.Vector3().fromArray(L.directionGltf));
      scene.add(l.target);
    }
    scene.add(l);
  }
  sky.mapping = THREE.EquirectangularReflectionMapping;
  scene.background = sky;
  scene.backgroundIntensity = cfg.sky.strength * (cfg.windowBackgroundScale ?? 1);
  scene.backgroundRotation.y = deg(180 + (cfg.sky.mappingRotationDeg?.[2] ?? 0));

  /* cameras: CAM-01 (landscape) and CAM-01M (portrait) */
  let src: THREE.PerspectiveCamera | null = null;
  gltf.scene.traverse((o) => {
    if ((o as THREE.PerspectiveCamera).isCamera && o.name.startsWith(cfg.camera)) src = o as THREE.PerspectiveCamera;
  });
  gltf.scene.updateMatrixWorld(true);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.02, 200);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.rotateSpeed = coarse ? 0.45 : 1;
  controls.zoomSpeed = 0.6;
  let home: { pos: THREE.Vector3; target: THREE.Vector3; P: SceneConfig["portrait"] | null } | null = null;
  let focused = false;
  let tween: { t: number; p0: THREE.Vector3; q0: THREE.Vector3; p1: THREE.Vector3; q1: THREE.Vector3; done?: () => void } | null = null;

  function landing() {
    const [w, h] = size();
    const aspect = w / h;
    camera.aspect = aspect;
    if (aspect < 1 && cfg.portrait) {
      const P = cfg.portrait;
      camera.fov = P.vfovDeg;
      camera.position.fromArray(P.positionGltf);
      home = { pos: camera.position.clone(), target: new THREE.Vector3().fromArray(P.targetGltf), P };
    } else {
      const cp = cfg.cameraParams;
      const s = src as THREE.PerspectiveCamera | null;
      camera.fov = cp
        ? (2 * Math.atan((cp.sensorFit === "VERTICAL" ? cp.sensorHeight / 2 : cp.sensorWidth / 2 / aspect) / cp.lens) * 180) / Math.PI
        : (s?.fov ?? 50);
      if (s) s.matrixWorld.decompose(camera.position, camera.quaternion, new THREE.Vector3());
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      home = { pos: camera.position.clone(), target: camera.position.clone().addScaledVector(fwd, 2.6), P: null };
    }
    camera.updateProjectionMatrix();
    controls.target.copy(home.target);
    camera.lookAt(home.target);
    Object.assign(controls, {
      minAzimuthAngle: -Infinity,
      maxAzimuthAngle: Infinity,
      minPolarAngle: 0,
      maxPolarAngle: Math.PI,
      minDistance: 0,
      maxDistance: Infinity,
    });
    controls.update();
    const az = controls.getAzimuthalAngle();
    const pol = controls.getPolarAngle();
    const dist = camera.position.distanceTo(home.target);
    if (home.P) {
      const P = home.P;
      Object.assign(controls, { enableRotate: false, enablePan: true, screenSpacePanning: true, minDistance: P.distanceRange[0], maxDistance: P.distanceRange[1] });
      controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
      controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    } else {
      Object.assign(controls, {
        enableRotate: true,
        enablePan: false,
        minAzimuthAngle: az - 0.35,
        maxAzimuthAngle: az + 0.35,
        minPolarAngle: pol - 0.16,
        maxPolarAngle: pol + 0.12,
        minDistance: 1.2,
        maxDistance: dist,
      });
      controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
      controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    }
  }
  landing();

  // Portrait: keep the slide on the desk and parallel to the wall.
  const clampV = new THREE.Vector3();
  controls.addEventListener("change", () => {
    if (!home?.P || tween || focused) return;
    const P = home.P;
    const t = controls.target;
    clampV.set(
      THREE.MathUtils.clamp(t.x, P.panXRange[0], P.panXRange[1]) - t.x,
      THREE.MathUtils.clamp(t.y, P.panYRange[0], P.panYRange[1]) - t.y,
      home.target.z - t.z,
    );
    if (clampV.lengthSq() > 1e-10) {
      t.add(clampV);
      camera.position.add(clampV);
    }
  });

  const ro = new ResizeObserver(() => {
    renderer.setSize(...size());
    focused = false;
    tween = null;
    landing();
  });
  ro.observe(container);

  /* interaction */
  const ids = Object.fromEntries(reg.objects.map((r) => [r.id, r]));
  const box = new THREE.Box3Helper(new THREE.Box3(), 0x39ff88);
  box.visible = false;
  scene.add(box);
  const ray = new THREE.Raycaster();
  const ptr = new THREE.Vector2();
  const boxes = reg.objects.map((r) => ({
    id: r.id,
    box: new THREE.Box3(new THREE.Vector3().fromArray(r.aabbGltf.min), new THREE.Vector3().fromArray(r.aabbGltf.max)),
  }));
  const pickRay = (): string | null => {
    const hs = ray.intersectObject(gltf.scene, true);
    for (const h of hs) {
      const id = up(h.object, "kos_interaction_id") as string | undefined;
      if (id) return id;
    }
    // The lamp mesh is not raycastable in three.js: fall back to the
    // registry's bounding volumes in front of the first wall hit.
    const wall = hs[0]?.distance ?? Infinity;
    const tmp = new THREE.Vector3();
    let best: string | null = null;
    let bd = Infinity;
    for (const b of boxes) {
      const p = ray.ray.intersectBox(b.box, tmp);
      if (p) {
        const d = p.distanceTo(ray.ray.origin);
        if (d < bd && d <= wall + 0.05) {
          bd = d;
          best = b.id;
        }
      }
    }
    return best;
  };
  const pickAt = (x: number, y: number) => {
    const r = renderer.domElement.getBoundingClientRect();
    ptr.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    return pickRay();
  };
  let hovered: string | null = null;
  const showHover = (id: string | null) => {
    if (id === hovered) return;
    hovered = id;
    box.visible = !!id;
    if (id) {
      const a = ids[id].aabbGltf;
      box.box.min.fromArray(a.min);
      box.box.max.fromArray(a.max);
    }
    renderer.domElement.style.cursor = id ? "pointer" : "";
    opts.onHover?.(id ? ids[id] : null);
  };

  function focusPose(id: string) {
    const f = ids[id].focus;
    const p = new THREE.Vector3().fromArray(f.camera);
    const t = new THREE.Vector3().fromArray(f.target);
    if (camera.aspect < 1) {
      const a = ids[id].aabbGltf;
      const w = Math.hypot(a.max[0] - a.min[0], a.max[2] - a.min[2]);
      const tanH = Math.tan(deg(camera.fov) / 2) * camera.aspect;
      const need = ((w / 2) * 1.2) / tanH;
      const d = p.distanceTo(t);
      if (need > d) p.sub(t).multiplyScalar(need / d).add(t);
    }
    return { p, t };
  }

  const focus = (id: string) =>
    new Promise<void>((resolve) => {
      if (!ids[id]) return resolve();
      const f = focusPose(id);
      tween = { t: 0, p0: camera.position.clone(), q0: controls.target.clone(), p1: f.p, q1: f.t, done: resolve };
      Object.assign(controls, { minDistance: 0.2, maxDistance: Infinity, minAzimuthAngle: -Infinity, maxAzimuthAngle: Infinity });
      focused = true;
    });

  const goHome = () => {
    focused = false;
    tween = null;
    landing();
  };

  const AUDIO = new Set(["INT-03", "INT-04", "INT-05", "INT-06", "INT-07"]);
  let playing = false;

  const onMove = (ev: PointerEvent) => {
    if (ev.pointerType === "mouse") showHover(pickAt(ev.clientX, ev.clientY));
  };
  let down: { x: number; y: number; t: number } | null = null;
  const onDown = (ev: PointerEvent) => {
    down = { x: ev.clientX, y: ev.clientY, t: performance.now() };
  };
  const onUp = (ev: PointerEvent) => {
    if (!down || Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > 10 || performance.now() - down.t > 500) return;
    const id = pickAt(ev.clientX, ev.clientY);
    showHover(id);
    if (!id) return;
    if (AUDIO.has(id)) {
      playing = !playing;
      opts.onPlayingChange?.(playing);
    }
    void focus(id).then(() => opts.onActivate?.(ids[id]));
  };
  const onDbl = () => goHome();
  const el = renderer.domElement;
  el.addEventListener("pointermove", onMove);
  el.addEventListener("pointerdown", onDown);
  el.addEventListener("pointerup", onUp);
  el.addEventListener("dblclick", onDbl);

  /* animated parts: VU needles and the volume knob swing while playing */
  const needles = ["INT07_VUNeedleL", "INT07_VUNeedleR"].map((n) => gltf.scene.getObjectByName(n)).filter((o): o is THREE.Object3D => !!o);
  const knob = gltf.scene.getObjectByName("INT06_VolumeKnob") ?? null;
  const rest = new Map([...needles, ...(knob ? [knob] : [])].map((o) => [o, o.quaternion.clone()]));
  const zAxis = new THREE.Vector3(0, 0, -1);
  const q = new THREE.Quaternion();
  let level = 0; // eased 0…1 "signal"

  /* frame loop */
  let raf = 0;
  let paused = false;
  let dead = false;
  const frame = (now: number) => {
    raf = 0;
    if (dead || paused || document.hidden) return;
    if (tween) {
      tween.t = Math.min(1, tween.t + 0.025);
      const e = tween.t * tween.t * (3 - 2 * tween.t);
      camera.position.lerpVectors(tween.p0, tween.p1, e);
      controls.target.lerpVectors(tween.q0, tween.q1, e);
      if (tween.t >= 1) {
        const done = tween.done;
        tween = null;
        done?.();
      }
    }
    level += ((playing ? 1 : 0) - level) * 0.05;
    const s = Math.sin(now / 400) * 0.6 + Math.sin(now / 157) * 0.4;
    needles.forEach((n, i) => n.quaternion.copy(rest.get(n)!).multiply(q.setFromAxisAngle(zAxis, deg(20 * s * level * (i ? -1 : 1)))));
    if (knob) knob.quaternion.copy(rest.get(knob)!).multiply(q.setFromAxisAngle(zAxis, deg(10 * level)));
    controls.update();
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  };
  const wake = () => {
    if (!raf && !dead && !paused && !document.hidden) raf = requestAnimationFrame(frame);
  };
  document.addEventListener("visibilitychange", wake);
  wake();
  status("");

  return {
    variant: VARIANT,
    objects: reg.objects,
    goHome,
    focus,
    setPaused(p) {
      paused = p;
      if (p && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      wake();
    },
    dispose() {
      dead = true;
      if (raf) cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", wake);
      ro.disconnect();
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("dblclick", onDbl);
      controls.dispose();
      const textures = new Set<THREE.Texture>();
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material)
          for (const m of ([] as THREE.Material[]).concat(mesh.material)) {
            for (const v of Object.values(m)) if (v instanceof THREE.Texture) textures.add(v);
            m.dispose();
          }
      });
      [probe, sky, ...local.map((p) => p.tex), ...Object.values(LMC), ...Object.values(LM).map((l) => l.t)].forEach((t) => textures.add(t));
      textures.forEach((t) => t.dispose());
      envRT.dispose();
      localRT.forEach((rt) => rt.dispose());
      pmrem.dispose();
      disposeLoaders();
      renderer.dispose();
      renderer.forceContextLoss();
      el.remove();
    },
  };
}
