"use client";

import { profile } from "@/data/profile";

import { OsIcon } from "../icons";

/**
 * RESUME — the existing `public/resume.pdf`, unchanged, in the browser's own
 * PDF renderer. Download and open-in-new-tab are always visible: iOS Safari
 * renders only the first page of an embedded PDF, and some browsers block
 * inline PDFs entirely, so the embed is never the only way in.
 *
 * Batch C replaces the embed with a paged viewer with zoom.
 */
export default function ResumeApp() {
  const url = profile.resumeUrl;
  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-1 border-b border-line bg-bg-secondary px-2 py-1.5 font-mono text-[11px]">
        <span className="truncate px-2 text-fg-muted">~/Resume.pdf</span>
        <span className="ml-auto" />
        <a
          href={url}
          download="Abdalkarim-Dwikat-Resume.pdf"
          className="flex items-center gap-1.5 border border-line bg-elevated px-2.5 py-1.5 text-fg transition-colors hover:border-line-strong"
        >
          <OsIcon name="download" size={13} />
          Download
        </a>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 border border-line bg-elevated px-2.5 py-1.5 text-fg transition-colors hover:border-line-strong"
        >
          <OsIcon name="external" size={13} />
          Open in new tab
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      </div>
      <iframe
        src={`${url}#view=FitH`}
        title={`${profile.name} — résumé (PDF)`}
        className="min-h-0 w-full flex-1 border-0 bg-[#525659]"
      />
    </div>
  );
}
