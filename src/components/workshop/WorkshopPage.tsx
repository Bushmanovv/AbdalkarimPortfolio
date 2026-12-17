"use client";

import { useState } from "react";

import { SESSION_KEY } from "@/components/boot/session";
import { asset } from "@/lib/site";

import { WorkshopView } from "./WorkshopView";

/**
 * /workshop — the room, full screen. Using the computer (the CRT or the
 * tower) glides the camera to the screen, fades to black and boots into
 * KARIM.OS: the session's "already booted" flag is cleared first, so the
 * original boot cinematic plays and lands on the desktop.
 */
export function WorkshopPage() {
  const [leaving, setLeaving] = useState(false);

  const boot = () => {
    if (leaving) return;
    setLeaving(true);
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      /* private mode: the boot may be skipped, the desktop still loads */
    }
    window.setTimeout(() => window.location.assign(asset("/")), 700);
  };

  return (
    <main className="fixed inset-0 bg-[#07090b]">
      <h1 className="sr-only">Workshop — a 3D workbench</h1>
      <WorkshopView onComputer={boot} paused={leaving} />
      <a
        href={asset("/")}
        className="absolute right-3 top-3 border border-line bg-bg/80 px-2.5 py-1 font-mono text-[11px] text-fg-secondary transition-colors hover:border-line-strong hover:text-fg"
      >
        skip to KARIM.OS →
      </a>
      <div
        aria-hidden={!leaving}
        className={`pointer-events-none absolute inset-0 flex items-center justify-center bg-black font-mono text-[12px] text-term-green transition-opacity duration-700 ${leaving ? "opacity-100" : "opacity-0"}`}
      >
        {leaving ? "booting KARIM.OS…" : null}
      </div>
    </main>
  );
}
