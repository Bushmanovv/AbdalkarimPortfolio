"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { cn } from "@/lib/utils";
import { ACL, NET_DEVICES, NET_HOSTS, PROTOS, SEGMENTS, sendPacket, subnet, type PacketResult, type Proto } from "@/os/asgard-sim";

import { useAsgard } from "../asgard-ui";
import { Btn, Label, SimNote } from "./controls";

/**
 * HEIMDALL — a segmented network on documentation address ranges
 * (RFC 5737). Inspect devices and hosts, send ICMP / HTTP / SSH between
 * them and watch the packet travel until a rule permits or denies it.
 * Every address, device and rule here is fictional.
 */
type Pt = { x: number; y: number };

const POS: Record<string, Pt> = {
  ext: { x: 320, y: 34 },
  fw: { x: 320, y: 106 },
  rtr: { x: 320, y: 178 },
  sw: { x: 320, y: 250 },
  ws: { x: 110, y: 356 },
  web: { x: 284, y: 356 },
  db: { x: 356, y: 356 },
  test: { x: 530, y: 356 },
};
const VLAN_X: Record<string, number> = { users: 110, servers: 320, lab: 530 };
const BUS_Y = 300;

/** Waypoints for a hop: switch ↔ host runs along the access bus. */
function hop(a: string, b: string): Pt[] {
  if (a === "sw" && POS[b].y > POS.sw.y) return [{ x: POS.sw.x, y: BUS_Y }, { x: POS[b].x, y: BUS_Y }, POS[b]];
  if (b === "sw" && POS[a].y > POS.sw.y) return [{ x: POS[a].x, y: BUS_Y }, { x: POS.sw.x, y: BUS_Y }, POS.sw];
  return [POS[b]];
}

const DEVICE_LABEL: Record<string, string> = { fw: "edge-fw", rtr: "core-rtr", sw: "core-sw" };

