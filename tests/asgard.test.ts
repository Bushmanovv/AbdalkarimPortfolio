import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { ASGARD_EXPERIMENTS } from "../src/data/asgard-experiments.ts";
import { ASGARD_MODULES } from "../src/data/asgard-modules.ts";
import { apps, desktopColumns } from "../src/os/apps.ts";
import {
  asgardTree,
  chronological,
  countLabel,
  edgePath,
  EMPTY_FILTER,
  entryClass,
  experimentsFor,
  filterJournal,
  GRID,
  MODULE_IDS,
  moduleCounts,
  neighbours,
  parseView,
  treeLayout,
  viewArg,
  viewPath,
  YGG_EDGES,
  YGG_TIERS,
  type TreeNodeId,
} from "../src/os/asgard-model.ts";
import {
  advance,
  alertState,
  arrayState,
  authorize,
  backupPoints,
  canPlace,
  COMPUTE_NODES,
  filterLogs,
  freshPipeline,
  initialLogs,
  initialTelemetry,
  isDocumentationIp,
  LEVELS,
  NET_DEVICES,
  NET_HOSTS,
  POLICY,
  prng,
  raidInfo,
  recover,
  SEGMENTS,
  sendPacket,
  STAGES,
  subnet,
  telemetryStep,
} from "../src/os/asgard-sim.ts";
import { fromRecord } from "../src/os/desktop-state.ts";
import { execute } from "../src/os/shell.ts";
import { HOME, VFS } from "../src/os/vfs.ts";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

/* ── modules and data ─────────────────────────────────────────────── */

test("ten modules, the 3 × 3 grid plus YGGDRASIL, each with a technical subtitle", () => {
  assert.deepEqual(ASGARD_MODULES.map((m) => m.id), [...MODULE_IDS]);
  assert.deepEqual([...GRID], ["odin", "thor", "loki", "freya", "heimdall", "tyr", "hermod", "mimir", "baldr"]);
  const subtitles = Object.fromEntries(ASGARD_MODULES.map((m) => [m.name, m.subtitle]));
  assert.deepEqual(subtitles, {
    ODIN: "Monitoring & Observability",
    THOR: "Compute & Virtualization",
    LOKI: "Logging & Troubleshooting",
    FREYA: "Storage & Data Management",
    HEIMDALL: "Networking & Security",
    TYR: "Identity & Access Management",
    HERMOD: "Automation & CI/CD",
    MIMIR: "Engineering Journal",
    BALDR: "Backup & Disaster Recovery",
    YGGDRASIL: "Infrastructure Topology",
  });
  // Discipline colours only.
  for (const m of ASGARD_MODULES) assert.ok(["green", "cyan", "yellow"].includes(m.accent), m.id);
});

test("experiments: unique ids and slugs, known modules, related entries exist", () => {
  const ids = new Set<string>();
  const slugs = new Set<string>();
  for (const e of ASGARD_EXPERIMENTS) {
    assert.ok(!ids.has(e.id) && !slugs.has(e.slug), e.slug);
    ids.add(e.id);
    slugs.add(e.slug);
    assert.match(e.slug, /^[a-z0-9-]+$/);
    assert.ok(MODULE_IDS.includes(e.module), e.slug);
    for (const r of e.related ?? []) assert.ok(ASGARD_EXPERIMENTS.some((x) => x.slug === r), `${e.slug} → ${r}`);
  }
});

test("honesty: nothing planned has results or a date; completed work is verified or a simulation", () => {
  for (const e of ASGARD_EXPERIMENTS) {
    if (e.status === "planned") {
      assert.equal(e.date, undefined, e.slug);
      assert.ok(!e.results?.length && !e.lessons?.length, `${e.slug}: planned work has no results`);
      assert.equal(entryClass(e), "planned");
    }
    if (e.status === "completed" && e.kind === "experiment") {
      assert.ok(["project", "repository"].includes(e.source.kind), `${e.slug}: completed work needs a verifiable source`);
      assert.equal(entryClass(e), "verified");
    }
    if (e.kind === "simulation") assert.equal(entryClass(e), "simulation");
  }
  // Project sources point at real portfolio projects.
  const projects = read("src/data/projects.ts");
  for (const e of ASGARD_EXPERIMENTS) if (e.source.kind === "project") assert.ok(projects.includes(`slug: "${e.source.slug}"`), e.source.slug);
  for (const m of ASGARD_MODULES) for (const p of m.projects) assert.ok(projects.includes(`slug: "${p.slug}"`), p.slug);
});

