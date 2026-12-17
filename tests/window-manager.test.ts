/**
 * KARIM.OS window manager — pure reducer tests (no DOM). `npm test`.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  MIN_H,
  MIN_W,
  TASKBAR_H,
  TOP_BAR_H,
  WORKSPACES,
  clampRect,
  emptyState,
  frameOf,
  placeWindow,
  reduce,
  snapTarget,
  usableArea,
  visibleStack,
  type WMAction,
  type WMState,
} from "../src/os/window-manager.ts";

const vp = { w: 1440, h: 900 };
const phone = { w: 390, h: 844 };

const open = (state: WMState, app: string, extra: Partial<Extract<WMAction, { type: "open" }>> = {}) =>
  reduce(state, { type: "open", app, title: app, size: { w: 700, h: 500 }, vp, ...extra });

const byApp = (s: WMState, app: string) => s.windows.find((w) => w.app === app)!;

test("opening a window focuses it and puts it on top", () => {
  let s = open(emptyState, "a");
  s = open(s, "b");
  assert.equal(s.windows.length, 2);
  assert.equal(s.focused, byApp(s, "b").id);
  assert.ok(byApp(s, "b").z > byApp(s, "a").z);
});

test("ids are unique and stable", () => {
  let s = open(emptyState, "a");
  s = open(s, "a");
  const ids = s.windows.map((w) => w.id);
  assert.equal(new Set(ids).size, 2);
});

test("singleton apps re-focus the existing window instead of opening another", () => {
  let s = open(emptyState, "a", { singleton: true });
  s = open(s, "b");
  s = reduce(s, { type: "minimize", id: byApp(s, "a").id });
  s = open(s, "a", { singleton: true, arg: "x" });
  assert.equal(s.windows.filter((w) => w.app === "a").length, 1);
  const a = byApp(s, "a");
  assert.equal(s.focused, a.id);
  assert.equal(a.minimized, false);
  assert.equal(a.arg, "x");
  s = open(s, "a", { singleton: true });
  assert.equal(byApp(s, "a").arg, undefined, "a bare re-launch returns to the default view");
});

test("focus raises; focusing the top window again does not inflate z", () => {
  let s = open(open(emptyState, "a"), "b");
  const a = byApp(s, "a").id;
  s = reduce(s, { type: "focus", id: a });
  assert.equal(s.focused, a);
  const z = s.zTop;
  s = reduce(s, { type: "focus", id: a });
  assert.equal(s.zTop, z);
});

test("closing the focused window hands focus to the next one on top", () => {
  let s = open(open(open(emptyState, "a"), "b"), "c");
  s = reduce(s, { type: "close", id: byApp(s, "c").id });
  assert.equal(s.focused, byApp(s, "b").id);
  s = reduce(s, { type: "close", id: byApp(s, "b").id });
  s = reduce(s, { type: "close", id: byApp(s, "a").id });
  assert.equal(s.focused, null);
  assert.equal(s.windows.length, 0);
});

test("minimize and restore through the taskbar toggle", () => {
  let s = open(open(emptyState, "a"), "b");
  const b = byApp(s, "b").id;
  s = reduce(s, { type: "toggleMinimize", id: b }); // focused → minimise
  assert.equal(byApp(s, "b").minimized, true);
  assert.equal(s.focused, byApp(s, "a").id);
  s = reduce(s, { type: "toggleMinimize", id: b }); // minimised → restore + focus
  assert.equal(byApp(s, "b").minimized, false);
  assert.equal(s.focused, b);
  const a = byApp(s, "a").id;
  s = reduce(s, { type: "toggleMinimize", id: a }); // behind → bring forward, not minimise
  assert.equal(byApp(s, "a").minimized, false);
  assert.equal(s.focused, a);
});

test("maximize keeps the previous rect for restore", () => {
  let s = open(emptyState, "a");
  const id = byApp(s, "a").id;
  const before = byApp(s, "a").rect;
  s = reduce(s, { type: "toggleMaximize", id });
  assert.equal(byApp(s, "a").mode, "maximized");
  assert.deepEqual(frameOf(byApp(s, "a"), vp), usableArea(vp));
  s = reduce(s, { type: "toggleMaximize", id });
  assert.equal(byApp(s, "a").mode, "normal");
  assert.deepEqual(byApp(s, "a").rect, before);
});

test("snap halves fill the usable area exactly", () => {
  let s = open(emptyState, "a");
  const id = byApp(s, "a").id;
  s = reduce(s, { type: "snap", id, to: "snap-left" });
  const left = frameOf(byApp(s, "a"), vp);
  s = reduce(s, { type: "snap", id, to: "snap-right" });
  const right = frameOf(byApp(s, "a"), vp);
  const area = usableArea(vp);
  assert.equal(left.x, 0);
  assert.equal(left.w + right.w, area.w);
  assert.equal(right.x, left.w);
  assert.equal(left.y, TOP_BAR_H);
  assert.equal(left.h, vp.h - TOP_BAR_H - TASKBAR_H);
});

test("snap targets: top edge maximises, side edges snap, none on phones", () => {
  assert.equal(snapTarget(700, TOP_BAR_H + 2, vp), "maximized");
  assert.equal(snapTarget(2, 400, vp), "snap-left");
  assert.equal(snapTarget(vp.w - 2, 400, vp), "snap-right");
  assert.equal(snapTarget(700, 400, vp), null);
  assert.equal(snapTarget(2, 400, phone), null);
});

/** True when the rect lies wholly between the bars and inside the viewport. */
function inside(r: { x: number; y: number; w: number; h: number }, v: { w: number; h: number }) {
  return r.x >= 0 && r.y >= TOP_BAR_H && r.x + r.w <= v.w && r.y + r.h <= v.h - TASKBAR_H;
}

