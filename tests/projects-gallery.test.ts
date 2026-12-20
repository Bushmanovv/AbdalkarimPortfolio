/**
 * Projects gallery model and the desktop's Games entry.
 * Run: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { projects } from "../src/data/projects.ts";
import {
  GALLERY_FILTERS,
  areasOf,
  availableFilters,
  galleryView,
  inFilter,
  isGalleryFilter,
  naturalCase,
  statusLabel,
} from "../src/os/project-gallery.ts";
import { apps, desktopColumns, desktopShortcuts, gameApps, isAppId, searchApps } from "../src/os/apps.ts";
import type { Project } from "../src/types/index.ts";

const published = projects.filter((p) => !p.draft);

test("'All' shows every published project exactly once, featured first as selected work", () => {
  const all = galleryView(projects, "all");
  const shown = [...all.selected, ...all.labs].map((p) => p.slug);
  assert.equal(shown.length, published.length);
  assert.equal(new Set(shown).size, shown.length, "no duplicates");
  assert.deepEqual(new Set(shown), new Set(published.map((p) => p.slug)), "nothing silently removed");
  assert.ok(all.selected.every((p) => p.featured));
  assert.ok(all.labs.every((p) => !p.featured));
  assert.ok(!shown.some((s) => projects.find((p) => p.slug === s)?.draft), "drafts stay hidden");
});

test("filters group domains, allow several areas per project and never come out empty", () => {
  const p = (category: Project["category"]) => ({ category }) as Project;
  assert.ok(inFilter(p(["ai", "embedded"]), "ai"));
  assert.ok(inFilter(p(["ai", "embedded"]), "hardware"));
  assert.ok(!inFilter(p(["ai", "embedded"]), "software"));
  assert.ok(inFilter(p(["computer-vision"]), "ai"));
  assert.ok(inFilter(p(["verification"]), "hardware"));
  assert.ok(inFilter(p(["academic"]), "all"));
  assert.deepEqual(areasOf(p(["software", "ai", "digital-design"])), ["Software", "Hardware", "AI & ML"]);

  for (const f of availableFilters(projects)) {
    const v = galleryView(projects, f.id);
    assert.ok(v.selected.length + v.labs.length > 0, `${f.id} is not empty`);
  }
  assert.ok(!availableFilters([]).some((f) => f.id !== "all"), "no data, no area filters");
  assert.ok(isGalleryFilter("hardware") && !isGalleryFilter("infrastructure") && !isGalleryFilter(undefined));
  assert.equal(GALLERY_FILTERS[0].id, "all");
});

test("status shows only for unfinished work; labels read in natural case", () => {
  assert.equal(statusLabel({ status: "completed" } as Project), null);
  assert.equal(statusLabel({} as Project), null);
  assert.equal(statusLabel({ status: "in-development" } as Project), "In development");
  assert.equal(naturalCase("AI · SIGNAL PROCESSING · EMBEDDED"), "AI · Signal processing · Embedded");
  assert.equal(naturalCase("GENERATIVE AI · BACKEND · RAG"), "Generative AI · Backend · RAG");
  assert.equal(naturalCase("FULL-STACK · DATABASES"), "Full-stack · Databases");
});

test("desktop icons: two fixed columns of six, every shortcut once, Games instead of two game icons", () => {
  assert.equal(desktopColumns.length, 2);
  assert.ok(desktopColumns.every((c) => c.length === 6));
  assert.deepEqual(desktopShortcuts, [...desktopColumns[0], ...desktopColumns[1]]);
  assert.equal(new Set(desktopShortcuts).size, desktopShortcuts.length);
  assert.deepEqual([...desktopColumns[1]], ["terminal", "workshop", "homelab", "games", "contact", "resume"]);
  assert.ok(desktopShortcuts.includes("games"));
  assert.ok(!desktopShortcuts.includes("snake") && !desktopShortcuts.includes("mines"));
});

test("the Games app lists existing games, which stay launchable on their own", () => {
  assert.ok(isAppId("games") && apps.games.status === "ready" && apps.games.singleton);
  assert.deepEqual([...gameApps], ["snake", "mines"]);
  for (const id of gameApps) assert.ok(isAppId(id) && apps[id].status === "ready", id);
  assert.equal(searchApps("games")[0].id, "games");
  assert.ok(searchApps("snake").some((a) => a.id === "snake"), "Snake is still found by name");
});
