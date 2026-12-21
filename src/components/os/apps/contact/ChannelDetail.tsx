"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { profile } from "@/data/profile";
import { channelById, mailtoHref, vcard, vcardFilename, type Channel } from "@/os/contact-model";
import { TITLE_H, usableArea } from "@/os/window-manager";

import { useDesktop } from "../../DesktopProvider";
import { OsIcon, type Glyph } from "../../icons";
import { useWindow } from "../../window-context";
import { detailBounds, rememberDetailHeight } from "../about/detail-size";
import { CARD, copyText, downloadText } from "./contact-ui";

/**
 * CHANNEL — the Contact app's popup (the About Me pattern: one hidden
 * window, re-targeted by its argument, placed beside the tile and fitted to
 * its content). Email composes a draft for the visitor's own mail app;
 * LinkedIn and GitHub show the profile; Contact Card offers a .vcf built
 * from the verified profile only.
 */
export default function ChannelDetail() {
  const win = useWindow();
  const desktop = useDesktop();
  const rootRef = useRef<HTMLDivElement>(null);
  const c = channelById(win.arg);
  const state = desktop.state.windows.find((w) => w.id === win.id);

  useLayoutEffect(() => {
    if (c && state && state.title !== c.label) desktop.retitle(win.id, c.label);
  }, [c, state, desktop, win.id]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const current = desktop.state.windows.find((w) => w.id === win.id);
    if (!root || !current || current.mode !== "normal" || desktop.compact) return;
    const max = usableArea(desktop.viewport()).h - 24;
    const want = Math.min(Math.ceil(root.getBoundingClientRect().height) + TITLE_H + 2, max);
    rememberDetailHeight(`ct:${win.arg}`, want);
    const b = detailBounds();
    let y = current.rect.y;
    if (b && y + want > b.y + b.h) y = Math.max(b.y, b.y + b.h - want);
    if (Math.abs(current.rect.h - want) > 1 || y !== current.rect.y) desktop.resize(win.id, { ...current.rect, y, h: want });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [win.arg, state?.mode, desktop.compact]);

  // Escape anywhere in the popup (focus lands on the window frame, above this
  // panel) closes it; the window manager returns focus to the tile.
  const { close } = desktop;
  useEffect(() => {
    const frame = rootRef.current?.closest<HTMLElement>("[data-window]");
    if (!frame) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.stopPropagation();
      close(win.id);
    };
    frame.addEventListener("keydown", onKey);
    return () => frame.removeEventListener("keydown", onKey);
  }, [close, win.id]);

  return (
    <div ref={rootRef} className="p-5 font-mono font-[450] text-fg" style={{ "--c": c?.color } as CSSProperties} data-channel-panel={win.arg ?? ""}>
      {c?.id === "email" ? (
        <EmailPanel c={c} />
      ) : c?.id === "linkedin" ? (
        <ProfilePanel c={c} icon="linkedin" url={profile.linkedin} handle={profile.linkedinHandle} what="LinkedIn profile" />
      ) : c?.id === "github" ? (
        <ProfilePanel c={c} icon="github" url={profile.github} handle={profile.githubHandle} what="GitHub profile" />
      ) : c?.id === "card" ? (
        <CardPanel c={c} />
      ) : (
        <p className="text-[12px] text-fg-muted">Choose a channel in Contact.</p>
      )}
    </div>
  );
}

function Head({ c, icon, line }: { c: Channel; icon: Glyph; line: string }) {
  return (
    <div className="flex items-center gap-3.5 border-b border-line/70 pb-4">
      <span className="grid size-11 shrink-0 place-items-center rounded-[6px] border" style={{ borderColor: c.color, color: c.color, background: `color-mix(in srgb, ${c.color} 10%, transparent)` }}>
        <OsIcon name={icon} size={24} strokeWidth={icon === "linkedin" ? 2.4 : 1.6} />
      </span>
      <div className="min-w-0">
        <h2 className="text-[17px] font-semibold">{c.label}</h2>
        <p className="truncate text-[12px] text-fg/70">{line}</p>
      </div>
    </div>
  );
}

/** A copy button that reports what actually happened. */
function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  return (
    <button
      type="button"
      onClick={async () => {
        setState((await copyText(text)) ? "done" : "failed");
        setTimeout(() => setState("idle"), 1800);
      }}
      className="flex h-9 items-center gap-2 rounded-[4px] border border-line-strong px-3 text-[12px] text-fg/90 hover:border-[var(--c)] hover:text-[var(--c)] focus-visible:outline-2 focus-visible:outline-dashed focus-visible:outline-[var(--c)]"
      data-copy={state}
    >
      <OsIcon name={state === "done" ? "check" : "file"} size={15} />
      <span aria-live="polite">{state === "done" ? "Copied" : state === "failed" ? "Copy blocked — select the text" : label}</span>
    </button>
  );
}