test("moving a window can never put it under a bar or off screen", () => {
  let s = open(emptyState, "a");
  const id = byApp(s, "a").id;
  s = reduce(s, { type: "move", id, x: -5000, y: -5000, vp });
  let r = byApp(s, "a").rect;
  assert.equal(r.x, 0);
  assert.equal(r.y, TOP_BAR_H);
  s = reduce(s, { type: "move", id, x: 99999, y: 99999, vp });
  r = byApp(s, "a").rect;
  assert.equal(r.x + r.w, vp.w);
  assert.equal(r.y + r.h, vp.h - TASKBAR_H, "the bottom edge stops at the taskbar");
  assert.ok(inside(r, vp));
});

test("windows larger than the usable area are shrunk to fit it", () => {
  const r = clampRect({ x: 0, y: 0, w: 5000, h: 5000 }, vp);
  const a = usableArea(vp);
  assert.deepEqual(r, a);
  const tiny = { w: 300, h: 200 };
  const t = clampRect({ x: 50, y: 50, w: 640, h: 560 }, tiny);
  assert.ok(inside(t, tiny), JSON.stringify(t));
});

test("restoring a maximised window after the viewport shrank stays usable", () => {
  let s = open(emptyState, "a");
  const id = byApp(s, "a").id;
  s = reduce(s, { type: "move", id, x: 900, y: 500, vp });
  s = reduce(s, { type: "toggleMaximize", id });
  const small = { w: 1024, h: 600 };
  s = reduce(s, { type: "viewport", vp: small });
  s = reduce(s, { type: "toggleMaximize", id });
  const w = byApp(s, "a");
  assert.equal(w.mode, "normal");
  assert.ok(inside(frameOf(w, small), small), JSON.stringify(w.rect));
});

test("resize respects the minimum size", () => {
  let s = open(emptyState, "a");
  const id = byApp(s, "a").id;
  s = reduce(s, { type: "resize", id, rect: { x: 100, y: 100, w: 10, h: 10 }, vp });
  assert.equal(byApp(s, "a").rect.w, MIN_W);
  assert.equal(byApp(s, "a").rect.h, MIN_H);
});

