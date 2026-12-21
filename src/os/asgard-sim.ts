/**
 * ASGARD — simulation engines.
 *
 * Every demonstration in ASGARD runs on these pure functions over synthetic
 * data. Nothing here touches the network, reads the real machine or
 * describes real infrastructure:
 *  - node and device names are generic ("node-a", "core-sw");
 *  - addresses come only from the documentation ranges of RFC 5737
 *    (192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24);
 *  - telemetry and logs are generated from a seeded pseudo-random source.
 */

/* ── randomness ──────────────────────────────────────────────────────── */

/** Small seeded PRNG (mulberry32): the same seed always gives the same run. */
export function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/* ── ODIN: telemetry and alerting ────────────────────────────────────── */

export const TELEMETRY_NODES = [
  { id: "node-a", label: "node-a", role: "web tier" },
  { id: "node-b", label: "node-b", role: "worker tier" },
  { id: "node-c", label: "node-c", role: "data tier" },
] as const;

export const SAMPLES = 48;

export interface NodeSeries {
  id: string;
  cpu: number[];
  mem: number[];
  /** Remaining samples of injected load. */
  load: number;
}

export function initialTelemetry(seed = 7): NodeSeries[] {
  const r = prng(seed);
  return TELEMETRY_NODES.map((n, i) => {
    let cpu = 28 + i * 9;
    let mem = 46 + i * 7;
    const s: NodeSeries = { id: n.id, cpu: [], mem: [], load: 0 };
    for (let k = 0; k < SAMPLES; k++) {
      cpu = clamp(cpu + (r() - 0.5) * 10, 8, 70);
      mem = clamp(mem + (r() - 0.5) * 3, 30, 78);
      s.cpu.push(Math.round(cpu));
      s.mem.push(Math.round(mem));
    }
    return s;
  });
}

/** One sample for every node; injected load drives CPU towards saturation. */
export function telemetryStep(series: NodeSeries[], r: () => number): NodeSeries[] {
  return series.map((s) => {
    const lastCpu = s.cpu[s.cpu.length - 1];
    const lastMem = s.mem[s.mem.length - 1];
    const target = s.load > 0 ? 97 : 36;
    const cpu = clamp(lastCpu + (target - lastCpu) * (s.load > 0 ? 0.65 : 0.18) + (r() - 0.5) * (s.load > 0 ? 3 : 9), 5, 99);
    const mem = clamp(lastMem + (s.load > 0 ? 1.4 : -0.4) + (r() - 0.5) * 2.4, 30, 92);
    return { ...s, cpu: [...s.cpu.slice(1), Math.round(cpu)], mem: [...s.mem.slice(1), Math.round(mem)], load: Math.max(0, s.load - 1) };
  });
}

export const ALERT_RULE = { metric: "cpu", threshold: 85, forSamples: 3 } as const;

export type AlertState = "ok" | "pending" | "firing";

/** Prometheus-style rule: above the threshold once is PENDING, for N samples FIRING. */
export function alertState(values: readonly number[], threshold: number = ALERT_RULE.threshold, forSamples: number = ALERT_RULE.forSamples): AlertState {
  let run = 0;
  for (let i = values.length - 1; i >= 0 && values[i] > threshold; i--) run++;
  if (run >= forSamples) return "firing";
  return run > 0 ? "pending" : "ok";
}

export function health(cpu: number, mem: number): "healthy" | "warning" | "critical" {
  if (cpu > 90 || mem > 90) return "critical";
  if (cpu > 75 || mem > 80) return "warning";
  return "healthy";
}

/* ── THOR: compute and allocation ────────────────────────────────────── */

export type GuestKind = "vm" | "container";

export interface Guest {
  name: string;
  kind: GuestKind;
  vcpu: number;
  memGb: number;
}

export interface ComputeNode {
  id: string;
  label: string;
  kind: "hypervisor" | "container-host" | "bare-metal";
  cores: number;
  memGb: number;
  /** vCPU per physical core the scheduler allows. */
  cpuRatio: number;
  guests: Guest[];
}

