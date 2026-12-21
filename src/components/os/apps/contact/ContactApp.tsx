"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";

import { profile } from "@/data/profile";
import { cn } from "@/lib/utils";
import { CHANNELS, hebronClock, linkPath, RADAR, type Channel, type ChannelId } from "@/os/contact-model";

import { useDesktop } from "../../DesktopProvider";
import { OsIcon, type Glyph } from "../../icons";
import { useWindow } from "../../window-context";
import { openChannel } from "./contact-ui";
import { Radar } from "./Radar";

/**
 * CONTACT — the connection interface (approved reference, 2026-12-21).
 *
 *   header   / LET'S CONNECT. · one line
 *   identity name and title ── radar with the official crane ── availability
 *   channels Email · LinkedIn · GitHub · Contact Card (each exactly once)
 *   footer   Ramallah, Palestine · local time (Asia/Hebron)
 *
 * A channel opens its panel in a native popup window (ChannelDetail.tsx);
 * nothing else is permanently on screen. Hovering a channel sends a small
 * signal from the radar to it; selecting one lights the connection briefly.
 */

const ICON: Record<ChannelId, Glyph> = { email: "contact", linkedin: "linkedin", github: "github", card: "idcard" };

const subscribeVisibility = (cb: () => void) => {
  document.addEventListener("visibilitychange", cb);
  return () => document.removeEventListener("visibilitychange", cb);
};

/** The Asia/Hebron clock, refreshed on the minute. */
function useClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      const d = new Date();
      setNow(d);
      t = setTimeout(tick, 60_000 - (d.getTime() % 60_000) + 50);
    };
    tick();
    return () => clearTimeout(t);
  }, []);
  return now ? hebronClock(now) : null;
}

