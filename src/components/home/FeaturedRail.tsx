"use client";

import { useMemo } from "react";

import { useFocus } from "@/components/focus/useFocus";
import { ProjectCard } from "@/components/projects/ProjectCard";
import { Reveal } from "@/components/ui/Reveal";
import { matchesFocus, orderProjects } from "@/lib/focus";
import type { Project } from "@/types";

/**
 * The featured grid on the home page.
 *
 * Featured is a set, not a podium of three: the AI systems and the hardware
 * work are all here at once, and the active focus decides which end of that
 * set a visitor reads first. Nothing is dropped to make room — two rows of
 * three is the whole point of the layout.
 */
export function FeaturedRail({ projects }: { projects: Project[] }) {
  const { focus } = useFocus();

  const ordered = useMemo(
    () => orderProjects(projects, focus),
    [projects, focus],
  );

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {ordered.map((project, i) => (
        <Reveal key={project.slug} delay={i * 0.06} className="h-full">
          <ProjectCard
            project={project}
            index={i + 1}
            variant="featured"
            highlighted={matchesFocus(project, focus)}
          />
        </Reveal>
      ))}
    </div>
  );
}

/**
 * Prerender fallback for the rail above. `useFocus` reads the query string, so
 * the interactive version cannot be static — this renders the same cards in
 * their authored order, which keeps every featured project in the served HTML
 * for crawlers and for anyone whose JS has not landed.
 */
export function FeaturedRailFallback({ projects }: { projects: Project[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {projects.map((project, i) => (
        <ProjectCard
          key={project.slug}
          project={project}
          index={i + 1}
          variant="featured"
        />
      ))}
    </div>
  );
}
