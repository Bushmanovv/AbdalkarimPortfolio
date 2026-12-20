/**
 * KARIM.OS — content design patterns
 * ==================================
 *
 * The type scale, colours, links, buttons and entrance motion shared by the
 * redesigned apps (Welcome, Projects, Games). Plain class strings, so any app
 * can use them without a component framework. The OS chrome (title bars,
 * taskbar, terminal) keeps its own monospace style; app content uses these.
 *
 *   eyebrow   small monospace line above a heading ("Hello, I'm")
 *   display   the one big heading of a window (Welcome's name)
 *   title     an app's page heading ("Selected work.")
 *   heading   a section heading inside an app
 *   lead      the first, most important paragraph
 *   body      ordinary paragraphs
 *   muted     supporting text: dates, categories, captions
 */

export const ui = {
  eyebrow: "font-mono text-[12px] text-fg-muted",
  display: "font-sans font-semibold tracking-[-0.02em] text-fg",
  title: "font-sans text-[1.6rem] font-semibold leading-[1.15] tracking-[-0.02em] text-fg @[40rem]:text-[1.85rem]",
  heading: "font-sans text-[15px] font-semibold tracking-[-0.01em] text-fg",
  lead: "font-sans text-[15.5px] leading-[1.6] text-fg/90",
  body: "font-sans text-[14px] leading-[1.65] text-fg/75",
  muted: "font-mono text-[11.5px] text-fg-muted",
  accent: "font-mono text-[14px] text-term-green",

  /** Primary action: one per view. */
  primary:
    "group inline-flex min-h-11 items-center gap-2 border border-term-green/40 bg-term-green/[0.07] px-4 font-mono text-[13px] text-term-green transition-colors duration-200 hover:border-term-green/70 hover:bg-term-green/[0.12]",
  /** Secondary action: an underlined text link. */
  secondary:
    "inline-flex min-h-11 items-center font-mono text-[13px] text-fg-secondary underline decoration-line-strong underline-offset-[6px] transition-colors duration-200 hover:text-fg hover:decoration-fg-muted",
  /** Quiet links (footers, resources). */
  quiet: "inline-flex min-h-11 items-center font-mono text-[12px] text-fg/70 transition-colors duration-200 hover:text-fg",
} as const;

/** Staggered entrance (`.os-rise` in globals.css): block `i` starts i × 30 ms later. */
export const rise = (i: number) => ({ "--rise-i": i }) as React.CSSProperties;