test("module entries: verified first, then simulations, then planned; card counts", () => {
  const thor = experimentsFor("thor", ASGARD_EXPERIMENTS);
  const classes = thor.map(entryClass);
  assert.deepEqual(classes, [...classes].sort((a, b) => ["verified", "simulation", "planned"].indexOf(a) - ["verified", "simulation", "planned"].indexOf(b)));
  assert.ok(experimentsFor("freya", ASGARD_EXPERIMENTS).some((e) => e.slug === "containerised-application-stack"), "`also` modules list shared entries");
  assert.equal(countLabel(moduleCounts("mimir", ASGARD_EXPERIMENTS)), null, "no count without data");
  assert.match(countLabel(moduleCounts("hermod", ASGARD_EXPERIMENTS))!, /1 verified/);
});

/* ── navigation ───────────────────────────────────────────────────── */

test("views: window argument ⇄ view, with aliases and safe fallbacks", () => {
  assert.deepEqual(parseView("", ASGARD_EXPERIMENTS), { module: null });
  assert.deepEqual(parseView("HEIMDALL", ASGARD_EXPERIMENTS), { module: "heimdall" });
  assert.deepEqual(parseView("topology", ASGARD_EXPERIMENTS), { module: "yggdrasil" });
  assert.deepEqual(parseView("journal", ASGARD_EXPERIMENTS), { module: "mimir" });
  assert.deepEqual(parseView("hermod/static-export-pipeline", ASGARD_EXPERIMENTS), { module: "hermod", experiment: "static-export-pipeline" });
  assert.deepEqual(parseView("odin/nope", ASGARD_EXPERIMENTS), { module: "odin" });
  assert.deepEqual(parseView("valhalla", ASGARD_EXPERIMENTS), { module: null });
  assert.deepEqual(parseView(42, ASGARD_EXPERIMENTS), { module: null });
  assert.equal(viewArg({ module: "thor", experiment: "x" }), "thor/x");
  assert.equal(viewPath({ module: "thor" }), "~/asgard/thor");
});

/* ── MIMIR ────────────────────────────────────────────────────────── */

test("journal: newest first, undated last; filters by module, status, topic, date and text", () => {
  const all = chronological(ASGARD_EXPERIMENTS);
  const dated = all.filter((e) => e.date);
  assert.deepEqual(dated.map((e) => e.date), [...dated.map((e) => e.date!)].sort().reverse());
  assert.ok(all.slice(dated.length).every((e) => !e.date));
  const f = (o: Partial<typeof EMPTY_FILTER>) => filterJournal(ASGARD_EXPERIMENTS, { ...EMPTY_FILTER, ...o }, ASGARD_MODULES);
  assert.ok(f({ module: "heimdall" }).every((e) => e.module === "heimdall" || e.also?.includes("heimdall")));
  assert.ok(f({ status: "planned" }).every((e) => e.status === "planned"));
  assert.ok(f({ date: "undated" }).every((e) => !e.date));
  assert.ok(f({ date: "2026" }).every((e) => e.date?.startsWith("2026")));
  assert.ok(f({ topic: "Subnetting" }).length >= 1);
  assert.deepEqual(f({ q: "github actions" }).map((e) => e.slug), ["static-export-pipeline"]);
  assert.equal(f({ q: "zzzz" }).length, 0);
});

/* ── YGGDRASIL ────────────────────────────────────────────────────── */

