import type { Domain } from "@/types";

/**
 * Line icons for project areas, drawn on the KARIM.OS icon grid (24 units,
 * square caps, `currentColor`). Used by placeholders, never as decoration
 * inside content.
 */
const paths: Record<Domain | "default", React.ReactNode> = {
  ai: (
    <>
      <circle cx="5" cy="7" r="1.6" />
      <circle cx="5" cy="17" r="1.6" />
      <circle cx="12" cy="5" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="12" cy="19" r="1.6" />
      <circle cx="19" cy="12" r="1.6" />
      <path d="M6.5 7.6l4 3.6M6.5 16.4l4-3.6M6.4 6.4l4.2-1M6.4 17.6l4.2 1M13.5 5.8l4.2 5.2M13.6 12h3.8M13.5 18.2l4.2-5.2" />
    </>
  ),
  "computer-vision": (
    <>
      <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" />
      <circle cx="12" cy="12" r="3" />
      <path d="M3 4v3M3 4h3M21 4v3M21 4h-3M3 20v-3M3 20h3M21 20v-3M21 20h-3" />
    </>
  ),
  software: (
    <>
      <path d="M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 4.5l-3 15" />
    </>
  ),
  "digital-design": (
    <>
      <path d="M7 7h10v10H7z" />
      <path d="M10 10h4v4h-4z" />
      <path d="M9 3v4M12 3v4M15 3v4M9 17v4M12 17v4M15 17v4M3 9h4M3 12h4M3 15h4M17 9h4M17 12h4M17 15h4" />
    </>
  ),
  verification: (
    <>
      <path d="M4 18h4l2-6 3 9 3-15 2 12h2" />
      <path d="M4 4h16" strokeDasharray="2 2" />
    </>
  ),
  embedded: (
    <>
      <path d="M4 8h16v11H4z" />
      <path d="M8 12h3v3H8zM14 12h2M14 15h2M8 8V5M12 8V3M16 8V5" />
    </>
  ),
  academic: (
    <>
      <path d="M3 9l9-4 9 4-9 4z" />
      <path d="M7 11v5c3 2 7 2 10 0v-5" />
    </>
  ),
  networking: (
    <>
      <path d="M10 3h4v4h-4zM3 17h4v4H3zM10 17h4v4h-4zM17 17h4v4h-4z" />
      <path d="M12 7v4M5 17v-3h14v3M12 11v6" />
    </>
  ),
  systems: (
    <>
      <path d="M4 4h16v5H4zM4 11h16v5H4z" />
      <path d="M7 6.5h1M7 13.5h1M11 6.5h6M11 13.5h6M8 16v4M16 16v4M5 20h14" />
    </>
  ),
  default: (
    <>
      <path d="M4 5h16v14H4z" />
      <path d="M7 9l3 3-3 3M12 15h5" />
    </>
  ),
};

/** The icon for a project's first (primary) domain. */
export function ProjectIcon({ domain, size = 28, className }: { domain?: Domain; size?: number; className?: string }) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.25}
      strokeLinecap="square"
      strokeLinejoin="miter"
      className={className}
    >
      {paths[domain ?? "default"] ?? paths.default}
    </svg>
  );
}
