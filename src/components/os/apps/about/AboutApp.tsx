"use client";

import { aboutFacts, aboutText, languageSegments, LANGUAGE_SEGMENTS, outsideWork, type Discipline } from "@/data/engineering";
import { languages, profile } from "@/data/profile";
import type { AppId } from "@/os/apps";
import { TITLE_H, placeNear } from "@/os/window-manager";
import { cn } from "@/lib/utils";

import { useDesktop } from "../../DesktopProvider";
import { DETAIL_WIDTH, detailHeight, setDetailBounds } from "./detail-size";
import { EngineeringMap } from "./EngineeringMap";
import { AsciiLandscape, Brackets, CraneOutline, Panel } from "./parts";

/**
 * ABOUT ME — the identity dashboard (approved reference, 2026-12-21).
 *
 *   identity header   crane · name · title │ education · role · focus · location
 *   left column       about.txt, engineering.map
 *   right column      languages.conf, outside_work.txt
 *   footer            prompt · [ Experience ] [ Projects ] [ Resume.pdf ↗ ] [ Contact ]
 *
 * Monospace throughout (the Terminal's --font-mono). Layout follows the
 * window's width (container queries): two columns when there is room,
 * otherwise one. A discipline opens the single EngineeringDetail window,
 * beside its node, through the window manager.
 */
export function AboutApp() {
  const desktop = useDesktop();
  const detail = desktop.state.windows.find((w) => w.app === "engineering" && !w.minimized);
  const selected = detail?.arg as Discipline["id"] | undefined;

  const openDiscipline = (d: Discipline, el: HTMLElement) => {
    let rect;
    if (!desktop.compact) {
      const a = el.getBoundingClientRect();
      const host = el.closest("[data-window]")?.getBoundingClientRect();
      if (host) {
        const within = { x: host.x + 8, y: host.y + TITLE_H, w: host.width - 16, h: host.height - TITLE_H - 8 };
        setDetailBounds(within);
        rect = placeNear(
          { x: a.x, y: a.y, w: a.width, h: a.height },
          within,
          { w: DETAIL_WIDTH, h: detailHeight(d.id) },
          desktop.viewport(),
          14,
          0.62,
        );
      }
    }
    desktop.launch("engineering", { arg: d.id, opener: el, rect, title: d.name });
  };

  const open = (id: AppId) => (e: React.MouseEvent<HTMLElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    desktop.launch(id, { opener: e.currentTarget });
  };

  return (
    <div className="flex min-h-full flex-col bg-bg px-4 font-mono font-[450] text-fg @[46rem]:px-5">
      {/* ── identity header ─────────────────────────────────────────── */}
      <header className="grid gap-x-10 gap-y-4 border-b border-term-green/30 py-4 @[56rem]:grid-cols-[minmax(0,0.92fr)_1px_minmax(0,1fr)] @[56rem]:items-center">
        <div className="flex items-center gap-5 @[46rem]:gap-6">
          <Brackets className="grid h-[64px] w-[118px] shrink-0 place-items-center @[46rem]:h-[79px] @[46rem]:w-[151px]">
            <CraneOutline title="Origami crane logo with the AD monogram" className="w-[88px] text-term-green @[46rem]:w-[113px]" />
          </Brackets>
          <div className="min-w-0">
            <h1 className="text-[19px] font-semibold leading-tight tracking-[-0.01em] @[46rem]:text-[23px]">{profile.name}</h1>
            <p className="mt-1.5 text-[13.5px] text-term-green @[46rem]:text-[16px]">{profile.primaryTitle}</p>
          </div>
        </div>

        <span aria-hidden className="hidden h-[78px] w-px bg-term-green/75 @[56rem]:block" />

        <dl className="grid grid-cols-[6.6rem_1rem_minmax(0,1fr)] gap-y-[5px] text-[11.5px] leading-[17px] @[46rem]:grid-cols-[7.4rem_1.4rem_minmax(0,1fr)] @[46rem]:text-[12.5px]">
          <Fact label="Education" value={`${profile.university} – ${profile.degree}`} />
          <Fact label="Current Role" value={aboutFacts.currentRole} />
          <Fact label="Focus" value={aboutFacts.focus} />
          <Fact label="Location" value={profile.location} />
        </dl>
      </header>

      {/* ── panels ─────────────────────────────────────────────────── */}
      <div className="grid flex-1 gap-3.5 pt-5 @[42rem]:grid-cols-[minmax(0,1fr)_clamp(16rem,30%,24rem)]">
        <div className="flex min-h-0 flex-col gap-4">
          <Panel title="cat about.txt" prompt className="shrink-0" bodyClassName="px-4 py-3">
            <p className="max-w-[60ch] border-l-2 border-term-green/70 pl-3.5 text-[10px] leading-[20px] text-fg/90">
              {aboutText}
            </p>
          </Panel>

          <Panel title="~/about/engineering.map" className="min-h-[280px] flex-1" bodyClassName="flex flex-col">
            <EngineeringMap selected={selected} onOpen={openDiscipline} />
          </Panel>
        </div>

        <div className="flex min-h-0 flex-col gap-4">
          <Panel title="~/about/languages.conf" className="shrink-0" bodyClassName="px-[18px] py-2.5">
            <div className="@container">
              <dl className="grid grid-cols-[5rem_1.1rem_minmax(0,1fr)_auto] items-center gap-y-[7px] text-[12px] leading-[16px] @[17rem]:grid-cols-[5.6rem_1.5rem_minmax(0,1fr)_auto]">
                {languages.map((l) => (
                  <LanguageRow key={l.language} language={l.language} level={l.level} />
                ))}
              </dl>
            </div>
          </Panel>

          <Panel title="~/about/outside_work.txt" className="relative min-h-[200px] flex-1" bodyClassName="px-[18px] py-3">
            <ul className="space-y-[9px] text-[11px] leading-[15px] text-fg/90">
              {outsideWork.map((item) => (
                <li key={item} className="flex gap-3">
                  <span aria-hidden className="mt-[4px] size-[7px] shrink-0 bg-term-green" />
                  {item}
                </li>
              ))}
            </ul>
            <AsciiLandscape className="absolute bottom-2.5 right-3 hidden @[24rem]:block" />
          </Panel>
        </div>
      </div>

      {/* ── footer ─────────────────────────────────────────────────── */}
      <footer className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-term-green/35 py-2.5">
        <span className="flex items-center gap-2 text-[14px] text-term-green" aria-hidden>
          ~ $ <span className="caret h-[1.05em]" />
        </span>
        <nav aria-label="About Me links" className="flex flex-wrap items-center gap-x-6 gap-y-0 text-[12.5px] @[46rem]:gap-x-8">
          <FooterLink onClick={open("experience")} label="Experience" accent />
          <FooterLink onClick={open("projects")} label="Projects" />
          <FooterLink href={profile.resumeUrl} onClick={open("resume")} label="Resume.pdf" external />
          <FooterLink onClick={open("contact")} label="Contact" accent />
        </nav>
      </footer>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="text-term-green">{label}</dt>
      <dd aria-hidden className="text-fg-muted">
        :
      </dd>
      <dd className="min-w-0 text-fg/90">{value}</dd>
    </>
  );
}