export default function ContactApp() {
  const desktop = useDesktop();
  const win = useWindow();
  const pageHidden = useSyncExternalStore(subscribeVisibility, () => document.hidden, () => false);
  const paused = !win.visible || pageHidden;
  const clock = useClock();

  const content = useRef<HTMLDivElement>(null);
  const radar = useRef<SVGSVGElement>(null);
  const tiles = useRef(new Map<ChannelId, HTMLButtonElement>());
  const [links, setLinks] = useState<Partial<Record<ChannelId, { d: string; length: number }>>>({});
  const [hover, setHover] = useState<ChannelId | null>(null);
  const [flash, setFlash] = useState<{ id: ChannelId; n: number } | null>(null);

  const popup = desktop.state.windows.find((w) => w.app === "channel" && !w.minimized);

  // Connections from the bottom of the radar to each tile in the first row.
  const measure = useCallback(() => {
    const box = content.current?.getBoundingClientRect();
    const r = radar.current?.getBoundingClientRect();
    if (!box || !r) return;
    const from = { x: r.x - box.x + r.width / 2, y: r.y - box.y + (r.height * (RADAR.cy + RADAR.rings[3])) / RADAR.h };
    const tops = [...tiles.current.values()].map((t) => t.getBoundingClientRect().y);
    const firstRow = Math.min(...tops);
    const next: typeof links = {};
    tiles.current.forEach((t, id) => {
      const b = t.getBoundingClientRect();
      if (b.y - firstRow > 8) return;
      next[id] = linkPath({ x: Math.round(from.x), y: Math.round(from.y) }, { x: Math.round(b.x - box.x + b.width / 2), y: Math.round(b.y - box.y) });
    });
    setLinks(next);
  }, []);

  useLayoutEffect(() => {
    measure();
    const ro = new ResizeObserver(measure);
    if (content.current) ro.observe(content.current);
    return () => ro.disconnect();
  }, [measure]);

  const select = (c: Channel, el: HTMLElement) => {
    setFlash((f) => ({ id: c.id, n: (f?.n ?? 0) + 1 }));
    openChannel(desktop, c.id, el);
  };

  return (
    <div className="@container/ct h-full overflow-y-auto overscroll-contain bg-bg font-mono font-[450] text-fg" data-contact="">
      <div ref={content} className="relative mx-auto flex min-h-full max-w-[80rem] flex-col px-5 pb-4 pt-6 @[48rem]/ct:px-10 @[48rem]/ct:pt-7">
        {/* radar → tile connections (behind everything interactive) */}
        <svg className={cn("pointer-events-none absolute inset-0 size-full overflow-visible", paused && "ct-paused")} aria-hidden fill="none" data-links="">
          {CHANNELS.map((c) => {
            const l = links[c.id];
            if (!l) return null;
            const style = { "--len": `${l.length}px` } as CSSProperties;
            return (
              <g key={c.id} stroke={c.color} strokeLinecap="round">
                <g className="ct-link" data-on={hover === c.id ? "" : undefined} data-link={c.id}>
                  <path d={l.d} strokeOpacity={0.3} strokeWidth={1} />
                  <path d={l.d} strokeWidth={2.4} className="ct-link-signal" style={style} />
                </g>
                <path
                  key={flash?.id === c.id ? flash.n : 0}
                  d={l.d}
                  strokeWidth={1.6}
                  className="ct-link-flash"
                  data-flash={flash?.id === c.id ? "" : undefined}
                  onAnimationEnd={() => setFlash(null)}
                />
              </g>
            );
          })}
        </svg>

        <header className="relative text-center">
          <h1 className="text-[30px] font-bold leading-none tracking-[0.06em] @[48rem]/ct:text-[44px]">
            <span aria-hidden className="mr-3 text-term-green drop-shadow-[0_0_8px_rgb(57_255_136/0.45)]">/</span>
            LET&rsquo;S CONNECT.
          </h1>
          <p className="mx-auto mt-3 max-w-[92ch] text-[12.5px] leading-[19px] text-fg/80 @[48rem]/ct:text-[14px]">
            Open to engineering opportunities, technical collaborations and interesting projects.
          </p>
        </header>

        {/* identity */}
        <div className="relative mt-4 grid items-center @[58rem]/ct:mt-2 @[58rem]/ct:grid-cols-[1fr_auto_1fr]">
          <div className="hidden min-w-0 items-center justify-end @[58rem]/ct:flex">
            <div className="min-w-0 -translate-y-4 pr-3">
              <p className="whitespace-nowrap text-[21px] font-bold text-fg @[72rem]/ct:text-[23px]">{profile.name}</p>
              <p className="mt-1.5 whitespace-nowrap pl-0.5 text-[14px] text-fg/80 @[72rem]/ct:text-[15px]">{profile.primaryTitle}</p>
            </div>
            <Connector side="left" />
          </div>

          <Radar ref={radar} paused={paused} className="mx-auto w-[min(24rem,80cqw)] @[58rem]/ct:w-[clamp(17rem,29cqw,25rem)]" />

          <div className="hidden min-w-0 items-center @[58rem]/ct:flex">
            <Connector side="right" />
            <div className="min-w-0 -translate-y-4 pl-3">
              <p className="flex items-center gap-2.5 whitespace-nowrap text-[14px] text-term-green @[72rem]/ct:text-[15px]">
                <span aria-hidden className="size-2.5 rounded-full bg-term-green shadow-[0_0_8px_rgb(57_255_136/0.7)]" />
                {profile.status}
              </p>
              <p className="mt-2.5 whitespace-nowrap text-[11.5px] text-fg/75 @[72rem]/ct:text-[12px]">Software · Systems · AI · Infrastructure</p>
            </div>
          </div>

          {/* narrow windows: the same two lines under the radar */}
          <div className="mt-2 grid gap-3 text-center @[30rem]/ct:grid-cols-2 @[58rem]/ct:hidden">
            <div>
              <p className="text-[18px] font-bold text-fg">{profile.name}</p>
              <p className="mt-1 text-[13px] text-fg/80">{profile.primaryTitle}</p>
            </div>
            <div>
              <p className="flex items-center justify-center gap-2 text-[13px] text-term-green">
                <span aria-hidden className="size-2 rounded-full bg-term-green" />
                {profile.status}
              </p>
              <p className="mt-1.5 text-[11.5px] text-fg/75">Software · Systems · AI · Infrastructure</p>
            </div>
          </div>
        </div>

        {/* channels */}
        <ul className="relative mt-6 grid grid-cols-2 gap-3 @[46rem]/ct:mt-7 @[46rem]/ct:grid-cols-4 @[46rem]/ct:gap-5 @[64rem]/ct:gap-7" aria-label="Contact channels">
          {CHANNELS.map((c) => (
            <li key={c.id}>
              <button
                ref={(el) => {
                  if (el) tiles.current.set(c.id, el);
                  else tiles.current.delete(c.id);
                }}
                type="button"
                className="ct-tile relative block h-[124px] w-full text-center @[46rem]/ct:h-[140px] @[64rem]/ct:h-[150px]"
                style={{ "--c": c.color } as CSSProperties}
                onMouseEnter={() => setHover(c.id)}
                onMouseLeave={() => setHover((h) => (h === c.id ? null : h))}
                onFocus={() => setHover(c.id)}
                onBlur={() => setHover((h) => (h === c.id ? null : h))}
                onClick={(e) => select(c, e.currentTarget)}
                aria-haspopup="dialog"
                aria-label={`${c.label} — ${c.sub}`}
                data-on={popup?.arg === c.id ? "" : undefined}
                data-channel={c.id}
              >
                <span aria-hidden className="ct-cut ct-edge absolute inset-0" />
                <span aria-hidden className="ct-cut ct-face absolute inset-[1.5px]" />
                <span className="relative flex h-full flex-col items-center justify-center gap-1.5 px-3" style={{ color: c.color }}>
                  <OsIcon name={ICON[c.id]} size={40} strokeWidth={c.id === "linkedin" ? 2.6 : 1.6} />
                  <span className="mt-1 text-[16px] font-bold text-fg @[64rem]/ct:text-[18px]">{c.label}</span>
                  <span className="text-[11px] text-fg/75 @[64rem]/ct:text-[12.5px]">{c.sub}</span>
                  <OsIcon name={c.corner === "arrow" ? "arrow" : "download"} size={20} strokeWidth={1.8} className="absolute right-4 top-3.5" />
                </span>
              </button>
            </li>
          ))}
        </ul>

        {/* footer */}
        <footer className="relative mt-auto pt-5">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-y border-term-green/25 px-3 py-3.5 text-[13px] text-fg/90 @[48rem]/ct:px-5">
            <span className="flex items-center gap-3">
              <OsIcon name="pin" size={20} className="text-term-green" />
              {profile.location}
            </span>
            <span aria-hidden className="hidden h-5 w-px bg-line-strong @[36rem]/ct:block" />
            <span className="flex items-center gap-3" data-clock={clock?.zone ?? ""}>
              <OsIcon name="clock" size={20} className="text-term-green" />
              {clock ? (
                <span>
                  <time className="tabular-nums">{clock.time}</time>
                  <span className="text-fg/70">
                    {" "}
                    · {clock.zone} ({clock.offset})
                  </span>
                </span>
              ) : (
                <span className="text-fg/60">Asia/Hebron</span>
              )}
            </span>
            <span aria-hidden className="ml-auto hidden gap-1.5 @[36rem]/ct:flex">
              {[0, 1, 2, 3, 4].map((i) => (
                <span key={i} className="h-4 w-2 -skew-x-[30deg] bg-term-green/35" />
              ))}
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}

/** The schematic line from a side text to the radar's horizontal axis. */
function Connector({ side }: { side: "left" | "right" }) {
  return (
    <svg
      viewBox="0 0 120 40"
      preserveAspectRatio="none"
      className="h-10 w-[clamp(3.5rem,8cqw,7.5rem)] shrink-0 translate-y-[19px]"
      aria-hidden
      fill="none"
    >
      <path
        d={side === "left" ? "M0 2H46L76 39H120" : "M0 39H44L74 2H120"}
        stroke="var(--color-term-green)"
        strokeOpacity={0.55}
        strokeWidth={1.2}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