test("YGGDRASIL: every module is in the tree, reachable from the root", () => {
  const ids = YGG_TIERS.flat();
  assert.deepEqual(new Set(ids), new Set<TreeNodeId>(["asgard", ...MODULE_IDS.filter((m) => m !== "yggdrasil")]));
  const seen = new Set<TreeNodeId>(["asgard"]);
  for (let changed = true; changed; ) {
    changed = false;
    for (const e of YGG_EDGES) {
      if (seen.has(e.from) && !seen.has(e.to)) {
        seen.add(e.to);
        changed = true;
      }
    }
  }
  assert.equal(seen.size, ids.length);
  assert.deepEqual(neighbours("thor").upstream.map((x) => x.id).sort(), ["asgard", "heimdall"]);
});

test("YGGDRASIL: branches are orthogonal and never cross another node's box", () => {
  for (const portrait of [false, true]) {
    const L = treeLayout(portrait);
    for (const e of YGG_EDGES) {
      const { d, length } = edgePath(L, e);
      assert.ok(length > 0, `${e.from}-${e.to}`);
      // Walk the path's segments.
      const pts: { x: number; y: number }[] = [];
      let x = 0;
      let y = 0;
      for (const [, cmd, n] of d.matchAll(/([MVH])([-\d.]+(?: [-\d.]+)?)/g)) {
        if (cmd === "M") [x, y] = n.split(" ").map(Number);
        if (cmd === "V") y = Number(n);
        if (cmd === "H") x = Number(n);
        pts.push({ x, y });
      }
      for (const [id, p] of Object.entries(L.nodes)) {
        if (id === e.from || id === e.to) continue;
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1];
          const b = pts[i];
          const minX = Math.min(a.x, b.x), maxX = Math.max(a.x, b.x), minY = Math.min(a.y, b.y), maxY = Math.max(a.y, b.y);
          const hit = maxX > p.x - L.box.w && minX < p.x + L.box.w && maxY > p.y - L.box.h && minY < p.y + L.box.h;
          assert.ok(!hit, `${portrait ? "portrait" : "wide"}: ${e.from}→${e.to} crosses ${id}`);
        }
      }
    }
  }
});

/* ── simulations ──────────────────────────────────────────────────── */

test("ODIN: seeded telemetry is deterministic; injected load fires the alert", () => {
  assert.deepEqual(initialTelemetry(3), initialTelemetry(3));
  const r = prng(1);
  let s = initialTelemetry();
  s = s.map((n, i) => (i === 0 ? { ...n, load: 10 } : n));
  for (let i = 0; i < 8; i++) s = telemetryStep(s, r);
  assert.equal(alertState(s[0].cpu), "firing");
  assert.equal(alertState([10, 90]), "pending");
  assert.equal(alertState([90, 90, 90, 40]), "ok");
});

test("THOR: placement respects host type and never overcommits memory", () => {
  const [hv1, , ct1, bm1] = COMPUTE_NODES;
  assert.equal(canPlace(hv1, { name: "x", kind: "vm", vcpu: 2, memGb: 4 }).ok, true);
  assert.equal(canPlace(hv1, { name: "x", kind: "container", vcpu: 1, memGb: 1 }).ok, false);
  assert.equal(canPlace(ct1, { name: "x", kind: "vm", vcpu: 1, memGb: 1 }).ok, false);
  assert.equal(canPlace(bm1, { name: "x", kind: "vm", vcpu: 1, memGb: 1 }).ok, false);
  const r = canPlace(hv1, { name: "x", kind: "vm", vcpu: 2, memGb: 40 });
  assert.ok(!r.ok && /memory/i.test(r.reason));
});

test("LOKI: filters by level and text", () => {
  const logs = initialLogs();
  assert.equal(filterLogs(logs, new Set(LEVELS), "").length, logs.length);
  assert.ok(filterLogs(logs, new Set(["WARN"] as const), "").every((l) => l.level === "WARN"));
  assert.ok(filterLogs(logs, new Set(LEVELS), "cache").every((l) => /cache/.test(`${l.source} ${l.msg}`)));
});