function LanguageRow({ language, level }: { language: string; level: string }) {
  const lit = languageSegments(level);
  return (
    <>
      <dt className="text-term-green">{language}</dt>
      <dd aria-hidden className="text-fg-muted">
        =
      </dd>
      <dd className="text-fg/90">{level}</dd>
      <dd aria-hidden className="flex gap-[1.5px] justify-self-end @[17rem]:gap-[1.6px]" title="Illustrative; the written level is authoritative">
        {Array.from({ length: LANGUAGE_SEGMENTS }, (_, i) => (
          <span key={i} className={cn("lang-seg w-1 @[17rem]:w-[5px]", i < lit && "is-on")} />
        ))}
      </dd>
    </>
  );
}

function FooterLink({
  label,
  href,
  onClick,
  accent,
  external,
}: {
  label: string;
  href?: string;
  onClick: (e: React.MouseEvent<HTMLElement>) => void;
  accent?: boolean;
  external?: boolean;
}) {
  const inner = (
    <>
      <span className="text-term-green">[</span>
      <span className={cn("transition-colors group-hover:text-term-green", accent ? "text-term-green" : "text-fg/90")}>
        {label}
        {external ? <span aria-hidden> ↗</span> : null}
      </span>
      <span className="text-term-green">]</span>
    </>
  );
  const cls = "group inline-flex min-h-10 items-center gap-2.5 whitespace-pre";
  return href ? (
    <a href={href} onClick={onClick} className={cls}>
      {inner}
    </a>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {inner}
    </button>
  );
}
