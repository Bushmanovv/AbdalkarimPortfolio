"use client";

import { useFocus } from "@/components/focus/useFocus";
import { FOCUS_MODES } from "@/lib/focus";
import { cn } from "@/lib/utils";

/**
 * The focus switcher.
 *
 * Nothing here removes content. Choosing a lens reorders listings and marks
 * what matched — a DV recruiter lands on the hardware work first, and the AI
 * work is still one scroll away. That is the whole contract, and the caption
 * under the chips says so out loud rather than leaving it to be discovered.
 */
export function FocusBar({ className }: { className?: string }) {
  const { focus, setFocus } = useFocus();

  return (
    <div data-print="omit" className={className}>
      <p className="mb-3 font-mono text-[11px] tracking-[0.16em] text-fg-muted">
        FOCUS
      </p>

      <div
        role="group"
        aria-label="Reorder this page for a specific engineering discipline"
        className="flex flex-wrap gap-1.5"
      >
        {FOCUS_MODES.map((mode) => {
          const active = mode.id === focus.id;
          return (
            <button
              key={mode.id}
              type="button"
              onClick={() => setFocus(mode.id)}
              aria-pressed={active}
              className={cn(
                "border px-2.5 py-1.5 font-mono text-[11px] tracking-wide transition-colors duration-150",
                active
                  ? "border-term-cyan/50 bg-term-cyan/10 text-term-cyan"
                  : "border-line bg-elevated text-fg-secondary hover:border-line-strong hover:text-fg",
              )}
            >
              {mode.label}
            </button>
          );
        })}
      </div>

      <p className="mt-3 font-mono text-[11px] leading-relaxed text-fg-muted">
        {focus.note}{" "}
        {focus.id === "all"
          ? null
          : "Ordering only — nothing is hidden."}
      </p>
    </div>
  );
}
