import { asset } from "@/lib/site";
import { cn } from "@/lib/utils";
import type { Project } from "@/types";

/**
 * A project's 16:10 preview.
 *
 *  1. The project's own image (`heroImage`, or the first `gallery` item),
 *     once one exists in the data.
 *  2. Otherwise a typographic cover drawn from the project's real system
 *     path (`architecture.nodes`): the signal chain written out, nothing
 *     invented and no stock imagery.
 *  3. Otherwise its name alone, quietly.
 *
 * Swap in photographs by adding `heroImage` to the entry in data/projects.ts.
 */

export function coverImage(project: Project): { src: string; alt: string } | null {
  if (project.heroImage) return { src: project.heroImage, alt: `${project.title}` };
  const first = project.gallery?.[0];
  return first ? { src: first.src, alt: first.alt } : null;
}

const tint: Record<string, string> = {
  ai: "from-term-purple/[0.10]",
  "computer-vision": "from-term-purple/[0.10]",
  software: "from-term-cyan/[0.09]",
  "digital-design": "from-term-yellow/[0.08]",
  verification: "from-term-yellow/[0.08]",
  embedded: "from-term-green/[0.09]",
};

export function ProjectCover({ project, className, large = false }: { project: Project; className?: string; large?: boolean }) {
  const image = coverImage(project);
  const nodes = project.architecture?.nodes ?? [];
  const shown = nodes.slice(0, large ? 8 : 5);

  return (
    <div
      className={cn(
        "relative aspect-[16/10] overflow-hidden bg-bg-secondary",
        "bg-gradient-to-br to-transparent",
        tint[project.category[0] ?? ""] ?? "from-fg/[0.04]",
        className,
      )}
    >
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element -- static export: no image optimiser
        <img src={asset(image.src)} alt={image.alt} loading="lazy" decoding="async" className="h-full w-full object-cover" />
      ) : shown.length ? (
        <ol aria-hidden className={cn("absolute inset-0 flex flex-col justify-center gap-0 px-[8%]", large ? "py-8" : "py-4")}>
          {shown.map((node, i) => (
            <li key={node.label} className="flex items-center gap-3">
              <span className="relative flex w-2 shrink-0 justify-center self-stretch">
                {/* the path: a hairline through every stage */}
                <span className={cn("absolute w-px bg-term-green/25", i === 0 ? "top-1/2" : "top-0", i === shown.length - 1 ? "bottom-1/2" : "bottom-0")} />
                <span className="relative my-auto h-[5px] w-[5px] bg-term-green/70" />
              </span>
              <span className={cn("truncate py-[3px] font-mono text-fg/60", large ? "text-[12px]" : "text-[10.5px]")}>
                {node.label.toLowerCase()}
                {large && node.detail ? <span className="text-fg-muted"> — {node.detail}</span> : null}
              </span>
            </li>
          ))}
          {nodes.length > shown.length ? (
            <li className={cn("pl-5 font-mono text-fg-muted", large ? "text-[12px]" : "text-[10.5px]")}>+ {nodes.length - shown.length} more</li>
          ) : null}
        </ol>
      ) : (
        <span aria-hidden className="absolute bottom-4 left-[8%] right-[8%] truncate font-sans text-[1.4rem] font-semibold tracking-[-0.02em] text-fg/15">
          {project.shortTitle ?? project.title}
        </span>
      )}
    </div>
  );
}
