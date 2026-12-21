"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

import { academicDisciplines, academicDocuments, certifications, education, training } from "@/data/education";
import { projects } from "@/data/projects";
import { asset } from "@/lib/site";
import { cn } from "@/lib/utils";
import { parseAcademicArg, type AcademicArg } from "@/os/education-model";
import { displayName } from "@/os/project-explorer";
import { coverOf } from "@/os/project-model";
import { TITLE_H, usableArea } from "@/os/window-manager";
import type { Accent, Certification, Project } from "@/types";

import { useDesktop } from "../../DesktopProvider";
import { OsIcon } from "../../icons";
import { useWindow } from "../../window-context";
import { detailBounds, rememberDetailHeight } from "../about/detail-size";
import { useReviewMode } from "../projects/review";
import { academicTitle, graduationProject, initialsOf } from "./education-ui";

/**
 * ACADEMIC DETAIL — the Education app's native popup (the About Me pattern:
 * one hidden window, re-targeted by its argument, placed beside what was
 * clicked and fitted to its content). Shows the university, a discipline's
 * coursework, a credential, a training entry, a document or a folder.
 * Everything comes from data/education.ts; missing files say so.
 */

const TEXT: Record<Accent, string> = {
  green: "text-term-green",
  cyan: "text-term-cyan",
  yellow: "text-term-yellow",
  purple: "text-term-purple",
  neutral: "text-fg-secondary",
};
const LINE: Record<Accent, string> = {
  green: "border-term-green/25",
  cyan: "border-term-cyan/25",
  yellow: "border-term-yellow/25",
  purple: "border-term-purple/25",
  neutral: "border-line",
};

