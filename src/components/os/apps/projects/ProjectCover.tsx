"use client";

import { useState } from "react";

import { projects } from "@/data/projects";
import { asset } from "@/lib/site";
import { cn } from "@/lib/utils";
import { coverOf, projectCode } from "@/os/project-model";
import type { Project } from "@/types";

import { ProjectIcon } from "./ProjectIcon";

/**
 * A project's 16:10 cover.
 *
 *  - With `cover` (or legacy `heroImage`) in the data: the image, cropped to
 *    16:10 (`cover.position` moves the crop), loaded lazily.
 *  - Without one, or if the file fails to load: an intentional placeholder —
 *    the project's identifier, the line icon of its area and its path.
 *
 * Adding a photo later is a data change only:
 *   cover: { src: "/projects/<slug>/cover.jpg", alt: "…" }
 */
export function ProjectCover({
  project,
  className,
  size = "card",
  eager = false,
}: {
  project: Project;
  className?: string;
  size?: "card" | "hero";
  /** Load immediately (the hero); cards load lazily. */
  eager?: boolean;
}) {
  const cover = coverOf(project);
  const [failed, setFailed] = useState<string | null>(null);
  const showImage = cover && failed !== cover.src;

  return (
    <div
      data-cover={showImage ? "image" : "placeholder"}
      className={cn("relative aspect-[16/10] overflow-hidden border border-line/50 bg-bg-secondary", className)}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element -- static export: no image optimiser
        <img
          src={asset(cover.src)}
          alt={cover.alt}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          onError={() => setFailed(cover.src)}
          style={{ objectPosition: cover.position }}
          className="h-full w-full object-cover"
        />
      ) : (
        <CoverPlaceholder project={project} size={size} />
      )}
    </div>
  );
}

function CoverPlaceholder({ project, size }: { project: Project; size: "card" | "hero" }) {
  const hero = size === "hero";
  return (
    <div role="img" aria-label={`${project.shortTitle ?? project.title}: no image yet`} className="absolute inset-0">
      {/* a faint engineering grid, fading towards the bottom */}
      <div
        aria-hidden
        className="absolute inset-0 opacity-[0.35] [mask-image:linear-gradient(to_bottom,#000,transparent_85%)]"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgb(255 255 255 / 0.045) 1px, transparent 1px), linear-gradient(to bottom, rgb(255 255 255 / 0.045) 1px, transparent 1px)",
          backgroundSize: hero ? "32px 32px" : "24px 24px",
        }}
      />
      <span className={cn("absolute left-[6%] top-[9%] font-mono text-fg-muted", hero ? "text-[12px]" : "text-[10.5px]")}>
        {projectCode(projects, project.slug)}
      </span>
      <ProjectIcon
        domain={project.category[0]}
        size={hero ? 52 : 38}
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-term-green/70 transition-[color,transform] duration-300 group-hover:-translate-y-[54%] group-hover:text-term-green motion-reduce:transition-none"
      />
      <span className={cn("absolute bottom-[9%] left-[6%] right-[6%] truncate font-mono text-fg-muted/80", hero ? "text-[12px]" : "text-[10.5px]")}>
        ~/projects/{project.slug}
      </span>
    </div>
  );
}