export const COMPUTE_NODES: readonly ComputeNode[] = [
  { id: "hv-1", label: "hv-1", kind: "hypervisor", cores: 16, memGb: 64, cpuRatio: 2, guests: [
    { name: "vm-web", kind: "vm", vcpu: 4, memGb: 8 },
    { name: "vm-db", kind: "vm", vcpu: 8, memGb: 24 },
  ] },
  { id: "hv-2", label: "hv-2", kind: "hypervisor", cores: 16, memGb: 64, cpuRatio: 2, guests: [{ name: "vm-lab", kind: "vm", vcpu: 4, memGb: 16 }] },
  { id: "ct-1", label: "ct-1", kind: "container-host", cores: 8, memGb: 32, cpuRatio: 4, guests: [
    { name: "api", kind: "container", vcpu: 2, memGb: 2 },
    { name: "queue", kind: "container", vcpu: 1, memGb: 1 },
    { name: "cache", kind: "container", vcpu: 1, memGb: 2 },
  ] },
  { id: "bm-1", label: "bm-1", kind: "bare-metal", cores: 8, memGb: 16, cpuRatio: 1, guests: [] },
];

export function usage(n: ComputeNode) {
  const vcpu = n.guests.reduce((s, g) => s + g.vcpu, 0);
  const mem = n.guests.reduce((s, g) => s + g.memGb, 0);
  return { vcpu, vcpuMax: n.cores * n.cpuRatio, mem, memMax: n.memGb };
}

/** Can `g` be placed on `n`? Memory is never overcommitted; CPU up to the ratio. */
export function canPlace(n: ComputeNode, g: Guest): { ok: true } | { ok: false; reason: string } {
  if (n.kind === "bare-metal") return { ok: false, reason: `${n.label} runs one workload directly on the hardware; it has no hypervisor or container runtime.` };
  if (n.kind === "hypervisor" && g.kind === "container") return { ok: false, reason: `${n.label} is a hypervisor: run containers inside a VM or on a container host.` };
  if (n.kind === "container-host" && g.kind === "vm") return { ok: false, reason: `${n.label} is a container host: it cannot start virtual machines.` };
  const u = usage(n);
  if (u.mem + g.memGb > u.memMax) return { ok: false, reason: `Not enough memory: ${u.memMax - u.mem} GB free, ${g.memGb} GB requested. Memory is not overcommitted.` };
  if (u.vcpu + g.vcpu > u.vcpuMax) return { ok: false, reason: `CPU overcommit limit reached: ${u.vcpuMax - u.vcpu} vCPU left at ${n.cpuRatio}:1.` };
  return { ok: true };
}

/* ── LOKI: synthetic logs ────────────────────────────────────────────── */

export type Level = "DEBUG" | "INFO" | "WARN" | "ERROR";
export const LEVELS: readonly Level[] = ["DEBUG", "INFO", "WARN", "ERROR"];

export interface LogLine {
  id: number;
  /** Seconds since the start of the simulated day. */
  t: number;
  level: Level;
  source: string;
  msg: string;
  /** Part of the guided incident. */
  incident?: "cause" | "effect";
}

const ROUTINE: readonly [Level, string, string][] = [
  ["INFO", "web", "GET /health 200 3ms"],
  ["INFO", "web", "GET /api/items 200 41ms"],
  ["DEBUG", "worker", "job queue depth 2"],
  ["INFO", "worker", "job 418 completed in 1.2s"],
  ["INFO", "auth", "session issued for role=operator"],
  ["WARN", "web", "slow request GET /api/report 1840ms"],
  ["DEBUG", "cache", "hit ratio 0.93"],
  ["INFO", "scheduler", "backup job queued"],
  ["WARN", "auth", "failed login for user=demo (1/5)"],
  ["INFO", "db", "checkpoint complete"],
  ["INFO", "web", "GET /api/items 200 38ms"],
  ["INFO", "worker", "job 419 completed in 0.9s"],
  ["INFO", "web", "GET /health 200 2ms"],
  ["DEBUG", "worker", "job queue depth 0"],
];

export function routineLog(r: () => number, id: number, t: number): LogLine {
  const [level, source, msg] = ROUTINE[Math.floor(r() * ROUTINE.length)];
  return { id, t, level, source, msg };
}

export function initialLogs(seed = 11, n = 14): LogLine[] {
  const r = prng(seed);
  return Array.from({ length: n }, (_, i) => routineLog(r, i, 9 * 3600 + i * 7));
}

