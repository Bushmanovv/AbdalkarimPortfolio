"use client";

import type { ComponentType } from "react";

import { AsciiScene } from "./AsciiScene";

/**
 * KARIM.OS — WALLPAPER
 * ====================
 *
 * The desktop shell knows only this component and one prop. The animated
 * engine behind it is replaceable: an engine is any component that accepts
 * `WallpaperEngineProps`, draws inside its parent (absolutely positioned,
 * pointer-events none, aria-hidden), and pauses itself when `covered`.
 *
 * To swap engines, change `ENGINE` below — nothing in the shell, window
 * manager or bars depends on which one runs. The legibility scrims and the
 * edition label are shell furniture and stay regardless of the engine.
 *
 * Current engine: ASCII Scene (`./AsciiScene`), one animated scene per
 * workspace from the open-source ascii.rest library (MIT). The previous
 * engine, Digital Horizon (`./DigitalHorizon`, model in `os/horizon.ts`),
 * stays in the tree and can be put back here.
 */

export interface WallpaperEngineProps {
  /** A maximised window hides the whole wallpaper: the engine should rest. */
  covered: boolean;
  /** The active workspace, 0-based: an engine may show something different
   *  on each. */
  workspace?: number;
}

const ENGINE: ComponentType<WallpaperEngineProps> = AsciiScene;

export function Wallpaper({ covered, workspace }: WallpaperEngineProps) {
  const Engine = ENGINE;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <Engine covered={covered} workspace={workspace} />
      {/* Calms the landscape behind the icon column, so labels stay legible
          without dimming the rest of the view. */}
      <div className="absolute inset-y-0 left-0 w-56 bg-linear-to-r from-bg/85 via-bg/55 to-transparent sm:w-64" />
      <div className="absolute bottom-10 right-0 h-28 w-72 bg-[radial-gradient(ellipse_at_70%_60%,var(--color-bg)_20%,transparent_72%)] opacity-90" />
      <div className="absolute bottom-16 right-6 text-right font-mono sm:bottom-[4.5rem] sm:right-8">
        <p className="text-[13px] tracking-[0.42em] text-fg-muted/45">KARIM.OS</p>
        <p className="mt-1 text-[10px] tracking-[0.2em] text-fg-muted/35">DESKTOP EDITION</p>
      </div>
    </div>
  );
}
