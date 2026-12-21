import { cn } from "@/lib/utils";
import { CLASS_LABEL, entryClass, STATUS_LABEL, type AsgardExperiment } from "@/os/asgard-model";

/** Verified work, simulation and intended work must look different at a glance. */
export const CLASS_COLOR = { verified: "#39E88B", simulation: "#39CDE8", planned: "var(--color-fg-muted)" } as const;

export function ClassBadge({ e }: { e: AsgardExperiment }) {
  const k = entryClass(e);
  return (
    <span
      className={cn("border px-1.5 py-px text-[9.5px] uppercase tracking-[0.14em]", k === "planned" && "border-dashed")}
      style={{ borderColor: CLASS_COLOR[k], color: CLASS_COLOR[k] }}
      data-class={k}
    >
      {CLASS_LABEL[k]}
    </span>
  );
}

export function StatusPill({ e }: { e: AsgardExperiment }) {
  const color = { completed: "#39E88B", "in-progress": "#39CDE8", learning: "#EAC85A", planned: "var(--color-fg-muted)" }[e.status];
  return (
    <span className="flex items-center gap-1.5 text-[10.5px]" style={{ color }} data-status={e.status}>
      <span aria-hidden className={cn("size-1.5 rounded-full", e.status === "planned" ? "border border-current" : "bg-current")} />
      {STATUS_LABEL[e.status]}
    </span>
  );
}