/** The guided incident: a full disk on the data tier, seen first as symptoms. */
export const INCIDENT: readonly Omit<LogLine, "id" | "t">[] = [
  { level: "WARN", source: "db", msg: "volume /data at 91% capacity", incident: "cause" },
  { level: "WARN", source: "db", msg: "volume /data at 98% capacity", incident: "cause" },
  { level: "ERROR", source: "db", msg: "could not write WAL segment: no space left on device", incident: "cause" },
  { level: "ERROR", source: "worker", msg: "job 422 failed: database unavailable", incident: "effect" },
  { level: "ERROR", source: "web", msg: "GET /api/items 503 upstream unavailable", incident: "effect" },
  { level: "WARN", source: "web", msg: "health check degraded", incident: "effect" },
];

export const ROOT_CAUSE = {
  summary: "The data volume filled up, so the database could not write its log and stopped accepting writes.",
  chain: ["Volume fills (WARN 91% → 98%)", "Database write fails (ERROR: no space left)", "Workers and web tier lose the database (ERROR 503)", "Health check degrades"],
  fix: "Free or extend the volume, then add a capacity alert well below 90% (see ODIN).",
};

export function filterLogs(lines: readonly LogLine[], levels: ReadonlySet<Level>, q: string): LogLine[] {
  const s = q.trim().toLowerCase();
  return lines.filter((l) => levels.has(l.level) && (!s || `${l.source} ${l.msg}`.toLowerCase().includes(s)));
}

export const clock = (t: number) =>
  [Math.floor(t / 3600) % 24, Math.floor(t / 60) % 60, t % 60].map((n) => String(n).padStart(2, "0")).join(":");

/* ── FREYA: RAID ─────────────────────────────────────────────────────── */

export type RaidLevel = "0" | "1" | "5" | "10";
export const RAID_LEVELS: readonly RaidLevel[] = ["0", "1", "5", "10"];

export const DISKS = 4;
export const DISK_TB = 4;

export function raidInfo(level: RaidLevel, disks = DISKS, tb = DISK_TB) {
  const usable = level === "0" ? disks * tb : level === "1" ? tb : level === "5" ? (disks - 1) * tb : (disks / 2) * tb;
  const tolerance = level === "0" ? "none" : level === "1" ? `${disks - 1} disks` : level === "5" ? "1 disk" : "1 disk per mirror";
  const note = {
    "0": "Striping only: fastest and largest, but any disk failure loses the array.",
    "1": "Every disk holds a full copy: survives all but one disk failing, at a quarter of the capacity.",
    "5": "Striping with distributed parity: survives one disk; rebuilds read every remaining disk.",
    "10": "Striped mirrors: survives one disk in each mirror pair; fast rebuilds from the partner.",
  }[level];
  return { usable, raw: disks * tb, tolerance, note };
}

/** Mirrors for RAID 10 are disk pairs (0,1) and (2,3). */
export function arrayState(level: RaidLevel, failed: ReadonlySet<number>): "optimal" | "degraded" | "failed" {
  const n = failed.size;
  if (n === 0) return "optimal";
  if (level === "0") return "failed";
  if (level === "1") return n >= DISKS ? "failed" : "degraded";
  if (level === "5") return n >= 2 ? "failed" : "degraded";
  const pairLost = (failed.has(0) && failed.has(1)) || (failed.has(2) && failed.has(3));
  return pairLost ? "failed" : "degraded";
}

/* ── HEIMDALL: segmented network ─────────────────────────────────────── */

export interface Segment {
  id: string;
  vlan: number;
  name: string;
  cidr: string;
  gateway: string;
}

export const SEGMENTS: readonly Segment[] = [
  { id: "users", vlan: 10, name: "Users", cidr: "192.0.2.0/26", gateway: "192.0.2.1" },
  { id: "servers", vlan: 20, name: "Servers", cidr: "192.0.2.64/26", gateway: "192.0.2.65" },
  { id: "lab", vlan: 30, name: "Lab / Testing", cidr: "192.0.2.128/26", gateway: "192.0.2.129" },
];

export interface NetHost {
  id: string;
  label: string;
  segment: string | "internet";
  ip: string;
}

export const NET_HOSTS: readonly NetHost[] = [
  { id: "ws", label: "workstation", segment: "users", ip: "192.0.2.10" },
  { id: "web", label: "web server", segment: "servers", ip: "192.0.2.70" },
  { id: "db", label: "database", segment: "servers", ip: "192.0.2.71" },
  { id: "test", label: "test VM", segment: "lab", ip: "192.0.2.140" },
  { id: "ext", label: "external client", segment: "internet", ip: "198.51.100.25" },
];

