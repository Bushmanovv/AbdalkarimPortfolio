import { asset } from "@/lib/site";
import { cn } from "@/lib/utils";

/**
 * The Welcome window's portrait slot.
 *
 * Kept as its own component so the interactive ASCII face can replace it
 * without touching the Welcome layout: anything that fills a 2:3 box works.
 *
 * The published terminal-art portrait has a black background. `lighten`
 * blending (on the wrapper, so the mask does not isolate it) drops that black onto the window's own panel colour, and a soft
 * mask fades the bottom and outer edge, so there is no frame and no seam.
 */
export function WelcomePortrait({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <div className={cn("welcome-portrait relative aspect-[2/3]", className)} style={style}>
      {/* eslint-disable-next-line @next/next/no-img-element -- static export, pre-sized webp */}
      <img
        src={asset("/karim-terminal.webp")}
        alt="Portrait of Abdalkarim Dwikat rendered as phosphor-green terminal art"
        width={480}
        height={720}
        decoding="async"
        draggable={false}
        className="h-full w-full object-cover"
      />
    </div>
  );
}