test("FREYA: RAID capacity and failure tolerance", () => {
  assert.equal(raidInfo("0").usable, 16);
  assert.equal(raidInfo("1").usable, 4);
  assert.equal(raidInfo("5").usable, 12);
  assert.equal(raidInfo("10").usable, 8);
  assert.equal(arrayState("0", new Set([2])), "failed");
  assert.equal(arrayState("5", new Set([2])), "degraded");
  assert.equal(arrayState("5", new Set([1, 2])), "failed");
  assert.equal(arrayState("10", new Set([0, 2])), "degraded");
  assert.equal(arrayState("10", new Set([0, 1])), "failed");
  assert.equal(arrayState("1", new Set([0, 1, 2])), "degraded");
});

test("HEIMDALL: documentation addresses only; packets follow the access list", () => {
  for (const h of NET_HOSTS) assert.ok(isDocumentationIp(h.ip), h.ip);
  for (const s of SEGMENTS) assert.ok(isDocumentationIp(s.gateway) && isDocumentationIp(s.cidr.split("/")[0]), s.cidr);
  for (const d of NET_DEVICES) for (const i of d.interfaces) for (const ip of i.detail.match(/\d+\.\d+\.\d+\.\d+/g) ?? []) assert.ok(isDocumentationIp(ip), ip);

  const http = sendPacket("ws", "web", "http");
  assert.ok(http.allowed && http.rule?.n === 30);
  assert.deepEqual(http.path, ["ws", "sw", "rtr", "sw", "web"]);
  const ssh = sendPacket("ws", "web", "ssh");
  assert.ok(!ssh.allowed && ssh.rule?.n === 50);
  assert.deepEqual(ssh.path, ["ws", "sw", "rtr"], "a denied packet stops at the router");
  const lab = sendPacket("test", "db", "icmp");
  assert.ok(!lab.allowed && lab.rule?.n === 60);
  const inbound = sendPacket("ext", "db", "http");
  assert.ok(!inbound.allowed && inbound.rule?.n === 20);
  assert.deepEqual(inbound.path, ["ext", "fw"]);
  assert.ok(sendPacket("ext", "web", "http").allowed);
  assert.ok(sendPacket("web", "db", "ssh").allowed && sendPacket("web", "db", "ssh").rule === null, "same VLAN is switched");
  const implicit = sendPacket("test", "ws", "http");
  assert.ok(!implicit.allowed && implicit.rule === null && /implicit deny/.test(implicit.explanation));
});

test("HEIMDALL: subnet calculator", () => {
  assert.deepEqual(subnet("192.0.2.64/26"), { network: "192.0.2.64", broadcast: "192.0.2.127", mask: "255.255.255.192", prefix: 26, hosts: 62, first: "192.0.2.65", last: "192.0.2.126" });
  assert.equal(subnet("198.51.100.7/24")!.network, "198.51.100.0");
  assert.equal(subnet("203.0.113.1/32")!.hosts, 1);
  assert.equal(subnet("10.0.0.0/33"), null);
  assert.equal(subnet("300.1.1.1/8"), null);
  assert.equal(subnet("nonsense"), null);
});

test("TYR: least privilege, MFA for privileged actions", () => {
  assert.equal(authorize("operator", "restart", { mfa: false }).granted, true);
  assert.equal(authorize("operator", "deploy", { mfa: true }).granted, false);
  assert.equal(authorize("admin", "firewall", { mfa: true }).granted, true);
  assert.equal(authorize("admin", "firewall", { mfa: false }).granted, false);
  assert.equal(authorize("auditor", "audit", { mfa: false }).granted, true);
  assert.ok(!POLICY.admin.includes("audit"), "admins do not audit themselves");
});