export interface NetDevice {
  id: "fw" | "rtr" | "sw";
  label: string;
  role: string;
  interfaces: { name: string; detail: string }[];
}

export const NET_DEVICES: readonly NetDevice[] = [
  { id: "fw", label: "edge-fw", role: "Edge firewall: stateful filtering between the internet and the lab.", interfaces: [
    { name: "outside", detail: "203.0.113.2/30" },
    { name: "inside", detail: "203.0.113.5/30" },
  ] },
  { id: "rtr", label: "core-rtr", role: "Router-on-a-stick: routes between VLANs and applies the access lists.", interfaces: [
    { name: "uplink", detail: "203.0.113.6/30" },
    { name: "trunk.10", detail: "192.0.2.1/26 · VLAN 10" },
    { name: "trunk.20", detail: "192.0.2.65/26 · VLAN 20" },
    { name: "trunk.30", detail: "192.0.2.129/26 · VLAN 30" },
  ] },
  { id: "sw", label: "core-sw", role: "Layer-2 switch: access ports per VLAN, one 802.1Q trunk to the router.", interfaces: [
    { name: "trunk", detail: "802.1Q · VLANs 10, 20, 30" },
    { name: "access", detail: "VLAN 10 · 20 · 30 ports" },
  ] },
];

export type Proto = "icmp" | "http" | "ssh";
export const PROTOS: readonly Proto[] = ["icmp", "http", "ssh"];

export interface AclRule {
  n: number;
  action: "permit" | "deny";
  proto: Proto | "any";
  from: string;
  to: string;
  note: string;
}

/** Evaluated top-down, first match wins; implicit deny at the end. */
export const ACL: readonly AclRule[] = [
  { n: 10, action: "permit", proto: "http", from: "internet", to: "web", note: "Public web traffic reaches only the web server." },
  { n: 20, action: "deny", proto: "any", from: "internet", to: "any", note: "Nothing else enters from outside." },
  { n: 30, action: "permit", proto: "http", from: "users", to: "servers", note: "Users reach internal services." },
  { n: 40, action: "permit", proto: "icmp", from: "users", to: "servers", note: "Users may ping servers for troubleshooting." },
  { n: 50, action: "deny", proto: "ssh", from: "users", to: "servers", note: "Administration is not done from user desktops." },
  { n: 60, action: "deny", proto: "any", from: "lab", to: "servers", note: "Lab experiments cannot touch the server segment." },
  { n: 70, action: "permit", proto: "any", from: "lab", to: "internet", note: "The lab may fetch updates." },
  { n: 80, action: "permit", proto: "any", from: "users", to: "internet", note: "Users may browse." },
  { n: 90, action: "permit", proto: "icmp", from: "users", to: "lab", note: "Users may ping test machines." },
];

const hostById = (id: string) => NET_HOSTS.find((h) => h.id === id)!;

function matches(field: string, host: NetHost): boolean {
  return field === "any" || field === host.segment || field === host.id;
}

export interface PacketResult {
  allowed: boolean;
  rule: AclRule | null;
  /** Device and host ids the packet visits, up to where it stops. */
  path: string[];
  explanation: string;
}

/** Path through the topology and the access-list decision for one packet. */
export function sendPacket(fromId: string, toId: string, proto: Proto): PacketResult {
  const a = hostById(fromId);
  const b = hostById(toId);
  if (a.id === b.id) return { allowed: true, rule: null, path: [a.id], explanation: "Source and destination are the same host." };
  if (a.segment === b.segment) {
    return { allowed: true, rule: null, path: [a.id, "sw", b.id], explanation: `Same VLAN ${seg(a)}: switched at layer 2, the router's lists are not involved.` };
  }
  // Up from the source to the router, then down to the destination.
  const up = (h: NetHost) => (h.segment === "internet" ? ["fw", "rtr"] : ["sw", "rtr"]);
  const route = [a.id, ...up(a), ...[...up(b)].reverse().slice(1), b.id];
  const rule = ACL.find((r) => (r.proto === "any" || r.proto === proto) && matches(r.from, a) && matches(r.to, b)) ?? null;
  const allowed = rule?.action === "permit";
  const stopAt = a.segment === "internet" ? "fw" : "rtr";
  const path = allowed ? route : route.slice(0, route.indexOf(stopAt) + 1);
  const where = stopAt === "fw" ? "the edge firewall" : "the router";
  const explanation = rule
    ? `${allowed ? "Permitted" : "Denied"} by rule ${rule.n} at ${where}: ${rule.note}`
    : `Denied at ${where} by the implicit deny: no rule permits ${proto.toUpperCase()} from ${a.segment} to ${b.segment}.`;
  return { allowed, rule, path, explanation };
}

