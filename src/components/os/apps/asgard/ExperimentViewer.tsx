"use client";

import { useId, useState } from "react";

import { cn } from "@/lib/utils";
import { entryClass, formatDate, type AsgardExperiment, type AsgardModuleId } from "@/os/asgard-model";

import { OsIcon } from "../../icons";
import { colorOf, EXPERIMENTS, moduleById, projectExists, useAsgard } from "./asgard-ui";
import { ClassBadge, StatusPill } from "./badges";

/**
 * The shared experiment viewer: one record from data/asgard-experiments.ts,
 * shown with only the sections it actually has. Planned work says so up
 * front; simulations point back to the module's interactive view.
 */
type Tab = "overview" | "architecture" | "implementation" | "testing" | "results" | "media";

export function ExperimentViewer({ e, module }: { e: AsgardExperiment; module: AsgardModuleId }) {
  const { go, openProject, review } = useAsgard();
  const c = colorOf(module);
  const k = entryClass(e);
  const tabs = (
    [
      ["overview", "Overview", true],
      ["architecture", "Architecture", !!e.architecture?.length],
      ["implementation", "Implementation", !!e.method?.length],
      ["testing", "Testing", !!e.testing?.length],
      ["results", "Results", !!(e.results?.length || e.lessons?.length || e.challenges?.length)],
      ["media", "Media", !!e.media?.length],
    ] as const
  ).filter(([, , has]) => has);
  const [tab, setTab] = useState<Tab>("overview");
  const uid = useId();
  const related = (e.related ?? []).map((s) => EXPERIMENTS.find((x) => x.slug === s)).filter((x): x is AsgardExperiment => !!x);

  return (
    <article className="mt-4" data-experiment={e.slug}>
      <button
        type="button"
        onClick={() => go({ module })}
        className="text-[11px] text-fg-secondary hover:text-fg focus-visible:outline-1 focus-visible:outline-dashed"
        data-back=""
      >
        ← {moduleById(module).name} entries
      </button>

      <div className="mt-3 border border-line p-4" style={{ borderTopColor: c }}>
        <div className="flex flex-wrap items-center gap-2.5">
          <ClassBadge e={e} />
          <StatusPill e={e} />
          <span className="text-[10.5px] text-fg-muted">{formatDate(e.date)}</span>
          <span className="ml-auto text-[10px] text-fg-muted">{e.id}</span>
        </div>
        <h3 className="mt-2.5 text-[17px] font-bold leading-[24px]">{e.title}</h3>
        <p className="mt-1.5 text-[12px] leading-[18px] text-fg/85">{e.description}</p>
        <p className="mt-2 text-[11px] text-fg-secondary">
          Source:{" "}
          {e.source.kind === "project" && projectExists(e.source.slug) ? (
            <button type="button" onClick={(ev) => openProject((e.source as { slug: string }).slug, ev.currentTarget)} className="text-fg underline underline-offset-4 hover:text-[var(--c)]" data-source-project="">
              {e.source.label}
            </button>
          ) : (
            <span className="text-fg/85">{e.source.label}</span>
          )}
        </p>

        {k === "planned" ? (
          <p className="mt-3 border border-dashed border-line-strong px-3 py-2 text-[11.5px] text-fg-secondary" data-notice="planned">
            {e.status === "learning" ? "In progress as study, not as a finished lab. " : "Planned: not started. "}
            Nothing on this page is presented as done.
          </p>
        ) : null}
        {k === "simulation" ? (
          <p className="mt-3 flex flex-wrap items-center gap-3 border border-dashed px-3 py-2 text-[11.5px] text-fg-secondary" style={{ borderColor: "#39CDE8" }} data-notice="simulation">
            Interactive simulation on synthetic data. It runs in your browser and connects to nothing.
            <button type="button" onClick={() => go({ module: e.module })} className="ml-auto font-semibold text-[#39CDE8] hover:underline" data-run="">
              Run it →
            </button>
          </p>
        ) : null}
        {review && e.review ? <p className="mt-3 border border-dashed border-term-yellow/70 px-3 py-2 text-[11px] text-term-yellow">Review: {e.review}</p> : null}

        {tabs.length > 1 ? (
          <div role="tablist" aria-label="Experiment sections" className="mt-4 flex flex-wrap gap-1.5">
            {tabs.map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                id={`${uid}-${id}`}
                aria-selected={tab === id}
                aria-controls={`${uid}-panel`}
                onClick={() => setTab(id)}
                className={cn("border px-2.5 py-1 text-[11px]", tab === id ? "font-semibold text-bg" : "border-line-strong text-fg-secondary hover:text-fg")}
                style={tab === id ? { background: c, borderColor: c } : undefined}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}

        <div id={`${uid}-panel`} role="tabpanel" aria-labelledby={`${uid}-${tab}`} className="mt-4 grid gap-4 @[56rem]/asg:grid-cols-2">
          {tab === "overview" ? (
            <>
              <Block title="Objective" items={e.objective ? [e.objective] : []} empty="No objective recorded." />
              <div className="space-y-4">
                <Chips title="Technologies" items={e.technologies} />
                <Chips title="Topics" items={e.topics} />
              </div>
            </>
          ) : null}
          {tab === "architecture" ? <Block title="Conceptual architecture" items={e.architecture} /> : null}
          {tab === "implementation" ? <Block title="Method" items={e.method} /> : null}
          {tab === "testing" ? <Block title="Testing procedure" items={e.testing} /> : null}
          {tab === "results" ? (
            <>
              <Block title="Results" items={e.results} empty="No results recorded." />
              <div className="space-y-4">
                {e.challenges?.length ? <Block title="Challenges" items={e.challenges} /> : null}
                {e.lessons?.length ? <Block title="Lessons learned" items={e.lessons} /> : null}
              </div>
            </>
          ) : null}
          {tab === "media"
            ? e.media!.map((m) => (
                // eslint-disable-next-line @next/next/no-img-element
                <figure key={m.src}><img src={m.src} alt={m.alt} className="w-full border border-line" /><figcaption className="mt-1 text-[10.5px] text-fg-muted">{m.caption}</figcaption></figure>
              ))
            : null}
        </div>

        {related.length || e.links?.length ? (
          <div className="mt-5 flex flex-wrap gap-x-6 gap-y-3 border-t border-line pt-3">
            {related.length ? (
              <div>
                <p className="text-[10px] uppercase tracking-[0.14em] text-fg-muted">Related</p>
                <ul className="mt-1 space-y-0.5">
                  {related.map((r) => (
                    <li key={r.slug}>
                      <button type="button" onClick={() => go({ module: r.module, experiment: r.slug })} className="text-[11.5px] text-fg/90 hover:underline" data-related={r.slug}>
                        {moduleById(r.module).name} · {r.title}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {e.links?.length ? (
              <div>
                <p className="text-[10px] uppercase tracking-[0.14em] text-fg-muted">Links</p>
                <ul className="mt-1 space-y-0.5">
                  {e.links.map((l) => (
                    <li key={l.href}>
                      <a href={l.href} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-[11.5px] text-fg/90 hover:underline">
                        {l.label}
                        <OsIcon name="arrow" size={12} strokeWidth={2} />
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}

function Block({ title, items, empty }: { title: string; items?: readonly string[]; empty?: string }) {
  return (
    <section>
      <h4 className="text-[10.5px] uppercase tracking-[0.16em] text-fg-muted">{title}</h4>
      {items?.length ? (
        <ul className="mt-2 space-y-1.5">
          {items.map((t) => (
            <li key={t} className="flex gap-2 text-[11.5px] leading-[17px] text-fg/90">
              <span className="text-[var(--c)]">▸</span>
              {t}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-[11px] text-fg-muted">{empty ?? "Nothing recorded."}</p>
      )}
    </section>
  );
}

function Chips({ title, items }: { title: string; items: readonly string[] }) {
  return (
    <section>
      <h4 className="text-[10.5px] uppercase tracking-[0.16em] text-fg-muted">{title}</h4>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {items.map((t) => (
          <li key={t} className="border border-line-strong px-2 py-0.5 text-[11px]">
            {t}
          </li>
        ))}
      </ul>
    </section>
  );
}
