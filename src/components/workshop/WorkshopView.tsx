"use client";

import { useEffect, useRef, useState } from "react";

import { asset } from "@/lib/site";

import type { InteractionObject, WorkshopHandle } from "./engine";

/**
 * The 3D workshop, mounted into a box (a desktop window or the full-screen
 * /workshop page). three.js and the engine load only when this mounts.
 *
 * `onComputer` fires once the camera has arrived at the CRT or the computer
 * (INT-01 / INT-02): the host decides what "using the computer" means — the
 * page boots into KARIM.OS, a desktop window brings the desktop back.
 */

const COMPUTER = new Set(["INT-01", "INT-02"]);

type State =
  | { kind: "loading"; text: string }
  | { kind: "ready"; variant: string }
  | { kind: "missing" }
  | { kind: "error"; text: string };

export function WorkshopView({
  onComputer,
  paused = false,
  className,
}: {
  onComputer?: () => void;
  paused?: boolean;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const handle = useRef<WorkshopHandle | null>(null);
  const onComputerRef = useRef(onComputer);
  const [state, setState] = useState<State>({ kind: "loading", text: "loading the workshop…" });
  const [hover, setHover] = useState<InteractionObject | null>(null);
  const [playing, setPlaying] = useState(false);
  const [coarse, setCoarse] = useState(false);

  useEffect(() => {
    onComputerRef.current = onComputer;
  }, [onComputer]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let dead = false;
    const isCoarse = window.matchMedia("(pointer: coarse)").matches;
    setCoarse(isCoarse);
    (async () => {
      try {
        const engine = await import("./engine");
        if (dead) return;
        const h = await engine.createWorkshop({
          container: el,
          base: asset("/workshop"),
          coarse: isCoarse,
          onStatus: (text) => !dead && text && setState((s) => (s.kind === "loading" ? { kind: "loading", text } : s)),
          onHover: (o) => !dead && setHover(o),
          onPlayingChange: (p) => !dead && setPlaying(p),
          onActivate: (o) => {
            if (!dead && COMPUTER.has(o.id)) onComputerRef.current?.();
          },
        });
        if (dead) {
          h.dispose();
          return;
        }
        handle.current = h;
        setState({ kind: "ready", variant: h.variant });
      } catch (e) {
        if (dead) return;
        const engine = await import("./engine");
        setState(e instanceof engine.WorkshopAssetsMissing ? { kind: "missing" } : { kind: "error", text: String((e as Error)?.message ?? e) });
      }
    })();
    return () => {
      dead = true;
      handle.current?.dispose();
      handle.current = null;
    };
  }, []);

  useEffect(() => {
    handle.current?.setPaused(paused);
  }, [paused, state.kind]);

  return (
    <div className={`relative h-full w-full overflow-hidden bg-[#07090b] ${className ?? ""}`}>
      <div ref={box} className="absolute inset-0" />

      {state.kind === "loading" ? (
        <Overlay>
          <p className="text-term-green">{state.text}</p>
          <p className="mt-1 text-fg-muted">a lit, scanned workbench — first load is ~20–30 MB</p>
        </Overlay>
      ) : null}
      {state.kind === "missing" ? (
        <Overlay>
          <p className="text-term-yellow">The workshop isn&apos;t installed in this build.</p>
          <p className="mt-2 max-w-md text-fg-muted">
            Its 3D assets are kept out of the public repository while their licences are confirmed. On a development
            machine, run <code className="text-fg-secondary">scripts/workshop/sync-assets.sh</code>.
          </p>
        </Overlay>
      ) : null}
      {state.kind === "error" ? (
        <Overlay>
          <p className="text-term-red">The workshop could not start.</p>
          <p className="mt-2 max-w-md break-words text-fg-muted">{state.text}</p>
        </Overlay>
      ) : null}

      {state.kind === "ready" ? (
        <>
          {hover ? (
            <div className="pointer-events-none absolute left-3 top-3 border border-term-green/40 bg-bg/85 px-2.5 py-1 font-mono text-[11px] text-fg">
              {hover.label}
              {COMPUTER.has(hover.id) ? <span className="text-term-green"> — click to use</span> : null}
            </div>
          ) : null}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-2 bg-linear-to-t from-black/70 to-transparent px-3 pb-2 pt-6 font-mono text-[11px] text-fg-secondary">
            <span>
              {coarse ? "drag: look · pinch: zoom · tap: focus · double-tap: back" : "drag: look · click: focus · double-click: back"}
            </span>
            <span className="text-fg-muted">
              {playing ? <span className="text-term-yellow">♪ receiver on · </span> : null}
              the computer opens KARIM.OS
            </span>
          </div>
        </>
      ) : null}
    </div>
  );
}

function Overlay({ children }: { children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center font-mono text-[12px]">{children}</div>
  );
}