const seg = (h: NetHost) => SEGMENTS.find((s) => s.id === h.segment)?.vlan ?? "";

const ipToInt = (ip: string) => ip.split(".").reduce((n, o) => n * 256 + Number(o), 0);
const intToIp = (n: number) => [24, 16, 8, 0].map((s) => (n >>> s) & 255).join(".");

/** IPv4 subnet facts for a CIDR string, or null if it is not valid. */
export function subnet(cidr: string) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/.exec(cidr.trim());
  if (!m) return null;
  const octets = m.slice(1, 5).map(Number);
  const prefix = Number(m[5]);
  if (octets.some((o) => o > 255) || prefix > 32) return null;
  const ip = ipToInt(octets.join("."));
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const network = (ip & mask) >>> 0;
  const broadcast = (network | (~mask >>> 0)) >>> 0;
  const size = 2 ** (32 - prefix);
  const hosts = prefix >= 31 ? (prefix === 32 ? 1 : 2) : size - 2;
  return {
    network: intToIp(network),
    broadcast: intToIp(broadcast),
    mask: intToIp(mask),
    prefix,
    hosts,
    first: prefix >= 31 ? intToIp(network) : intToIp(network + 1),
    last: prefix >= 31 ? intToIp(broadcast) : intToIp(broadcast - 1),
  };
}

/** True for addresses inside the RFC 5737 documentation ranges. */
export function isDocumentationIp(ip: string): boolean {
  return /^(192\.0\.2|198\.51\.100|203\.0\.113)\.\d{1,3}$/.test(ip);
}

/* ── TYR: access control ─────────────────────────────────────────────── */

export const ROLES = [
  { id: "viewer", label: "Viewer" },
  { id: "operator", label: "Operator" },
  { id: "engineer", label: "Engineer" },
  { id: "auditor", label: "Auditor" },
  { id: "admin", label: "Admin" },
] as const;

export const ACTIONS = [
  { id: "read-dash", label: "Read dashboards", privileged: false },
  { id: "restart", label: "Restart a service", privileged: false },
  { id: "deploy", label: "Deploy a release", privileged: true },
  { id: "firewall", label: "Change firewall rules", privileged: true },
  { id: "users", label: "Manage users", privileged: true },
  { id: "audit", label: "Read audit log", privileged: false },
] as const;

export type RoleId = (typeof ROLES)[number]["id"];
export type ActionId = (typeof ACTIONS)[number]["id"];

/** The fictional policy: each role gets only what its job needs. */
export const POLICY: Record<RoleId, readonly ActionId[]> = {
  viewer: ["read-dash"],
  operator: ["read-dash", "restart"],
  engineer: ["read-dash", "restart", "deploy"],
  auditor: ["read-dash", "audit"],
  admin: ["read-dash", "restart", "deploy", "firewall", "users"],
};

export interface AuthStep {
  step: "authenticate" | "mfa" | "policy" | "decision";
  ok: boolean;
  text: string;
}

export function authorize(role: RoleId, action: ActionId, opts: { mfa: boolean }): { granted: boolean; steps: AuthStep[] } {
  const a = ACTIONS.find((x) => x.id === action)!;
  const steps: AuthStep[] = [{ step: "authenticate", ok: true, text: "Identity verified (simulated credential)." }];
  if (a.privileged) {
    steps.push({ step: "mfa", ok: opts.mfa, text: opts.mfa ? "Second factor present for a privileged action." : "Privileged action without a second factor." });
    if (!opts.mfa) {
      steps.push({ step: "decision", ok: false, text: "DENIED: privileged actions require MFA." });
      return { granted: false, steps };
    }
  }
  const allowed = POLICY[role].includes(action);
  const label = ROLES.find((r) => r.id === role)!.label;
  steps.push({ step: "policy", ok: allowed, text: allowed ? `Policy grants "${a.label}" to ${label}.` : `No policy grants "${a.label}" to ${label} (least privilege).` });
  steps.push({ step: "decision", ok: allowed, text: allowed ? "GRANTED" : "DENIED" });
  return { granted: allowed, steps };
}

