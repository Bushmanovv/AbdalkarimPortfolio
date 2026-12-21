import type { AppId } from "@/os/apps";

/**
 * KARIM.OS icon set. One drawing system for every glyph: 24-unit grid,
 * 1.5 stroke, square caps and mitred joins (engineering drawing, not soft UI),
 * `currentColor` so the semantic accent is applied by the caller. Inline SVG —
 * nothing to fetch, so icons are present in the first paint, under the boot
 * animation, and never pop in after it.
 */

type Glyph =
  | AppId
  | "search"
  | "grid"
  | "close"
  | "minimize"
  | "maximize"
  | "restore"
  | "desktop"
  | "power"
  | "external"
  | "download"
  | "chevron"
  | "folder"
  | "file"
  | "file-text"
  | "up"
  | "save"
  | "play"
  | "shield"
  | "server"
  | "code"
  | "brain"
  | "chip"
  | "circuit"
  | "book"
  | "arrow-ne"
  | "star"
  | "flask"
  | "rocket"
  | "list"
  | "tiles"
  | "check"
  | "hourglass"
  | "square"
  | "warning"
  | "layers"
  | "github"
  | "database"
  | "link"
  | "pulse"
  | "sliders"
  | "calendar"
  | "pin"
  | "linkedin"
  | "idcard"
  | "clock"
  | "arrow"
  | "nodes"
  | "award";