test("HERMOD: stages in order, approval gate, failures and rollback", () => {
  assert.deepEqual(STAGES.map((s) => s.label), ["SOURCE", "BUILD", "TEST", "APPROVAL", "DEPLOY", "VERIFY"]);
  const ok = { failTest: false, failVerify: false };
  let p = advance(freshPipeline(), ok);
  for (let i = 0; i < 10; i++) p = advance(p, ok);
  assert.equal(p.states[3], "waiting", "waits for approval");
  p = advance(p, ok, true);
  for (let i = 0; i < 5; i++) p = advance(p, ok);
  assert.ok(p.done && p.states.every((s) => s === "passed"));

  let f = advance(freshPipeline(), { failTest: true, failVerify: false });
  for (let i = 0; i < 6; i++) f = advance(f, { failTest: true, failVerify: false });
  assert.ok(f.done && f.states[2] === "failed" && f.states.slice(3).every((s) => s === "skipped"));

  const fv = { failTest: false, failVerify: true };
  let v = advance(freshPipeline(), fv);
  for (let i = 0; i < 4; i++) v = advance(v, fv);
  v = advance(v, fv, true);
  for (let i = 0; i < 4; i++) v = advance(v, fv);
  assert.ok(v.done && v.states[5] === "failed" && v.states[4] === "rolled-back");
});

test("BALDR: RPO is time since the last backup; RTO grows with the restore chain", () => {
  assert.equal(backupPoints("daily-full").length, 1);
  assert.equal(backupPoints("full-plus-incremental").length, 6);
  const full = recover("daily-full", 14.5);
  assert.equal(full.rpoHours, 14.5);
  assert.equal(full.rtoMinutes, 52);
  const inc = recover("full-plus-incremental", 14.5);
  assert.equal(inc.rpoHours, 2.5);
  assert.equal(inc.lastBackup.hour, 12);
  assert.equal(inc.rtoMinutes, 52 + 3 * 8);
});

/* ── integration ──────────────────────────────────────────────────── */

test("registry: ASGARD replaces Home Lab on the desktop", () => {
  assert.equal(apps.asgard.title, "ASGARD");
  assert.equal(apps.asgard.status, "ready");
  assert.ok(!("homelab" in apps));
  assert.ok(desktopColumns[1].includes("asgard"));
  assert.match(read("src/components/os/app-components.tsx"), /apps\/asgard\/AsgardApp/);
});

test("saved desktops: a Home Lab window reopens as ASGARD", () => {
  const vp = { w: 1440, h: 900 };
  const record = {
    windows: [{ id: "homelab-4", app: "homelab", title: "Home Lab", rect: { x: 100, y: 80, w: 860, h: 580 }, mode: "normal", minimized: false, z: 1, workspace: 0 }],
    focused: "homelab-4",
    workspace: 0,
  };
  const s = fromRecord(record, { vp, isApp: (a) => a in apps, isSingleton: () => true });
  assert.ok(s);
  assert.equal(s.windows[0].app, "asgard");
  assert.equal(s.windows[0].id, "asgard-4");
  assert.equal(s.windows[0].title, "ASGARD");
  assert.equal(s.focused, "asgard-4");
});

const fs = () =>
  new VFS({
    profile: { name: "N", username: "karim", host: "h", primaryTitle: "T", location: "L", email: "e", github: "g", linkedin: "l", status: "s", welcomeIntro: "w", welcomeDomains: [] },
    languages: [],
    projects: [],
    experience: [],
    skillGroups: [],
    education: { institution: "", degree: "", year: "", location: "", coursework: [] },
    certifications: [],
    asgard: asgardTree(ASGARD_MODULES, ASGARD_EXPERIMENTS),
  });

test("file system: ~/asgard has a README and one directory per module", () => {
  const v = fs();
  const names = v.list(`${HOME}/asgard`).map((n) => n.name).sort();
  assert.deepEqual(names, ["README.md", ...MODULE_IDS].sort());
  const readme = v.get(`${HOME}/asgard/README.md`);
  assert.ok(readme?.kind === "file" && readme.opens?.app === "asgard" && readme.readonly);
  const exp = v.get(`${HOME}/asgard/hermod/static-export-pipeline.md`);
  assert.ok(exp?.kind === "file" && exp.opens?.arg === "hermod/static-export-pipeline");
  assert.match(exp.content, /Verified · Completed · HERMOD/);
  const journal = v.get(`${HOME}/asgard/mimir/journal.md`);
  assert.ok(journal?.kind === "file" && /Planned/.test(journal.content));
  assert.equal(v.remove(`${HOME}/asgard/README.md`).ok, false, "portfolio files cannot be removed");
});

