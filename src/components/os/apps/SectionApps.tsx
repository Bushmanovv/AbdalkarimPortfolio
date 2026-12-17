"use client";

import { useEffect } from "react";

import { AboutSection } from "@/components/sections/AboutSection";
import { ContactSection } from "@/components/sections/ContactSection";
import { EducationSection } from "@/components/sections/EducationSection";
import { ExperienceSection } from "@/components/sections/ExperienceSection";
import { ProjectDetail } from "@/components/sections/ProjectDetail";
import { ProjectsSection } from "@/components/sections/ProjectsSection";
import { SkillsSection } from "@/components/sections/SkillsSection";
import { getProject } from "@/data/projects";
import { apps } from "@/os/apps";

import { useDesktop } from "../DesktopProvider";
import { OsIcon } from "../icons";
import { useWindow } from "../window-context";

/**
 * The portfolio's sections as desktop apps. Each renders the very component
 * its standalone page renders (`components/sections/*`), so the desktop and
 * the shareable URLs can never drift apart. Internal links inside them are
 * turned into app launches by the window (see Window.tsx).
 */

export function AboutApp() {
  return <AboutSection />;
}
export function ContactApp() {
  return <ContactSection />;
}
export function EducationApp() {
  return <EducationSection />;
}
export function ExperienceApp() {
  return <ExperienceSection />;
}
export function SkillsApp() {
  return <SkillsSection />;
}

/** Projects: the index, or one project when launched with its slug. */
export function ProjectsApp() {
  const desktop = useDesktop();
  const win = useWindow();
  const project = win.arg ? getProject(win.arg) : undefined;

  useEffect(() => {
    desktop.retitle(win.id, project ? `${project.shortTitle ?? project.title} — Projects` : apps.projects.title);
  }, [desktop, win.id, project]);

  // Each project starts at the top, not where the previous one was scrolled.
  useEffect(() => {
    document.querySelector(`[data-window="projects"] .overflow-auto`)?.scrollTo({ top: 0 });
  }, [win.arg]);

  if (!project) {
    return (
      <>
        {win.arg ? (
          <p className="mx-5 mt-5 border border-term-yellow/40 bg-term-yellow/10 px-3 py-2 font-mono text-[12px] text-term-yellow">
            No project called “{win.arg}”. Showing all projects.
          </p>
        ) : null}
        <ProjectsSection />
      </>
    );
  }

  return (
    <>
      <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-line bg-panel/95 px-3 py-1.5 font-mono text-[12px] backdrop-blur-sm">
        <button
          type="button"
          onClick={() => desktop.launch("projects")}
          className="flex items-center gap-1.5 px-2 py-1 text-fg-secondary transition-colors hover:bg-elevated hover:text-fg"
        >
          <OsIcon name="chevron" size={13} className="rotate-180" />
          All projects
        </button>
        <span className="truncate text-fg-muted">~/projects/{project.slug}</span>
      </div>
      <ProjectDetail project={project} />
    </>
  );
}
