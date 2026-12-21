import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { apps } from "../src/os/apps.ts";
import {
  CHANNELS,
  channelById,
  hebronClock,
  linkPath,
  mailtoHref,
  polar,
  RADAR,
  SIGNALS,
  signalDelay,
  trailSectors,
  vcard,
  vcardFilename,
} from "../src/os/contact-model.ts";
import { EPHEMERAL_APPS } from "../src/os/desktop-state.ts";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

// data/profile.ts imports "@/lib" (not resolvable under node --test): read
// the verified fields from its source instead.
const src = read("src/data/profile.ts");
const field = (k: string) => new RegExp(`\\b${k}: "([^"]+)"`).exec(src)![1];
const profile = {
  name: field("name"),
  primaryTitle: field("primaryTitle"),
  email: field("email"),
  location: field("location"),
  linkedin: field("linkedin"),
  github: field("github"),
};

test("four channels, each once, in the reference order and colours", () => {
  assert.deepEqual(
    CHANNELS.map((c) => [c.id, c.label, c.color]),
    [
      ["email", "Email", "#39E88B"],
      ["linkedin", "LinkedIn", "#39CDE8"],
      ["github", "GitHub", "#BF83EC"],
      ["card", "Contact Card", "#EAC85A"],
    ],
  );
  assert.equal(channelById("card")!.corner, "download");
  assert.equal(channelById("nope"), undefined);
});

test("mailto: a draft for the visitor's own mail app", () => {
  assert.equal(mailtoHref("a@b.c", {}), "mailto:a@b.c?subject=Hello%20from%20your%20portfolio");
  const href = mailtoHref("a@b.c", { name: " Jane ", subject: "Role & team", message: "Hi\nthere" });
  assert.equal(href, `mailto:a@b.c?subject=${encodeURIComponent("Role & team")}&body=${encodeURIComponent("Hi\nthere\n\n— Jane")}`);
});

test("vCard: verified profile fields only, valid 3.0 with CRLF", () => {
  const card = vcard({
    name: profile.name,
    title: profile.primaryTitle,
    email: profile.email,
    location: profile.location,
    linkedin: profile.linkedin,
    github: profile.github,
  });
  const lines = card.split("\r\n");
  assert.equal(lines[0], "BEGIN:VCARD");
  assert.equal(lines[1], "VERSION:3.0");
  assert.ok(lines.includes("N:Dwikat;Abdalkarim;;;"));
  assert.ok(lines.includes(`FN:${profile.name}`));
  assert.ok(lines.includes(`EMAIL;TYPE=INTERNET:${profile.email}`));
  assert.ok(lines.includes("ADR;TYPE=WORK:;;;Ramallah;;;Palestine"));
  assert.ok(lines.includes(`URL;TYPE=GitHub:${profile.github}`));
  assert.ok(!/^TEL/m.test(card.replace(/\r\n/g, "\n")), "no phone number");
  assert.ok(card.endsWith("END:VCARD\r\n"));
  assert.equal(vcardFilename(profile.name), "abdalkarim-dwikat.vcf");
  assert.match(vcard({ name: "A;B", title: "x,y", email: "e", location: "c", linkedin: "l", github: "g" }), /FN:A\\;B\r\nTITLE:x\\,y/);
});

test("Asia/Hebron clock: EET in winter, EEST in summer", () => {
  const winter = hebronClock(new Date("2026-01-15T10:30:00Z"));
  assert.deepEqual(winter, { time: "12:30", zone: "EET", offset: "UTC+2" });
  const summer = hebronClock(new Date("2026-07-15T10:30:00Z"));
  assert.deepEqual(summer, { time: "13:30", zone: "EEST", offset: "UTC+3" });
});

test("radar: one sweep per 10 s; signals light when the sweep passes", () => {
  assert.equal(RADAR.period, 10);
  assert.equal(RADAR.rings.length, 4);
  for (const s of SIGNALS) {
    assert.ok(s.r < RADAR.rings[3], "inside the outer ring");
    assert.ok(Math.abs(signalDelay(s.angle) - (s.angle / 360) * 10) < 0.001);
  }
  assert.equal(signalDelay(-90), 7.5);
  assert.deepEqual(polar(0, 100), { x: RADAR.cx, y: RADAR.cy - 100 });
  assert.deepEqual(polar(90, 100), { x: RADAR.cx + 100, y: RADAR.cy });
  const trail = trailSectors();
  assert.ok(trail.every((t, i) => i === 0 || t.opacity <= trail[i - 1].opacity), "trail fades");
  assert.ok(trail[0].opacity <= 0.3, "restrained");
});

test("radar → tile connection is orthogonal and measured", () => {
  const l = linkPath({ x: 500, y: 300 }, { x: 200, y: 400 });
  assert.equal(l.d, "M500 300V350H200V400");
  assert.equal(l.length, 50 + 300 + 50);
});

test("registry: Contact app and its hidden, ephemeral channel popup", () => {
  assert.equal(apps.contact.layout, 2);
  assert.ok(apps.contact.fill);
  assert.equal(apps.channel.hidden, true);
  assert.ok(EPHEMERAL_APPS.has("channel"));
  assert.match(read("src/components/os/app-components.tsx"), /apps\/contact\/ContactApp/);
  // The classic /contact page keeps its own section component.
  assert.match(read("src/components/sections/ContactSection.tsx"), /MailtoComposer/);
});

test("CSS: radar paused with the window, still under reduced motion", () => {
  const css = read("src/app/globals.css");
  assert.match(css, /\.ct-sweep \{[^}]*animation: ct-sweep 10s linear infinite/);
  assert.match(css, /\.ct-paused \* \{ animation-play-state: paused !important; \}/);
  const rm = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)", css.indexOf("@keyframes ct-flash")));
  assert.match(rm, /\.ct-sweep \{ animation: none;/);
  assert.match(rm, /\.ct-wave \{ animation: none; opacity: 0; \}/);
});
