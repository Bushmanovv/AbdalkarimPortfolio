"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Small shared controls for the ASGARD simulations. */

export function Btn({ children, primary, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      className={cn(
        "h-7 border px-2.5 text-[11px] focus-visible:outline-1 focus-visible:outline-dashed focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-40",
        primary ? "font-semibold" : "border-line-strong text-fg/90 hover:border-[var(--c)] hover:text-fg",
        className,
      )}
      style={primary ? { borderColor: "var(--c)", color: "var(--c)", background: "color-mix(in srgb, var(--c) 12%, transparent)", outlineColor: "var(--c)" } : { outlineColor: "var(--c)" }}
    >
      {children}
    </button>
  );
}

export function Toggle({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onChange(!on)}
      className={cn("flex h-7 items-center gap-1.5 border px-2 text-[11px] focus-visible:outline-1 focus-visible:outline-dashed", on ? "text-fg" : "border-line-strong text-fg-secondary")}
      style={on ? { borderColor: "var(--c)", outlineColor: "var(--c)" } : { outlineColor: "var(--c)" }}
    >
      <span aria-hidden className={cn("size-2 border", on ? "bg-[var(--c)]" : "")} style={{ borderColor: "var(--c)" }} />
      {children}
    </button>
  );
}

export function Label({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("text-[10px] uppercase tracking-[0.16em] text-fg-muted", className)}>{children}</p>;
}

export function Meter({ value, max = 100, color = "var(--c)", label }: { value: number; max?: number; color?: string; label: string }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div role="meter" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={max} className="h-1.5 w-full bg-line/70">
      <div className="h-full transition-[width] duration-500" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}

/** Stated on every simulation: what the visitor is looking at. */
export function SimNote({ children }: { children: ReactNode }) {
  return <p className="mt-3 text-[10.5px] leading-[15px] text-fg-muted">{children}</p>;
}
