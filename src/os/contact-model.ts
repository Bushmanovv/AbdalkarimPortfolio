/**
 * The Contact app's pure model: the four channels, the mailto draft, the
 * vCard, the Asia/Hebron clock and the radar's geometry. No React, no DOM:
 * tested in tests/contact.test.ts.
 */

export type ChannelId = "email" | "linkedin" | "github" | "card";

export interface Channel {
  id: ChannelId;
  label: string;
  sub: string;
  /** Channel colour (these mark channels, not engineering disciplines). */
  color: string;
  /** Nearest theme accent, for the popup window's frame. */
  accent: "green" | "cyan" | "purple" | "yellow";
  /** Corner glyph: the channel opens something, or downloads a file. */
  corner: "arrow" | "download";
  /** Popup window path. */
  path: string;
}

export const CHANNELS: readonly Channel[] = [
  { id: "email", label: "Email", sub: "Direct communication", color: "#39E88B", accent: "green", corner: "arrow", path: "~/contact/email" },
  { id: "linkedin", label: "LinkedIn", sub: "Professional network", color: "#39CDE8", accent: "cyan", corner: "arrow", path: "~/contact/linkedin" },
  { id: "github", label: "GitHub", sub: "Code & projects", color: "#BF83EC", accent: "purple", corner: "arrow", path: "~/contact/github" },
  { id: "card", label: "Contact Card", sub: "Save to your contacts", color: "#EAC85A", accent: "yellow", corner: "download", path: "~/contact/card.vcf" },
];

export const channelById = (id: string | undefined): Channel | undefined => CHANNELS.find((c) => c.id === id);

/* ─────────────────────────────────────────────────────────── email ── */

/**
 * A mailto: draft for the visitor's own email app. Nothing is sent by
 * KARIM.OS. The sender's name, when given, signs the message.
 */
export function mailtoHref(to: string, draft: { name?: string; subject?: string; message?: string }): string {
  const name = draft.name?.trim() ?? "";
  const subject = draft.subject?.trim() || "Hello from your portfolio";
  const body = [draft.message?.trim() ?? "", name ? `— ${name}` : ""].filter(Boolean).join("\n\n");
  const q = [`subject=${encodeURIComponent(subject)}`, ...(body ? [`body=${encodeURIComponent(body)}`] : [])].join("&");
  return `mailto:${to}?${q}`;
}

/* ─────────────────────────────────────────────────────────── vCard ── */

export interface CardProfile {
  name: string;
  title: string;
  email: string;
  location: string;
  linkedin: string;
  github: string;
  website?: string;
}

/** vCard text escaping (RFC 6350 §3.4). */
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");

/**
 * A vCard 3.0 from the verified profile only: name, title, email, city,
 * country and links. No phone number, no address beyond the city.
 */
export function vcard(p: CardProfile): string {
  const parts = p.name.trim().split(/\s+/);
  const family = parts.length > 1 ? parts[parts.length - 1] : "";
  const given = parts.length > 1 ? parts.slice(0, -1).join(" ") : parts[0];
  const [city, country] = p.location.split(",").map((s) => s.trim());
  return [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${esc(family)};${esc(given)};;;`,
    `FN:${esc(p.name)}`,
    `TITLE:${esc(p.title)}`,
    `EMAIL;TYPE=INTERNET:${p.email}`,
    `ADR;TYPE=WORK:;;;${esc(city ?? "")};;;${esc(country ?? "")}`,
    `URL;TYPE=LinkedIn:${p.linkedin}`,
    `URL;TYPE=GitHub:${p.github}`,
    ...(p.website ? [`URL:${p.website}`] : []),
    "END:VCARD",
    "",
  ].join("\r\n");
}

export const vcardFilename = (name: string) =>
  `${name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}.vcf`;

/* ─────────────────────────────────────────────────────────── clock ── */

export const TIME_ZONE = "Asia/Hebron";

/**
 * Local time in Asia/Hebron: `13:05`, `EET`/`EEST`, `UTC+2`/`UTC+3`.
 * Daylight saving comes from the platform's time-zone data, not a table.
 */
export function hebronClock(at: Date): { time: string; zone: string; offset: string } {
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit", hour12: false }).format(at);
  const tz = new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, timeZoneName: "shortOffset" }).formatToParts(at).find((p) => p.type === "timeZoneName")?.value ?? "GMT+2";
  const m = /GMT([+-]\d+)(?::(\d+))?/.exec(tz);
  const hours = m ? Number(m[1]) : 2;
  const offset = `UTC${hours >= 0 ? "+" : ""}${hours}${m?.[2] ? `:${m[2]}` : ""}`;
  const zone = hours === 3 ? "EEST" : hours === 2 ? "EET" : offset;
  return { time, zone, offset };
}

/* ─────────────────────────────────────────────────────────── radar ── */

/** The radar's design box; centre and rings in its units. */
export const RADAR = {
  w: 480,
  h: 440,
  cx: 240,
  cy: 220,
  rings: [62, 98, 134, 170] as const,
  /** Seconds per rotation. */
  period: 10,
  /** Degrees of fading trail behind the sweep. */
  trail: 64,
} as const;

/** Stationary signal points: clockwise degrees from north, radius. */
export const SIGNALS: readonly { angle: number; r: number }[] = [
  { angle: 34, r: 148 },
  { angle: 78, r: 108 },
  { angle: 128, r: 156 },
  { angle: 196, r: 86 },
  { angle: 238, r: 140 },
  { angle: 304, r: 118 },
];

/** Point at a clockwise angle from north. */
export function polar(angle: number, r: number, cx: number = RADAR.cx, cy: number = RADAR.cy) {
  const a = (angle * Math.PI) / 180;
  return { x: Math.round((cx + r * Math.sin(a)) * 100) / 100, y: Math.round((cy - r * Math.cos(a)) * 100) / 100 };
}

/** When the sweep (starting north, clockwise) passes a signal, in seconds. */
export const signalDelay = (angle: number) => Math.round(((((angle % 360) + 360) % 360) / 360) * RADAR.period * 1000) / 1000;

/** A sector of the trail between two clockwise angles. */
export function sector(from: number, to: number, r: number = RADAR.rings[3]): string {
  const a = polar(from, r);
  const b = polar(to, r);
  const large = Math.abs(to - from) > 180 ? 1 : 0;
  return `M${RADAR.cx} ${RADAR.cy}L${a.x} ${a.y}A${r} ${r} 0 ${large} 1 ${b.x} ${b.y}Z`;
}

/** The trail: thin sectors behind the sweep, fading out. */
export function trailSectors(steps = 16): { d: string; opacity: number }[] {
  const w = RADAR.trail / steps;
  return Array.from({ length: steps }, (_, i) => ({
    d: sector(-(i + 1) * w, -i * w + 0.4),
    opacity: Math.round(0.3 * (1 - i / steps) ** 1.6 * 1000) / 1000,
  }));
}

/**
 * The connection from the radar down to a channel tile: down from the
 * radar, across, down to the tile's top centre. Coordinates in px of the
 * content box. Returns the path and its length (for the travelling signal).
 */
export function linkPath(from: { x: number; y: number }, to: { x: number; y: number }): { d: string; length: number } {
  const mid = Math.round((from.y + to.y) / 2);
  const d = `M${from.x} ${from.y}V${mid}H${to.x}V${to.y}`;
  return { d, length: Math.abs(mid - from.y) + Math.abs(to.x - from.x) + Math.abs(to.y - mid) };
}
