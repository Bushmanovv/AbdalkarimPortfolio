import { CRANE_PATHS, CRANE_VIEWBOX } from "@/data/brand";
import { cn } from "@/lib/utils";

import { OsIcon } from "../../icons";

/** A dashboard panel: thin green frame, a terminal-style header line. */
export function Panel({
  title,
  prompt,
  className,
  bodyClassName,
  children,
}: {
  title: string;
  /** `~ $ cat about.txt` style header instead of a file path. */
  prompt?: boolean;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("flex min-h-0 flex-col rounded-[5px] border border-term-green/25", className)}>
      <h2 className="flex h-[33px] shrink-0 items-center gap-2 border-b border-term-green/20 px-3.5 text-[13px] font-medium text-term-green">
        {prompt ? (
          <span>
            ~ $ <span>{title}</span>
          </span>
        ) : (
          <>
            <OsIcon name="file" size={15} strokeWidth={1.4} className="shrink-0" />
            <span className="truncate">{title}</span>
          </>
        )}
      </h2>
      <div className={cn("min-h-0 flex-1", bodyClassName)}>{children}</div>
    </section>
  );
}

/** The crane as line art, in the current colour. Geometry: data/brand.ts. */
export function CraneOutline({ className, title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox={CRANE_VIEWBOX}
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.3}
      strokeLinejoin="round"
    >
      {CRANE_PATHS.map((d) => (
        <path key={d} d={d} vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}

/** Thin corner brackets around the logo, as in the reference. */
export function Brackets({ className, children }: { className?: string; children: React.ReactNode }) {
  const arm = "pointer-events-none absolute h-full w-2 border-fg-muted/45";
  return (
    <div className={cn("relative", className)}>
      <span aria-hidden className={cn(arm, "left-0 top-0 border-y border-l")} />
      <span aria-hidden className={cn(arm, "right-0 top-0 border-y border-r")} />
      {children}
    </div>
  );
}

/**
 * Original ASCII landscape (mountains and pines) for the outside-work panel.
 * Decorative: hidden from assistive technology.
 */
const LANDSCAPE = [
  "                        .",
  "                       .^.",
  "                      .' '.       .",
  "                     .'   '.     .^.",
  "                    .'  .  '.   .' '.",
  "                   .'  /^\\  '. .'   '.",
  "                  .'  //^\\\\  '.'  .  '.",
  "                 .'  ///^\\\\\\  '. /^\\  '.",
  "          .     .' ^  /|\\  ^ './/^\\\\  '.",
  "         /^\\   .' /^\\  |  /^\\ ///^\\\\\\ ^ '.",
  "   .    //^\\\\ .' //^\\\\ | //^\\\\ /|\\  /^\\ '.",
  "  /^\\  ///^\\\\\\  ///|\\\\\\|///|\\\\\\ |  //^\\\\  '.",
  ".:.|:.:.:.|.:.:.:.:.|.:.:.:.|.:.:.:.:.:.|.:.:.:.",
];

export function AsciiLandscape({ className }: { className?: string }) {
  return (
    <pre
      aria-hidden
      className={cn("pointer-events-none select-none text-[6.5px] leading-[7.2px] text-term-green/80", className)}
    >
      {LANDSCAPE.join("\n")}
    </pre>
  );
}