const paths: Record<Glyph, React.ReactNode> = {
  welcome: (
    <>
      <path d="M4 5h16v14H4z" />
      <path d="M7 9l3 3-3 3M12 15h5" />
    </>
  ),
  home: (
    <>
      <path d="M3 7h7l2 2h9v10H3z" />
      <path d="M3 11h18" />
    </>
  ),
  about: (
    <>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" />
    </>
  ),
  projects: (
    <>
      <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4z" />
      <path d="M13 16.5h7M16.5 13v7" />
    </>
  ),
  project: (
    <>
      <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />
    </>
  ),
  experience: (
    <>
      <path d="M3 8h18v11H3z" />
      <path d="M9 8V5h6v3M3 13h18" />
    </>
  ),
  education: (
    <>
      <path d="M2.5 9.5L12 5l9.5 4.5L12 14z" />
      <path d="M6.5 11.5V16c1.6 1.4 3.4 2 5.5 2s3.9-.6 5.5-2v-4.5M21.5 9.5V15" />
    </>
  ),
  academic: (
    <>
      <path d="M2.5 9.5L12 5l9.5 4.5L12 14z" />
      <path d="M6.5 11.5V16c1.6 1.4 3.4 2 5.5 2s3.9-.6 5.5-2v-4.5M21.5 9.5V15" />
    </>
  ),
  skills: (
    <>
      <path d="M12 3l9 4.5-9 4.5-9-4.5z" />
      <path d="M3 12l9 4.5 9-4.5M3 16.5L12 21l9-4.5" />
    </>
  ),
  resume: (
    <>
      <path d="M6 3h8l4 4v14H6z" />
      <path d="M14 3v4h4M9 12h6M9 15h6M9 18h4" />
    </>
  ),
  terminal: (
    <>
      <path d="M3 5h18v14H3z" />
      <path d="M7 10l2.5 2L7 14M12 15h5" />
    </>
  ),
  workshop: (
    <>
      <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" />
      <path d="M4 7.5l8 4.5 8-4.5M12 12v9" />
    </>
  ),
  // ASGARD: a hexagonal emblem around a branching network tree (YGGDRASIL).
  asgard: (
    <>
      <path d="M12 2.5l8.5 4.75v9.5L12 21.5l-8.5-4.75v-9.5z" />
      <path d="M12 18V8.5M12 14.5l-4-2.5V9.5M12 12l4-2.5V8" />
      <path d="M10.6 18h2.8" />
      <circle cx="12" cy="7.3" r="1.2" />
      <circle cx="8" cy="8.3" r="1.2" />
      <circle cx="16" cy="6.8" r="1.2" />
    </>
  ),
  contact: (
    <>
      <path d="M3 6h18v12H3z" />
      <path d="M3 6l9 7 9-7" />
    </>
  ),
  games: (
    <>
      <path d="M3 8h18v10H3z" />
      <path d="M7 11v4M5 13h4M15 12h.01M18 14h.01" />
    </>
  ),
  snake: (
    <>
      <path d="M4 18h7a3 3 0 000-6H9a3 3 0 010-6h9" />
      <path d="M18 6h.01M21 6l-3-1.5M21 6l-3 1.5" />
    </>
  ),
  mines: (
    <>
      <circle cx="12" cy="13" r="5" />
      <path d="M12 3v3M12 20v1M4 13H3M21 13h-1M6.3 7.3l1.4 1.4M17.7 7.3l-1.4 1.4" />
      <path d="M10.5 11.5h.01" />
    </>
  ),
  editor: (
    <>
      <path d="M5 3h9l4 4v6" />
      <path d="M14 3v4h4M5 3v18h7M8 9h5M8 12h6M8 15h3" />
      <path d="M14 21l.5-2.5L20 13l2 2-5.5 5.5z" />
    </>
  ),
  folder: <path d="M3 6h7l2 2h9v11H3z" />,
  file: (
    <>
      <path d="M6 3h8l4 4v14H6z" />
      <path d="M14 3v4h4" />
    </>
  ),
  "file-text": (
    <>
      <path d="M6 3h8l4 4v14H6z" />
      <path d="M14 3v4h4M9 11h6M9 14h6M9 17h4" />
    </>
  ),
  up: <path d="M12 19V5M6 11l6-6 6 6" />,
  save: (
    <>
      <path d="M4 4h13l3 3v13H4z" />
      <path d="M8 4v5h7V4M8 20v-6h8v6" />
    </>
  ),
  play: <path d="M8 5l11 7-11 7z" />,
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="M15 15l5.5 5.5" />
    </>
  ),
  grid: <path d="M4 4h4v4H4zM10 4h4v4h-4zM16 4h4v4h-4zM4 10h4v4H4zM10 10h4v4h-4zM16 10h4v4h-4zM4 16h4v4H4zM10 16h4v4h-4zM16 16h4v4h-4z" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  minimize: <path d="M6 17h12" />,
  maximize: <path d="M5 5h14v14H5z" />,
  restore: (
    <>
      <path d="M5 9h10v10H5z" />
      <path d="M9 9V5h10v10h-4" />
    </>
  ),
  desktop: (
    <>
      <path d="M3 4h18v12H3z" />
      <path d="M9 20h6M12 16v4" />
    </>
  ),
  power: (
    <>
      <path d="M12 3v8" />
      <path d="M7 6.3a7.5 7.5 0 1 0 10 0" />
    </>
  ),
  external: <path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" />,
  download: <path d="M12 4v11M7 10l5 5 5-5M4 20h16" />,
  chevron: <path d="M9 6l6 6-6 6" />,
  engineering: (
    <>
      <path d="M9.5 10h5v4h-5z" />
      <path d="M12 10V5M12 14v5M9.5 12H5M14.5 12H19" />
      <path d="M10 3h4v2h-4zM10 19h4v2h-4zM3 11h2v2H3zM19 11h2v2h-2z" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" />
      <path d="M12 7v10" />
    </>
  ),
  server: (
    <>
      <path d="M4 4h16v6H4zM4 14h16v6H4z" />
      <path d="M7 7h2M7 17h2" />
    </>
  ),
  code: <path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" />,
  brain: (
    <>
      <path d="M12 5v14" />
      <path d="M12 5a3 3 0 0 0-5.5 1.5A3 3 0 0 0 4 10a3 3 0 0 0 1 5 3 3 0 0 0 3 4h4" />
      <path d="M12 5a3 3 0 0 1 5.5 1.5A3 3 0 0 1 20 10a3 3 0 0 1-1 5 3 3 0 0 1-3 4h-4" />
    </>
  ),
  chip: (
    <>
      <path d="M7 7h10v10H7z" />
      <path d="M10 10h4v4h-4z" />
      <path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4" />
    </>
  ),
  circuit: (
    <>
      <path d="M4 12h5l2-4h2l2 4h5" />
      <path d="M4 18h4l2-2h4l2 2h4M4 6h16" />
    </>
  ),
  book: (
    <>
      <path d="M3 5h6a3 3 0 0 1 3 3v12a2.5 2.5 0 0 0-2.5-2.5H3z" />
      <path d="M21 5h-6a3 3 0 0 0-3 3v12a2.5 2.5 0 0 1 2.5-2.5H21z" />
    </>
  ),
  "arrow-ne": <path d="M7 17L17 7M9 7h8v8" />,
  star: <path d="M12 3.5l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.8l6.1-.7z" />,
  flask: (
    <>
      <path d="M9 3h6M10 3v6l-5.5 9.5A1.6 1.6 0 0 0 5.9 21h12.2a1.6 1.6 0 0 0 1.4-2.5L14 9V3" />
      <path d="M7.5 15h9" />
    </>
  ),
  rocket: (
    <>
      <path d="M14 4c3-1 6-1 6-1s0 3-1 6l-6 6-4-4z" />
      <path d="M9 11l-4 1-2 3 4 1M13 15l-1 4-3 2-1-4M15 8.5h.01" />
    </>
  ),
  list: <path d="M8 6h13M8 12h13M8 18h13M3.5 6h1M3.5 12h1M3.5 18h1" />,
  tiles: <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />,
  check: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8 12.2l2.7 2.6L16 9.5" />
    </>
  ),
  hourglass: <path d="M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9" />,
  square: <path d="M5 5h14v14H5z" />,
  warning: (
    <>
      <path d="M12 3.5L21.5 20h-19z" />
      <path d="M12 10v4.5M12 17v.01" />
    </>
  ),
  layers: (
    <>
      <path d="M12 3l9 5-9 5-9-5z" />
      <path d="M3 13l9 5 9-5" />
    </>
  ),
  github: (
    <>
      <path d="M9 19c-4 1.3-4-2-6-2.5M15 21v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1-.3-3.4 1.3a11.7 11.7 0 0 0-6.2 0C6.6 2.8 5.6 3.1 5.6 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4.2 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21" />
    </>
  ),
  database: (
    <>
      <ellipse cx="12" cy="5.5" rx="7.5" ry="2.5" />
      <path d="M4.5 5.5v13c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5v-13M4.5 12c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5" />
    </>
  ),
  link: <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />,
  pulse: <path d="M3 12h4l2-6 4 12 2-6h6" />,
  sliders: <path d="M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4" />,
  calendar: (
    <>
      <path d="M4 6h16v14H4z" />
      <path d="M4 10h16M8 3.5v4M16 3.5v4" />
    </>
  ),
  nodes: (
    <>
      <circle cx="12" cy="5" r="2.4" />
      <circle cx="5" cy="18" r="2.4" />
      <circle cx="19" cy="18" r="2.4" />
      <path d="M10.8 7.1L6.2 15.9M13.2 7.1l4.6 8.8M7.4 18h9.2" />
    </>
  ),
  award: (
    <>
      <circle cx="12" cy="9" r="5.5" />
      <circle cx="12" cy="9" r="2.4" />
      <path d="M8.6 13.4L7 21l5-2.6 5 2.6-1.6-7.6" />
    </>
  ),
  channel: (
    <>
      <path d="M3 6h18v12H3z" />
      <path d="M3 6l9 7 9-7" />
    </>
  ),
  linkedin: <path d="M6 10.5V18M6 6.5v.01M10 18v-7.5M10 14a3.5 3.5 0 0 1 7 0v4" />,
  idcard: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="1.5" />
      <circle cx="9" cy="10.5" r="2" />
      <path d="M5.8 16c.5-1.8 1.7-2.7 3.2-2.7s2.7.9 3.2 2.7M14.5 9.5H18M14.5 12.5H18M14.5 15.5H17" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  arrow: <path d="M7 17L17 7M9 7h8v8" />,
  pin: (
    <>
      <path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.3" />
    </>
  ),
};

export function OsIcon({
  name,
  className,
  size = 24,
  strokeWidth = 1.5,
}: {
  name: Glyph;
  className?: string;
  size?: number;
  strokeWidth?: number;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {paths[name]}
    </svg>
  );
}

export type { Glyph };