test("terminal: asgard commands open the app or print help; nothing else", () => {
  const env = { vfs: fs(), cwd: HOME, history: [] };
  assert.deepEqual(execute("asgard", env).open, { app: "asgard" });
  assert.match(execute("asgard --help", env).lines.map((l) => l.text).join("\n"), /open <module>/);
  const mods = execute("asgard --modules", env).lines.map((l) => l.text).join("\n");
  for (const m of ASGARD_MODULES) assert.ok(mods.includes(m.name), m.name);
  assert.deepEqual(execute("asgard open heimdall", env).open, { app: "asgard", arg: "heimdall" });
  assert.deepEqual(execute("asgard open ODIN", env).open, { app: "asgard", arg: "odin" });
  assert.deepEqual(execute("asgard topology", env).open, { app: "asgard", arg: "yggdrasil" });
  assert.deepEqual(execute("asgard journal", env).open, { app: "asgard", arg: "mimir" });
  const bad = execute("asgard open valhalla", env);
  assert.equal(bad.open, undefined);
  assert.equal(bad.status, 1);
  assert.equal(execute("asgard --scan 192.0.2.1", env).status, 2);
  assert.deepEqual(execute("open homelab", env).open, { app: "asgard" }, "the old name still opens ASGARD");
  assert.deepEqual(execute("cd asgard && ls", env).lines.map((l) => l.text).join(" ").split(/\s+/).filter(Boolean).map((n) => n.replace(/\/$/, "")).sort(), ["README.md", ...MODULE_IDS].sort());
  assert.deepEqual(execute("open asgard/heimdall/README.md", env).open, { app: "asgard", arg: "heimdall" });
});

/* ── privacy ──────────────────────────────────────────────────────── */

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

test("privacy: ASGARD sources hold no real addresses, MACs, secrets or private hostnames", () => {
  const root = new URL("../", import.meta.url).pathname;
  const files = [
    "src/data/asgard-modules.ts",
    "src/data/asgard-experiments.ts",
    "src/os/asgard-model.ts",
    "src/os/asgard-sim.ts",
    ...walk(join(root, "src/components/os/apps/asgard")).map((p) => p.slice(root.length)),
  ];
  for (const f of files) {
    const src = read(f);
    for (const ip of src.match(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g) ?? []) assert.ok(isDocumentationIp(ip), `${f}: ${ip}`);
    assert.doesNotMatch(src, /\b[0-9a-f]{2}(:[0-9a-f]{2}){5}\b/i, `${f}: MAC address`);
    assert.doesNotMatch(src, /(password|passwd|secret|api[_-]?key|token)\s*[:=]\s*["'][^"']+["']/i, `${f}: credential`);
    assert.doesNotMatch(src, /tailscale|\.local\b|\.lan\b|bank of palestine|clinic\.|patient/i, `${f}: private infrastructure`);
    assert.doesNotMatch(src, /\bfetch\(|XMLHttpRequest|WebSocket\(|navigator\.sendBeacon/, `${f}: network access`);
  }
});

test("CSS: ASGARD pauses with its window and stops under reduced motion", () => {
  const css = read("src/app/globals.css");
  assert.match(css, /\.asg-paused, \.asg-paused \* \{ animation-play-state: paused !important; \}/);
  const rm = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)", css.indexOf("@keyframes asg-stage")));
  assert.match(rm, /\.asg-signal \{ animation: none;/);
  assert.match(rm, /\.asg-a-pulse, \.asg-a-dash, \.asg-a-blink, \.asg-a-slide, \.asg-a-spin \{ animation: none !important; \}/);
});
