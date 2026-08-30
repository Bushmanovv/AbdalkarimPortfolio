import type { ProjectStatus } from "@/types";
import { cn } from "@/lib/utils";

/**
 * Delivery-state badge.
 *
 * Colour carries the meaning: green reads as done, yellow as unfinished. The
 * badge is not decorative — it exists so an unfinished project can be shown in
 * full without ever reading as shipped.
 */
const STATUS_STYLE: Record<ProjectStatus, { label: string; className: string }> = {
  completed: {
    label: "COMPLETED",
    className: "border-term-green/40 bg-term-green/10 text-term-green",
  },
  "in-development": {
    label: "IN DEVELOPMENT",
    className: "border-term-yellow/45 bg-term-yellow/10 text-term-yellow",
  },
  planned: {
    label: "PLANNED",
    className: "border-line-strong bg-elevated text-fg-muted",
  },
};

export function StatusBadge({
  status,
  className,
  size = "base",
}: {
  status: ProjectStatus;
  className?: string;
  size?: "sm" | "base";
}) {
  const style = STATUS_STYLE[status];

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center border font-mono leading-none tracking-[0.12em]",
        size === "sm" ? "px-1.5 py-1 text-[9px]" : "px-2 py-1.5 text-[10px]",
        style.className,
        className,
      )}
    >
      {style.label}
    </span>
  );
}

/**
 * The banner shown at the top of an unfinished project's page. Completed work
 * gets no banner — the absence of a warning is the signal.
 */
export function StatusNotice({
  status,
  note,
  className,
}: {
  status: ProjectStatus;
  note?: string;
  className?: string;
}) {
  if (status === "completed") return null;

  return (
    <div
      className={cn(
        "flex flex-col gap-3 border border-term-yellow/35 bg-term-yellow/[0.06] p-4 sm:flex-row sm:items-start sm:gap-4 sm:p-5",
        className,
      )}
    >
      <StatusBadge status={status} />
      <p className="prose-body text-[13.5px] text-fg-secondary">
        {note ??
          "This project is in development. The sections below describe the target design and plan — they are not a report of completed work."}
      </p>
    </div>
  );
}
