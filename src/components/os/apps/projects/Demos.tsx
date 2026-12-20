"use client";

import { useState } from "react";

import { isAppId } from "@/os/apps";
import { queueTerminalCommand } from "@/os/demo-bus";
import type { Demo } from "@/types";

import { useDesktop } from "../../DesktopProvider";
import { MediaViewer } from "./MediaViewer";

/**
 * Registered demonstrations and how each one launches:
 *
 *  terminal       a new Terminal window types `command` (os/demo-bus)
 *  app            opens desktop app `app` with `arg`
 *  visualization  the same, for an in-OS visualisation app
 *  video          a local video in the media viewer (never autoplayed)
 *  external       a live demo in a new tab
 *
 * Simulations are labelled as such, so nobody mistakes a browser
 * simulation for a connection to real hardware.
 */
const KIND: Record<Demo["kind"], { label: string; action: string }> = {
  terminal: { label: "Terminal", action: "Open in Terminal" },
  app: { label: "Desktop app", action: "Open" },
  visualization: { label: "Visualisation", action: "Open" },
  video: { label: "Video", action: "Play" },
  external: { label: "Live demo", action: "Open demo ↗" },
};

export function Demos({ demos }: { demos: Demo[] }) {
  const desktop = useDesktop();
  const [video, setVideo] = useState<Demo | null>(null);
  if (!demos.length) return null;

  const launch = (d: Demo, opener: HTMLElement) => {
    switch (d.kind) {
      case "terminal":
        queueTerminalCommand(d.command!);
        desktop.launch("terminal", { opener });
        break;
      case "app":
      case "visualization":
        if (d.app && isAppId(d.app)) desktop.launch(d.app, { arg: d.arg, opener });
        break;
      case "video":
        setVideo(d);
        break;
      case "external":
        window.open(d.href, "_blank", "noopener,noreferrer");
        break;
    }
  };

  return (
    <>
      <ul className="space-y-3" data-demos="">
        {demos.map((d) => (
          <li key={d.id} className="flex flex-wrap items-start gap-x-5 gap-y-2 border border-line/60 bg-bg-secondary/50 p-4" data-demo={d.id}>
            <div className="min-w-0 flex-1 basis-64">
              <p className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-fg-muted">
                <span>{KIND[d.kind].label}</span>
                {d.simulated ? (
                  <span className="border border-term-cyan/40 px-1.5 py-px text-term-cyan" data-simulated="">
                    Simulation · no hardware connection
                  </span>
                ) : null}
              </p>
              <p className="mt-1.5 font-sans text-[14.5px] font-medium text-fg">{d.label}</p>
              {d.description ? <p className="mt-1 max-w-[36rem] font-sans text-[13px] leading-[1.55] text-fg/70">{d.description}</p> : null}
              {d.command ? <p className="mt-2 font-mono text-[12px] text-term-green/90">$ {d.command}</p> : null}
            </div>
            <button
              type="button"
              onClick={(e) => launch(d, e.currentTarget)}
              data-demo-launch={d.kind}
              className="min-h-9 border border-term-green/50 px-3 font-mono text-[12px] text-term-green transition-colors hover:bg-term-green/[0.08]"
            >
              {KIND[d.kind].action}
            </button>
          </li>
        ))}
      </ul>
      {video?.src ? (
        <MediaViewer
          items={[{ kind: "video", src: video.src, poster: video.poster, alt: video.label, caption: video.description }]}
          start={0}
          onClose={() => setVideo(null)}
        />
      ) : null}
    </>
  );
}