export default function HeimdallViz() {
  const { live, visible } = useAsgard();
  const [sel, setSel] = useState<string>("rtr");
  const [from, setFrom] = useState("ws");
  const [to, setTo] = useState("web");
  const [proto, setProto] = useState<Proto>("http");
  const [result, setResult] = useState<PacketResult | null>(null);
  const [step, setStep] = useState(-1);
  const [cidr, setCidr] = useState("192.0.2.64/26");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const points = useMemo(() => {
    if (!result) return [];
    const pts: Pt[] = [POS[result.path[0]]];
    for (let i = 1; i < result.path.length; i++) pts.push(...hop(result.path[i - 1], result.path[i]));
    return pts;
  }, [result]);

  // Moves the packet one waypoint at a time while the window is visible.
  useEffect(() => {
    if (step < 0 || step >= points.length - 1 || !visible) return;
    timer.current = setTimeout(() => setStep((s) => s + 1), live ? 320 : 0);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [step, points.length, visible, live]);

  const send = () => {
    const r = sendPacket(from, to, proto);
    setResult(r);
    // Without motion the packet lands at once.
    setStep(live ? 0 : Number.MAX_SAFE_INTEGER);
  };
  const arrived = result && step >= points.length - 1;
  const pkt = points.length ? points[Math.min(Math.max(step, 0), points.length - 1)] : null;
  const sn = subnet(cidr);

  const deviceBox = (id: "fw" | "rtr" | "sw") => {
    const p = POS[id];
    const on = sel === id;
    const inPath = result?.path.includes(id);
    return (
      <g
        key={id}
        transform={`translate(${p.x} ${p.y})`}
        role="button"
        tabIndex={0}
        aria-pressed={on}
        aria-label={`${DEVICE_LABEL[id]}: inspect`}
        className="cursor-pointer focus-visible:outline-none"
        onClick={() => setSel(id)}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setSel(id))}
        data-device={id}
      >
        <rect x={-62} y={-17} width={124} height={34} fill="var(--color-bg)" stroke="var(--c)" strokeOpacity={on || inPath ? 1 : 0.55} strokeWidth={on ? 2 : 1.2} />
        <DeviceGlyph id={id} />
        <text x={-30} y={4} fontSize={11} fontWeight={700} fill="var(--color-fg)">{DEVICE_LABEL[id]}</text>
      </g>
    );
  };

  const selHost = NET_HOSTS.find((h) => h.id === sel);
  const selDev = NET_DEVICES.find((d) => d.id === sel);

  return (
    <div className="grid gap-4 @[60rem]/asg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]" data-heimdall="">
      <div className="min-w-0">
        <svg viewBox="0 0 640 392" className="w-full" fill="none" role="group" aria-label="Simulated segmented network">
          {/* links */}
          <g stroke="var(--color-line-strong)" strokeWidth={1.4}>
            <path d={`M320 52V89M320 123V161M320 195V233`} />
            <path d={`M320 267V${BUS_Y}M${VLAN_X.users} ${BUS_Y}H${VLAN_X.lab}`} />
            {Object.values(VLAN_X).map((x) => <path key={x} d={`M${x} ${BUS_Y}V318`} />)}
          </g>
          <text x={330} y={216} fontSize={9} fill="var(--color-fg-muted)">802.1Q trunk</text>
          {/* path highlight */}
          {result && points.length > 1 ? (
            <path d={points.map((p, i) => `${i ? "L" : "M"}${p.x} ${p.y}`).join("")} stroke={result.allowed ? "var(--c)" : "#EAC85A"} strokeWidth={2} strokeDasharray="5 4" className="asg-dash" />
          ) : null}

          {/* internet */}
          <g transform="translate(320 34)" role="button" tabIndex={0} aria-label="External client: inspect" className="cursor-pointer" onClick={() => setSel("ext")} onKeyDown={(e) => e.key === "Enter" && setSel("ext")} data-host="ext">
            <rect x={-92} y={-18} width={184} height={36} rx={18} fill="var(--color-bg)" stroke="var(--color-fg-muted)" strokeDasharray="4 3" strokeWidth={sel === "ext" ? 2 : 1.2} />
            <text textAnchor="middle" y={-2} fontSize={10.5} fill="var(--color-fg)">Internet (simulated)</text>
            <text textAnchor="middle" y={11} fontSize={9} fill="var(--color-fg-secondary)">198.51.100.25</text>
          </g>

          {(["fw", "rtr", "sw"] as const).map(deviceBox)}

          {/* VLANs and hosts */}
          {SEGMENTS.map((s) => {
            const x = VLAN_X[s.id];
            return (
              <g key={s.id} data-vlan={s.vlan}>
                <rect x={x - (s.id === "servers" ? 92 : 70)} y={318} width={s.id === "servers" ? 184 : 140} height={70} fill="color-mix(in srgb, var(--c) 4%, transparent)" stroke="var(--c)" strokeOpacity={0.45} />
                <text x={x - (s.id === "servers" ? 86 : 64)} y={331} fontSize={9} fill="var(--c)">VLAN {s.vlan} · {s.name}</text>
                <text x={x - (s.id === "servers" ? 86 : 64)} y={383} fontSize={8.5} fill="var(--color-fg-muted)">{s.cidr}</text>
              </g>
            );
          })}
          {NET_HOSTS.filter((h) => h.segment !== "internet").map((h) => {
            const p = POS[h.id];
            const on = sel === h.id;
            return (
              <g key={h.id} transform={`translate(${p.x} ${p.y})`} role="button" tabIndex={0} aria-pressed={on} aria-label={`${h.label} ${h.ip}: inspect`} className="cursor-pointer" onClick={() => setSel(h.id)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setSel(h.id))} data-host={h.id}>
                <rect x={-30} y={-10} width={60} height={20} fill="var(--color-bg)" stroke="var(--color-fg-secondary)" strokeWidth={on ? 2 : 1} />
                <text textAnchor="middle" y={4} fontSize={9.5} fill="var(--color-fg)">{h.id}</text>
              </g>
            );
          })}

          {/* the packet */}
          {pkt ? (
            <g style={{ transform: `translate(${pkt.x}px, ${pkt.y}px)`, transition: live ? "transform 300ms linear" : "none" }} data-packet={arrived ? (result!.allowed ? "delivered" : "dropped") : "moving"}>
              <circle r={6} fill={result!.allowed ? "var(--c)" : "#EAC85A"} />
              {arrived && !result!.allowed ? <path d="M-9 -9L9 9M9 -9L-9 9" stroke="var(--color-term-red)" strokeWidth={2.2} /> : null}
            </g>
          ) : null}
        </svg>

        {/* packet controls */}
        <div className="mt-2 flex flex-wrap items-end gap-2 border-t border-line pt-3">
          <HostSelect label="From" value={from} onChange={setFrom} />
          <HostSelect label="To" value={to} onChange={setTo} />
          <div role="radiogroup" aria-label="Protocol" className="flex gap-1">
            {PROTOS.map((p) => (
              <button key={p} type="button" role="radio" aria-checked={proto === p} onClick={() => setProto(p)} className={cn("h-7 border px-2 text-[10.5px] uppercase", proto === p ? "border-[var(--c)] text-fg" : "border-line-strong text-fg-secondary")}>
                {p}
              </button>
            ))}
          </div>
          <Btn primary onClick={send} data-send="">Send packet</Btn>
        </div>
        <p role="status" className={cn("mt-2 min-h-[2.2em] text-[11px] leading-[16px]", !result ? "text-fg-muted" : result.allowed ? "text-[var(--c)]" : "text-[#EAC85A]")} data-result={result ? (result.allowed ? "permit" : "deny") : ""}>
          {result ? (arrived || !live ? `${result.allowed ? "✓" : "✗"} ${result.explanation}` : "In transit…") : "Choose two hosts and a protocol, then send a packet."}
        </p>
      </div>

      <div className="space-y-3">
        <section className="border border-line p-3" aria-live="polite" data-inspect={sel}>
          <Label>Inspector</Label>
          {selDev ? (
            <>
              <p className="mt-1.5 text-[13px] font-bold">{selDev.label}</p>
              <p className="mt-0.5 text-[11px] leading-[16px] text-fg-secondary">{selDev.role}</p>
              <ul className="mt-2 space-y-1 text-[10.5px]">
                {selDev.interfaces.map((i) => (
                  <li key={i.name} className="flex gap-3"><span className="w-16 text-[var(--c)]">{i.name}</span><span className="tabular-nums">{i.detail}</span></li>
                ))}
              </ul>
            </>
          ) : selHost ? (
            <>
              <p className="mt-1.5 text-[13px] font-bold">{selHost.label}</p>
              <ul className="mt-2 space-y-1 text-[10.5px]">
                <li className="flex gap-3"><span className="w-16 text-[var(--c)]">address</span>{selHost.ip}</li>
                {selHost.segment !== "internet" ? (
                  <>
                    <li className="flex gap-3"><span className="w-16 text-[var(--c)]">segment</span>VLAN {SEGMENTS.find((s) => s.id === selHost.segment)!.vlan} · {SEGMENTS.find((s) => s.id === selHost.segment)!.cidr}</li>
                    <li className="flex gap-3"><span className="w-16 text-[var(--c)]">gateway</span>{SEGMENTS.find((s) => s.id === selHost.segment)!.gateway}</li>
                  </>
                ) : (
                  <li className="flex gap-3"><span className="w-16 text-[var(--c)]">segment</span>outside the edge firewall</li>
                )}
              </ul>
            </>
          ) : null}
        </section>

        <section className="border border-line p-3">
          <Label>Access list · first match wins</Label>
          <table className="mt-1.5 w-full text-left text-[10.5px]">
            <thead className="text-fg-muted">
              <tr><th className="py-0.5 font-normal">#</th><th className="font-normal">action</th><th className="font-normal">proto</th><th className="font-normal">from → to</th></tr>
            </thead>
            <tbody>
              {ACL.map((r) => {
                const hit = result?.rule?.n === r.n;
                return (
                  <tr key={r.n} className={cn(hit && "bg-[var(--c)]/12")} title={r.note} data-rule={r.n} data-hit={hit ? "" : undefined}>
                    <td className="py-0.5 text-fg-muted">{r.n}</td>
                    <td className={r.action === "permit" ? "text-[var(--c)]" : "text-[#EAC85A]"}>{r.action}</td>
                    <td className="uppercase">{r.proto}</td>
                    <td>{r.from} → {r.to}</td>
                  </tr>
                );
              })}
              <tr className={cn(result && !result.rule && !result.allowed && "bg-[#EAC85A]/12")}>
                <td className="py-0.5 text-fg-muted">—</td>
                <td className="text-[#EAC85A]">deny</td>
                <td>ANY</td>
                <td>implicit</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section className="border border-line p-3">
          <Label>Subnet calculator</Label>
          <input value={cidr} onChange={(e) => setCidr(e.target.value)} aria-label="IPv4 network in CIDR notation" spellCheck={false} className="mt-1.5 h-7 w-full border border-line-strong bg-bg-secondary px-2 text-[11px] tabular-nums outline-none focus:border-[var(--c)]" />
          {sn ? (
            <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[10.5px] tabular-nums" data-subnet="">
              <dt className="text-fg-muted">network</dt><dd>{sn.network}/{sn.prefix}</dd>
              <dt className="text-fg-muted">mask</dt><dd>{sn.mask}</dd>
              <dt className="text-fg-muted">broadcast</dt><dd>{sn.broadcast}</dd>
              <dt className="text-fg-muted">hosts</dt><dd>{sn.hosts} · {sn.first} – {sn.last}</dd>
            </dl>
          ) : (
            <p className="mt-2 text-[10.5px] text-[#EAC85A]">Enter an IPv4 network such as 192.0.2.0/26.</p>
          )}
        </section>
        <SimNote>Documentation address ranges (RFC 5737) and fictional devices and rules. Nothing is scanned, pinged or contacted.</SimNote>
      </div>
    </div>
  );
}

function HostSelect({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-1 text-[10px] text-fg-muted">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)} className="h-7 border border-line-strong bg-bg-secondary px-1.5 text-[11px] text-fg">
        {NET_HOSTS.map((h) => (
          <option key={h.id} value={h.id}>
            {h.label} · {h.ip}
          </option>
        ))}
      </select>
    </label>
  );
}

function DeviceGlyph({ id }: { id: "fw" | "rtr" | "sw" }) {
  const g = { stroke: "var(--c)", strokeWidth: 1.3 };
  if (id === "fw") return <g transform="translate(-52 -9)" {...g}><path d="M0 0h18v18H0zM0 6h18M0 12h18M6 0v6M12 6v6M6 12v6" /></g>;
  if (id === "rtr") return <g transform="translate(-52 -9)" {...g}><circle cx="9" cy="9" r="8.5" /><path d="M4 9h10M11 6l3 3-3 3M9 4v10" /></g>;
  return <g transform="translate(-52 -9)" {...g}><path d="M0 3h18v12H0z" /><path d="M3 7h3M8 7h3M13 7h2M3 11h3M8 11h3M13 11h2" /></g>;
}