/* ── HERMOD: pipeline ────────────────────────────────────────────────── */

export const STAGES = [
  { id: "source", label: "SOURCE", steps: ["fetch commit", "verify signature", "record revision"] },
  { id: "build", label: "BUILD", steps: ["install locked dependencies", "compile", "package artifact"] },
  { id: "test", label: "TEST", steps: ["unit tests", "lint & typecheck", "integration tests"] },
  { id: "approval", label: "APPROVAL", steps: ["await reviewer approval"] },
  { id: "deploy", label: "DEPLOY", steps: ["upload artifact", "switch traffic gradually"] },
  { id: "verify", label: "VERIFY", steps: ["health checks", "error-rate check"] },
] as const;

export type StageId = (typeof STAGES)[number]["id"];
export type StageState = "idle" | "running" | "waiting" | "passed" | "failed" | "skipped" | "rolled-back";

export interface PipelineState {
  stage: number;
  states: StageState[];
  done: boolean;
  log: string[];
}

export const freshPipeline = (): PipelineState => ({ stage: -1, states: STAGES.map(() => "idle"), done: false, log: [] });

export interface PipelineOpts {
  failTest: boolean;
  failVerify: boolean;
}

/**
 * Advances one tick. The approval stage waits until `approve` is passed;
 * a failed verification rolls the deployment back.
 */
export function advance(p: PipelineState, o: PipelineOpts, approve = false): PipelineState {
  if (p.done) return p;
  const states = [...p.states];
  const log = [...p.log];
  const i = p.stage;
  if (i >= 0) {
    const s = STAGES[i];
    if (s.id === "approval" && !approve) {
      states[i] = "waiting";
      return { ...p, states, log };
    }
    const fail = (s.id === "test" && o.failTest) || (s.id === "verify" && o.failVerify);
    if (fail) {
      states[i] = "failed";
      log.push(`✗ ${s.label}: ${s.id === "test" ? "integration tests failed" : "error rate above threshold"}`);
      if (s.id === "verify") {
        states[STAGES.findIndex((x) => x.id === "deploy")] = "rolled-back";
        log.push("↺ DEPLOY: rolled back to the previous release");
      }
      for (let k = i + 1; k < STAGES.length; k++) states[k] = "skipped";
      return { stage: i, states, done: true, log };
    }
    states[i] = "passed";
    log.push(`✓ ${s.label}${s.id === "approval" ? ": approved" : ""}`);
  }
  const next = i + 1;
  if (next >= STAGES.length) {
    log.push("● release live and verified");
    return { stage: i, states, done: true, log };
  }
  states[next] = STAGES[next].id === "approval" ? "waiting" : "running";
  log.push(`→ ${STAGES[next].label}: ${STAGES[next].steps.join(", ")}`);
  return { stage: next, states, done: false, log };
}

/* ── BALDR: backup and recovery ──────────────────────────────────────── */

export type Schedule = "daily-full" | "full-plus-incremental";

export interface BackupPoint {
  hour: number;
  kind: "full" | "incremental";
}

/** Backups over 24 hours: a full at 00:00, and incrementals every 4 hours. */
export function backupPoints(s: Schedule): BackupPoint[] {
  const full: BackupPoint[] = [{ hour: 0, kind: "full" }];
  if (s === "daily-full") return full;
  return [...full, ...[4, 8, 12, 16, 20].map((hour) => ({ hour, kind: "incremental" as const }))];
}

/** Restore time in minutes: a full takes 40, each incremental applied 8, verification 6. */
export function recover(s: Schedule, failureHour: number) {
  const pts = backupPoints(s).filter((p) => p.hour <= failureHour);
  const last = pts[pts.length - 1];
  const chain = pts.filter((p) => p.kind === "incremental").length;
  const steps = [
    { label: "Provision a clean target", minutes: 6 },
    { label: "Restore full backup (00:00)", minutes: 40 },
    ...(chain ? [{ label: `Apply ${chain} incremental${chain > 1 ? "s" : ""} up to ${String(last.hour).padStart(2, "0")}:00`, minutes: chain * 8 }] : []),
    { label: "Verify checksums and start services", minutes: 6 },
  ];
  return {
    lastBackup: last,
    rpoHours: Math.round((failureHour - last.hour) * 10) / 10,
    rtoMinutes: steps.reduce((n, x) => n + x.minutes, 0),
    steps,
  };
}