const primary =
  "flex h-9 items-center gap-2 rounded-[4px] border px-3.5 text-[12px] font-semibold focus-visible:outline-2 focus-visible:outline-dashed focus-visible:outline-offset-2 focus-visible:outline-[var(--c)]";
const primaryStyle = { borderColor: "var(--c)", color: "var(--c)", background: "color-mix(in srgb, var(--c) 12%, transparent)" } as CSSProperties;

function EmailPanel({ c }: { c: Channel }) {
  const id = useId();
  const [draft, setDraft] = useState({ name: "", subject: "", message: "" });
  const field =
    "w-full rounded-[4px] border border-line-strong bg-bg-secondary px-3 py-2 text-[12.5px] text-fg outline-none placeholder:text-fg-muted focus:border-[var(--c)]";
  const set = (k: keyof typeof draft) => (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [k]: e.target.value }));
  return (
    <>
      <Head c={c} icon="contact" line={profile.email} />
      <form className="mt-4 space-y-3" onSubmit={(e) => e.preventDefault()}>
        <Field id={`${id}-n`} label="Name">
          <input id={`${id}-n`} className={field} value={draft.name} onChange={set("name")} autoComplete="name" placeholder="Your name" />
        </Field>
        <Field id={`${id}-s`} label="Subject">
          <input id={`${id}-s`} className={field} value={draft.subject} onChange={set("subject")} placeholder="Engineering role at …" />
        </Field>
        <Field id={`${id}-m`} label="Message">
          <textarea id={`${id}-m`} className={`${field} resize-y`} rows={5} value={draft.message} onChange={set("message")} placeholder="A few lines about the role or project…" />
        </Field>
        <div className="flex flex-wrap gap-2 pt-1">
          <a href={mailtoHref(profile.email, draft)} className={primary} style={primaryStyle} data-mailto="">
            <OsIcon name="arrow" size={15} strokeWidth={2} />
            Open in email client
          </a>
          <CopyButton text={profile.email} label="Copy email address" />
        </div>
        <p className="text-[11px] leading-[16px] text-fg-muted">This opens a draft in your own email app. KARIM.OS does not send messages.</p>
      </form>
    </>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-[11px] text-fg/70">
        {label}
      </label>
      {children}
    </div>
  );
}

function ProfilePanel({ c, icon, url, handle, what }: { c: Channel; icon: Glyph; url: string; handle: string; what: string }) {
  return (
    <>
      <Head c={c} icon={icon} line={c.sub} />
      <p className="mt-4 text-[11px] text-fg/70">{what}</p>
      <p className="mt-1.5 select-all break-all rounded-[4px] border border-line bg-bg-secondary px-3 py-2.5 text-[13px]" style={{ color: c.color }} data-url="">
        {handle}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <a href={url} target="_blank" rel="noopener noreferrer" className={primary} style={primaryStyle} data-open-profile="">
          <OsIcon name="arrow" size={15} strokeWidth={2} />
          Open profile
        </a>
        <CopyButton text={url} label="Copy link" />
      </div>
    </>
  );
}

function CardPanel({ c }: { c: Channel }) {
  const rows: { icon: Glyph; text: string }[] = [
    { icon: "contact", text: CARD.email },
    { icon: "pin", text: CARD.location },
    { icon: "linkedin", text: profile.linkedinHandle },
    { icon: "github", text: profile.githubHandle },
  ];
  return (
    <>
      <Head c={c} icon="idcard" line="vCard file for your contacts app" />
      <div className="mt-4 rounded-[6px] border p-4" style={{ borderColor: `color-mix(in srgb, ${c.color} 55%, transparent)`, background: `color-mix(in srgb, ${c.color} 5%, transparent)` }} data-card="">
        <p className="text-[17px] font-bold">{CARD.name}</p>
        <p className="mt-0.5 text-[12.5px]" style={{ color: c.color }}>
          {CARD.title}
        </p>
        <ul className="mt-3 space-y-1.5 text-[12px] text-fg/85">
          {rows.map((r) => (
            <li key={r.text} className="flex items-center gap-2.5">
              <OsIcon name={r.icon} size={15} strokeWidth={r.icon === "linkedin" ? 2.2 : 1.6} className="shrink-0 text-fg/55" />
              <span className="truncate">{r.text}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={() => downloadText(vcard(CARD), vcardFilename(CARD.name), "text/vcard")} className={primary} style={primaryStyle} data-download-vcf="">
          <OsIcon name="download" size={15} strokeWidth={2} />
          Download .vcf
        </button>
        <CopyButton text={CARD.email} label="Copy email address" />
      </div>
    </>
  );
}