test("a viewport shrink pulls windows back into reach; phones maximise", () => {
  let s = open(emptyState, "a");
  const id = byApp(s, "a").id;
  s = reduce(s, { type: "move", id, x: 1300, y: 700, vp });
  s = reduce(s, { type: "viewport", vp: { w: 800, h: 600 } });
  const r = byApp(s, "a").rect;
  assert.ok(inside(r, { w: 800, h: 600 }), JSON.stringify(r));
  s = reduce(s, { type: "viewport", vp: phone });
  assert.equal(byApp(s, "a").mode, "maximized");
});

test("compact launches open maximised", () => {
  const s = open(emptyState, "a", { compact: true, vp: phone });
  assert.equal(byApp(s, "a").mode, "maximized");
});

test("new windows fit small screens and cascade instead of stacking exactly", () => {
  const r = placeWindow({ w: 2000, h: 2000 }, { w: 1024, h: 700 }, 0);
  const a = usableArea({ w: 1024, h: 700 });
  assert.ok(r.w <= a.w && r.h <= a.h);
  let s = open(emptyState, "a");
  s = open(s, "b");
  assert.notDeepEqual(byApp(s, "a").rect, byApp(s, "b").rect);
});

test("centred windows materialise once, then behave normally", () => {
  let s = open(emptyState, "w", { centered: true });
  const id = byApp(s, "w").id;
  assert.equal(byApp(s, "w").centered, true);
  s = reduce(s, { type: "materialize", id, rect: { x: 400, y: 100, w: 640, h: 590 }, vp });
  assert.equal(byApp(s, "w").centered, false);
  assert.deepEqual(byApp(s, "w").rect, { x: 400, y: 100, w: 640, h: 590 });
  // A second materialise is ignored.
  s = reduce(s, { type: "materialize", id, rect: { x: 0, y: 0, w: 400, h: 400 }, vp });
  assert.equal(byApp(s, "w").rect.x, 400);
});

test("workspaces isolate windows and focus", () => {
  let s = open(emptyState, "a");
  s = reduce(s, { type: "workspace", n: 2 });
  assert.equal(s.focused, null);
  assert.equal(visibleStack(s).length, 0);
  s = open(s, "b");
  assert.equal(byApp(s, "b").workspace, 2);
  s = reduce(s, { type: "workspace", n: 0 });
  assert.equal(s.focused, byApp(s, "a").id);
  s = reduce(s, { type: "workspace", n: 99 });
  assert.equal(s.workspace, WORKSPACES - 1);
  // Focusing a window elsewhere switches to its workspace.
  s = reduce(s, { type: "focus", id: byApp(s, "a").id });
  assert.equal(s.workspace, 0);
});

test("cycling visits every window and wraps", () => {
  let s = open(open(open(emptyState, "a"), "b"), "c");
  const seen = new Set<string>();
  for (let i = 0; i < 3; i += 1) {
    s = reduce(s, { type: "cycle", dir: 1 });
    seen.add(s.focused!);
  }
  assert.equal(seen.size, 3);
  const top = s.focused;
  s = reduce(s, { type: "cycle", dir: -1 });
  assert.notEqual(s.focused, top);
});

test("show desktop minimises the active workspace only", () => {
  let s = open(emptyState, "a");
  s = reduce(s, { type: "workspace", n: 1 });
  s = open(s, "b");
  s = reduce(s, { type: "showDesktop" });
  assert.equal(byApp(s, "b").minimized, true);
  assert.equal(byApp(s, "a").minimized, false);
  assert.equal(s.focused, null);
});

test("unknown ids are no-ops", () => {
  const s = open(emptyState, "a");
  for (const type of ["close", "focus", "minimize", "toggleMinimize", "toggleMaximize"] as const) {
    assert.equal(reduce(s, { type, id: "nope" }), s);
  }
});

test("clampRect is idempotent", () => {
  const r = clampRect({ x: -900, y: 5, w: 50, h: 5000 }, vp);
  assert.deepEqual(clampRect(r, vp), r);
});
