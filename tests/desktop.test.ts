/**
 * KARIM.OS desktop — application registry and boot-integration checks.
 *
 * The boot cinematic finds its destination by CSS selector. These tests pin
 * the contract that lets the animation run with its configuration untouched:
 * every selector it reveals into must exist in the desktop's markup.
 * Static source checks — no DOM needed. `npm test`.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";

import { resolveBootConfig } from "../src/components/boot/boot-transition.config.ts";
import { appList, apps, desktopShortcuts, isAppId, pinnedApps, searchApps } from "../src/os/apps.ts";

const root = path.resolve(import.meta.dirname, "..");
const osDir = path.join(root, "src/components/os");

function sourceOf(dir: string): string {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && e.name.endsWith(".tsx"))
    .map((e) => readFileSync(path.join(e.parentPath, e.name), "utf8"))
    .join("\n");
}

test("every boot landing target exists in the desktop markup", () => {
  const src = sourceOf(osDir);
  const cfg = resolveBootConfig("silk");
  const selectors = [...cfg.reveal.regions.map((r) => r.selector), ...cfg.reveal.edges.map((e) => e.selector)];
  for (const sel of selectors) {
    const m = /^\[([a-z-]+)="([^"]+)"\]$/.exec(sel);
    assert.ok(m, `unexpected selector shape: ${sel}`);
    assert.ok(src.includes(`${m[1]}="${m[2]}"`), `desktop is missing ${sel}`);
  }
});

test("the desktop is the home route and renders the boot overlay", () => {
  const page = readFileSync(path.join(root, "src/app/page.tsx"), "utf8");
  assert.match(page, /<Desktop \/>/);
  assert.match(readFileSync(path.join(osDir, "Desktop.tsx"), "utf8"), /<BootOverlay run=\{desktop\.bootRun\} \/>/);
});

test("standalone section routes still exist (shareable URLs preserved)", () => {
  for (const route of ["about", "projects", "projects/[slug]", "experience", "skills", "education", "contact"]) {
    assert.ok(existsSync(path.join(root, "src/app/(site)", route, "page.tsx")), route);
  }
});

test("registry ids match their keys and are all reachable", () => {
  for (const [key, def] of Object.entries(apps)) assert.equal(def.id, key);
  for (const id of [...desktopShortcuts, ...pinnedApps]) assert.ok(isAppId(id), id);
  assert.ok(!isAppId("toString"), "prototype keys are not apps");
});

test("the brief's desktop shortcuts are all present", () => {
  const labels = desktopShortcuts.map((id) => apps[id].label ?? apps[id].title);
  for (const want of ["Home", "About Me", "Projects", "Experience", "Education", "Skills", "Resume.pdf", "Terminal", "Workshop", "Home Lab", "Contact"]) {
    assert.ok(labels.includes(want), want);
  }
});

test("planned apps carry a visitor-facing note; app hrefs are internal paths", () => {
  for (const app of appList) {
    if (app.status === "planned") {
      assert.ok(app.plannedNote, `${app.id} needs a plannedNote`);
      assert.doesNotMatch(app.plannedNote!, /batch/i, `${app.id}: no development-process wording`);
    }
    if (app.href) assert.match(app.href, /^\/[a-z/-]*$/);
  }
});

test("launcher search ranks exact titles first and matches keywords", () => {
  assert.equal(searchApps("terminal")[0].id, "terminal");
  assert.equal(searchApps("cv")[0].id, "resume");
  assert.equal(searchApps("RESUME")[0].id, "resume");
  assert.equal(searchApps("").length, appList.length);
  assert.equal(searchApps("zzzz-nothing").length, 0);
});
