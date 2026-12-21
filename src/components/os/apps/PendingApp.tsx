"use client";

import Link from "next/link";

import { certifications, education } from "@/data/education";
import { experience } from "@/data/experience";
import { languages, profile } from "@/data/profile";
import { featuredProjects, labProjects, publishedProjects } from "@/data/projects";
import { skillGroups } from "@/data/skills";
import { asset } from "@/lib/site";
import { apps, type AppId } from "@/os/apps";

import { OsIcon } from "../icons";

/**
 * Window for an application that is declared but not built yet.
 *
 * It says plainly that the app is in preparation, shows only facts that
 * already exist in the portfolio's data files (or the app's own
 * `plannedNote`), and links to the standalone page that holds the content
 * when there is one. Nothing here is placeholder copy presented as content.
 */

function facts(id: AppId): string[] {
  switch (id) {
    case "about":
      return [
        `${profile.name} — ${profile.primaryTitle}`,
        profile.location,
        `Languages: ${languages.map((l) => l.language).join(", ")}`,
      ];
    case "projects":
      return [
        `${publishedProjects.length} projects — ${featuredProjects.length} featured, ${labProjects.length} labs`,
        ...featuredProjects.map((p) => p.shortTitle ?? p.title),
      ];
    case "experience":
      return experience.map((e) => `${e.role} — ${e.company} (${e.period})`);
    case "education":
      return [
        `${education.degree} — ${education.institution}, ${education.year}`,
        `${education.coursework.length} listed courses · ${certifications.length} certifications`,
      ];
    case "skills":
      return skillGroups.map((g) => `${g.dir}/ — ${g.items.length} entries`);
    case "contact":
      return [profile.email, profile.githubHandle, profile.linkedinHandle];
    case "home":
      return ["/home/karim — the portfolio as a read-only directory tree", "/home/visitor — your own writable space"];
    case "terminal":
      return ["A stateful shell over the same file system as the file explorer", "The current command set and ssh neurograsp carry over"];
    case "workshop":
      return ["The 3D engineering workshop, loaded only when opened"];
    default:
      return apps[id].plannedNote ? [apps[id].plannedNote!] : [];
  }
}

export function PendingApp({ app }: { app: AppId }) {
  const def = apps[app];
  const list = facts(app);
  return (
    <div className="mx-auto max-w-xl px-6 py-8 sm:px-9">
      <div className="flex items-center gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center border border-line bg-elevated">
          <OsIcon name={app} size={24} className="text-fg-secondary" />
        </span>
        <div className="min-w-0">
          <h2 className="font-mono text-lg text-fg">{def.title}</h2>
          <p className="font-sans text-[13px] text-fg-secondary">{def.summary}</p>
        </div>
      </div>

      {def.plannedArt ? (
        // eslint-disable-next-line @next/next/no-img-element -- static export: no image optimiser
        <img
          src={asset(def.plannedArt.src)}
          alt={def.plannedArt.alt}
          className="mt-6 aspect-[16/10] w-full border border-line object-cover"
          data-planned-art=""
        />
      ) : null}

      <p className="mt-6 inline-flex border border-term-yellow/35 bg-term-yellow/10 px-2.5 py-1 font-mono text-[10px] tracking-[0.12em] text-term-yellow">
        IN PREPARATION
      </p>

      {list.length ? (
        <ul className="mt-6 space-y-1.5 border-l border-line pl-4 font-mono text-[12px] text-fg-secondary">
          {list.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      ) : null}

      {def.href && def.href !== "/" ? (
        <div className="mt-7">
          <Link
            href={def.href}
            className="inline-flex items-center gap-2 border border-line bg-elevated px-3.5 py-2 font-mono text-[11px] text-fg transition-colors hover:border-line-strong"
          >
            Open the current {def.title} page
            <OsIcon name="chevron" size={12} />
          </Link>
          <p className="mt-2 font-sans text-[12px] text-fg-muted">
            The full content lives on the standalone page until this app is built.
          </p>
        </div>
      ) : null}
    </div>
  );
}