export default function AcademicDetail() {
  const win = useWindow();
  const desktop = useDesktop();
  const review = useReviewMode();
  const rootRef = useRef<HTMLDivElement>(null);
  const a = parseAcademicArg(win.arg);
  const state = desktop.state.windows.find((w) => w.id === win.id);
  const title = academicTitle(a);

  useLayoutEffect(() => {
    if (state && state.title !== title) desktop.retitle(win.id, title);
  }, [title, state, desktop, win.id]);

  // Fit the window to its content (as the engineering detail does).
  useLayoutEffect(() => {
    const root = rootRef.current;
    const current = desktop.state.windows.find((w) => w.id === win.id);
    if (!root || !current || current.mode !== "normal" || desktop.compact) return;
    const max = usableArea(desktop.viewport()).h - 24;
    const want = Math.min(Math.ceil(root.getBoundingClientRect().height) + TITLE_H + 2, max);
    rememberDetailHeight(`edu:${win.arg}`, want);
    const b = detailBounds();
    let y = current.rect.y;
    if (b && y + want > b.y + b.h) y = Math.max(b.y, b.y + b.h - want);
    if (Math.abs(current.rect.h - want) > 1 || y !== current.rect.y) desktop.resize(win.id, { ...current.rect, y, h: want });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [win.arg, review, state?.mode, desktop.compact]);

  return (
    <div ref={rootRef} className="font-mono font-[450]" data-academic={win.arg ?? ""}>
      {a ? <Body a={a} review={review} /> : <p className="p-5 text-[12px] text-fg-muted">Choose an item in Education.</p>}
    </div>
  );
}

function Body({ a, review }: { a: AcademicArg; review: boolean }) {
  const desktop = useDesktop();
  const open = (arg: string, el: HTMLElement) => desktop.launch("academic", { arg, opener: el, title: academicTitle(parseAcademicArg(arg)) });

  switch (a.kind) {
    case "university": {
      const grad = graduationProject();
      return (
        <Article accent="green" prompt="cat ~/education/birzeit-university/README" title={education.institution} lead={education.degree}>
          <div className="mt-3 flex items-center gap-3">
            <Logo src={education.logo} label={education.institution} accent="green" />
            <dl className="grid flex-1 grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[11px]">
              <Fact k="Degree" v={education.degree} />
              <Fact k="Graduation" v={education.year} />
              <Fact k="Location" v={education.location} />
            </dl>
          </div>
          <Section n={1} title="Coursework" accent="green">
            <ul className="space-y-0.5">
              {academicDisciplines.map((d) => (
                <li key={d.id}>
                  <RowButton onClick={(e) => open(`discipline:${d.id}`, e.currentTarget)} icon="folder" iconClass={TEXT[d.accent]} label={`${d.dir}/`} sub={`${d.name} · ${d.courses.length} courses`} />
                </li>
              ))}
            </ul>
          </Section>
          <Section n={2} title="Documents" accent="green">
            <ul className="space-y-0.5">
              {academicDocuments.map((doc) =>
                doc.src ? (
                  <li key={doc.id}>
                    <a href={asset(doc.src)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-[3px] px-1.5 py-1.5 hover:bg-white/[0.04]">
                      <OsIcon name="file-text" size={17} className="text-fg/70" />
                      <span className="flex-1 text-[11.5px]">{doc.file}</span>
                      <OsIcon name="arrow-ne" size={14} className="text-fg/70" />
                    </a>
                  </li>
                ) : (
                  <li key={doc.id} className="flex items-center gap-3 px-1.5 py-1.5 opacity-75" data-unavailable={doc.id}>
                    <OsIcon name="file-text" size={17} className="text-fg/50" />
                    <span className="flex-1">
                      <span className="block text-[11.5px] text-fg/80">{doc.file}</span>
                      <span className="block text-[9.5px] text-fg-muted">{doc.label} — {doc.unavailable ?? "not available"}</span>
                    </span>
                    <span className="text-[9.5px] text-fg-muted">[ unavailable ]</span>
                  </li>
                ),
              )}
            </ul>
          </Section>
          {grad ? (
            <Section n={3} title="Graduation project" accent="green">
              <ProjectRow p={grad} />
            </Section>
          ) : null}
        </Article>
      );
    }
    case "discipline": {
      const d = academicDisciplines.find((x) => x.id === a.id);
      if (!d) return <Missing />;
      const related = d.projects.map((s) => projects.find((p) => p.slug === s && !p.draft)).filter((p): p is Project => !!p);
      return (
        <Article accent={d.accent} prompt={`ls ~/education/birzeit-university/coursework/${d.dir}/`} title={d.name} lead={d.context}>
          <Section n={1} title="University coursework" accent={d.accent}>
            <ul className="space-y-[5px]">
              {d.courses.map((c) => (
                <li key={c.name} className="flex items-baseline gap-2.5">
                  <span aria-hidden className={cn("size-[6px] shrink-0 translate-y-[-1px]", TEXT[d.accent].replace("text-", "bg-"))} />
                  <span className="text-[11px] text-fg/90">
                    {c.name}
                    {review && c.review ? <Flag note={c.review} /> : null}
                  </span>
                </li>
              ))}
            </ul>
          </Section>
          {related.length ? (
            <Section n={2} title="Related projects" accent={d.accent}>
              <ul className="-mx-1.5">
                {related.map((p) => (
                  <li key={p.slug}>
                    <ProjectRow p={p} />
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
          <p className="mt-3 text-[9.5px] text-fg-muted">An organisational grouping of Birzeit University courses, not an official specialisation.</p>
        </Article>
      );
    }
    case "cert": {
      const c = certifications.find((x) => x.id === a.id);
      if (!c) return <Missing />;
      return <CertBody c={c} review={review} />;
    }
    case "training": {
      const t = training.find((x) => x.id === a.id);
      if (!t) return <Missing />;
      return (
        <Article accent="cyan" prompt={`cat ~/education/training/${t.id}`} title={t.title} lead={`${t.provider} · training in progress`}>
          <div className="mt-3 flex items-center gap-3">
            <Logo src={t.logo} label={t.provider} accent="cyan" />
            <dl className="grid flex-1 grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[11px]">
              <Fact k="Provider" v={t.provider} />
              <Fact k="Area" v={t.area} />
              <Fact k="Status" v={t.progress ? `In progress — ${t.progress.label.toLowerCase()}` : "In progress"} />
            </dl>
          </div>
          <p className="mt-3 border-l border-term-cyan/40 pl-2 text-[10px] text-fg-muted">Ongoing training — not an earned certification.</p>
          {review && t.review ? <ReviewNote>{t.review}</ReviewNote> : null}
        </Article>
      );
    }
    case "doc": {
      const doc = academicDocuments.find((x) => x.id === a.id);
      if (!doc) return <Missing />;
      return (
        <Article accent="green" prompt={`file ~/education/birzeit-university/${doc.file}`} title={doc.file} lead={doc.label}>
          {doc.src ? (
            <a href={asset(doc.src)} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-2 border border-line px-3 py-1.5 text-[11px] hover:border-term-green/60">
              Open document <OsIcon name="arrow-ne" size={13} />
            </a>
          ) : (
            <p className="mt-3 border border-dashed border-line px-3 py-2.5 text-[11px] text-fg-muted" data-unavailable={doc.id}>
              {doc.file}: unavailable. {doc.unavailable}
            </p>
          )}
        </Article>
      );
    }
    case "dir": {
      if (a.id === "notes")
        return (
          <Article accent="green" prompt="ls ~/education/notes/" title="notes/" lead="Study notes.">
            <p className="mt-3 text-[11px] text-fg-muted">(empty) — no notes are published yet.</p>
          </Article>
        );
      const items =
        a.id === "certifications"
          ? certifications.map((c) => ({ arg: `cert:${c.id}`, label: `${c.issuer} — ${c.title}`, sub: "Certification" }))
          : training.map((t) => ({ arg: `training:${t.id}`, label: t.label, sub: t.progress ? `In progress — ${t.progress.label.toLowerCase()}` : "In progress" }));
      return (
        <Article accent={a.id === "training" ? "cyan" : "green"} prompt={`ls ~/education/${a.id}/`} title={`${a.id}/`} lead={a.id === "training" ? "Ongoing training, distinct from earned certifications." : "Earned certifications."}>
          <ul className="mt-2 space-y-0.5">
            {items.map((it) => (
              <li key={it.arg}>
                <RowButton onClick={(e) => open(it.arg, e.currentTarget)} icon={a.id === "training" ? "book" : "award"} label={it.label} sub={it.sub} />
              </li>
            ))}
          </ul>
        </Article>
      );
    }
  }
}

function CertBody({ c, review }: { c: Certification; review: boolean }) {
  return (
    <Article accent="green" prompt={`cat ~/education/certifications/${c.id}`} title={c.title} lead={c.issuer}>
      <div className="mt-3 flex items-center gap-3">
        <Logo src={c.logo} label={c.issuer} accent="green" />
        <dl className="grid flex-1 grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[11px]">
          <Fact k="Issuer" v={c.issuer} />
          <Fact k="Completed" v={c.completed ?? "Date not recorded yet"} muted={!c.completed} />
        </dl>
      </div>
      {c.description ? <p className="mt-3 text-[11px] leading-[16px] text-fg/85">{c.description}</p> : null}
      <Section n={1} title="Certificate" accent="green">
        {c.preview ? (
          /\.pdf$/i.test(c.preview) ? (
            <a href={asset(c.preview)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-[11px] hover:text-term-green">
              Open certificate (PDF) <OsIcon name="arrow-ne" size={13} />
            </a>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- static export: no image optimiser
            <img src={asset(c.preview)} alt={`${c.title} certificate`} className="w-full border border-line" />
          )
        ) : (
          <p className="border border-dashed border-line px-3 py-2 text-[10.5px] text-fg-muted" data-unavailable="preview">
            Certificate preview not supplied yet.
          </p>
        )}
      </Section>
      {c.credentialUrl ? (
        <a href={c.credentialUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-2 border border-line px-3 py-1.5 text-[11px] hover:border-term-green/60">
          Verify credential <OsIcon name="arrow-ne" size={13} />
        </a>
      ) : null}
      {review && c.review ? <ReviewNote>{c.review}</ReviewNote> : null}
    </Article>
  );
}

/* ──────────────────────────────────────────────────────────── pieces ── */

function Article({ accent, prompt, title, lead, children }: { accent: Accent; prompt: string; title: string; lead?: string; children: ReactNode }) {
  return (
    <article className="px-[22px] pb-4 pt-3.5 text-[10.5px] leading-[15px]">
      <p className={cn("text-[12px]", TEXT[accent])}>~ $ {prompt}</p>
      <h2 className={cn("mt-1 text-[20px] font-semibold leading-[1.25] tracking-[-0.01em]", TEXT[accent])}>{title}</h2>
      {lead ? <p className="mt-1 text-[11px] text-fg/80">{lead}</p> : null}
      {children}
    </article>
  );
}

function Section({ n, title, accent, children }: { n: number; title: string; accent: Accent; children: ReactNode }) {
  return (
    <section className={cn("mt-3 border-t pt-2.5", LINE[accent])}>
      <h3 className={cn("mb-2 text-[11px] font-medium", TEXT[accent])}>
        {String(n).padStart(2, "0")} / {title}
      </h3>
      {children}
    </section>
  );
}

function Fact({ k, v, muted }: { k: string; v: string; muted?: boolean }) {
  return (
    <>
      <dt className="text-fg-muted">{k}</dt>
      <dd className={muted ? "text-fg-muted" : "text-fg/90"}>{v}</dd>
    </>
  );
}

/** Official logo when supplied; otherwise the issuer's initials. */
function Logo({ src, label, accent }: { src?: string; label: string; accent: Accent }) {
  return (
    <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-[4px] border border-line-strong/80 bg-bg-secondary" data-logo={src ? "image" : "placeholder"}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- static export: no image optimiser
        <img src={asset(src)} alt={`${label} logo`} className="h-full w-full object-contain p-1" />
      ) : (
        <span role="img" aria-label={`${label} (logo placeholder)`} className={cn("text-[15px] font-semibold", TEXT[accent])}>
          {initialsOf(label)}
        </span>
      )}
    </span>
  );
}

function RowButton({ onClick, icon, iconClass, label, sub }: { onClick: (e: React.MouseEvent<HTMLButtonElement>) => void; icon: "folder" | "award" | "book"; iconClass?: string; label: string; sub?: string }) {
  return (
    <button type="button" onClick={onClick} className="group flex w-full items-center gap-3 rounded-[3px] px-1.5 py-1.5 text-left hover:bg-white/[0.04]">
      <OsIcon name={icon} size={17} strokeWidth={1.3} className={cn("shrink-0", iconClass ?? "text-fg/70")} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[11.5px] text-fg">{label}</span>
        {sub ? <span className="block truncate text-[9.5px] text-fg-muted">{sub}</span> : null}
      </span>
      <OsIcon name="chevron" size={13} className="shrink-0 text-fg/60 group-hover:text-fg" />
    </button>
  );
}

function ProjectRow({ p }: { p: Project }) {
  const desktop = useDesktop();
  const cover = coverOf(p);
  return (
    <button
      type="button"
      data-related-project={p.slug}
      onClick={(e) => desktop.launch("project", { arg: p.slug, opener: e.currentTarget })}
      className="group flex w-full items-center gap-3 rounded-[3px] px-1.5 py-1.5 text-left hover:bg-white/[0.04]"
      aria-label={`${displayName(p)}: open project`}
    >
      {cover ? (
        // eslint-disable-next-line @next/next/no-img-element -- static export: no image optimiser
        <img src={asset(cover.src)} alt="" className="h-8 w-12 shrink-0 rounded-[2px] border border-line/80 object-cover" />
      ) : (
        <OsIcon name="folder" size={18} strokeWidth={1.3} className="shrink-0 text-fg/70" />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[11.5px] text-fg">{displayName(p)}</span>
        <span className="block truncate text-[9.5px] text-fg-muted">{p.description}</span>
      </span>
      <OsIcon name="arrow-ne" size={15} strokeWidth={1.4} className="shrink-0 text-fg/70 group-hover:text-fg" />
    </button>
  );
}

function Flag({ note }: { note: string }) {
  return (
    <span className="ml-1.5 text-[9.5px] text-term-yellow" title={note}>
      ⚑ review
    </span>
  );
}

function ReviewNote({ children }: { children: ReactNode }) {
  return <p className="mt-2 border-l border-dashed border-term-yellow/60 pl-2 text-[9.5px] leading-[14px] text-term-yellow/90">⚑ {children}</p>;
}

function Missing() {
  return <p className="p-5 text-[12px] text-fg-muted">This item no longer exists.</p>;
}
