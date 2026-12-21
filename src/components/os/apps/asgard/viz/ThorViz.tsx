"use client";

import { useState } from "react";

import { cn } from "@/lib/utils";
import { canPlace, COMPUTE_NODES, usage, type ComputeNode, type GuestKind } from "@/os/asgard-sim";

import { Btn, Label, Meter, SimNote } from "./controls";

/**
 * THOR — a schematic rack of simulated compute nodes. Energy pulses run
 * down the power bus into each unit; select a unit to inspect it and place
 * virtual machines or containers within its capacity.
 */
const KIND_LABEL = { hypervisor: "Type-1 hypervisor", "container-host": "Container host", "bare-metal": "Bare metal" } as const;
const SIZES = [
  { id: "s", label: "Small", vcpu: 2, memGb: 4 },
  { id: "m", label: "Medium", vcpu: 4, memGb: 8 },
  { id: "l", label: "Large", vcpu: 8, memGb: 32 },
] as const;

const clone = () => COMPUTE_NODES.map((n) => ({ ...n, guests: [...n.guests] }));

export default function ThorViz() {
  const [nodes, setNodes] = useState<ComputeNode[]>(clone);
  const [sel, setSel] = useState("hv-1");
  const [kind, setKind] = useState<GuestKind>("vm");
  const [size, setSize] = useState<(typeof SIZES)[number]["id"]>("m");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const node = nodes.find((n) => n.id === sel)!;
  const u = usage(node);

  const place = () => {
    const sz = SIZES.find((s) => s.id === size)!;
    const name = `${kind === "vm" ? "vm" : "ct"}-${node.guests.length + 1}`;
    const g = { name, kind, vcpu: sz.vcpu, memGb: sz.memGb };
    const r = canPlace(node, g);
    if (r.ok) {
      setNodes((all) => all.map((n) => (n.id === node.id ? { ...n, guests: [...n.guests, g] } : n)));
      setMsg({ ok: true, text: `Placed ${name} (${g.vcpu} vCPU, ${g.memGb} GB) on ${node.label}.` });
    } else setMsg({ ok: false, text: r.reason });
  };

  return (
    <div className="grid gap-4 @[56rem]/asg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" data-thor="">
      {/* rack */}
      <div className="relative border border-line bg-bg-secondary/60 p-3 pl-7">
        <span aria-hidden className="absolute bottom-3 left-3 top-3 w-px bg-[var(--c)]/40" />
        <span aria-hidden className="asg-energy absolute bottom-3 left-[11px] top-3 w-[3px]" />
        <Label className="mb-2">Rack · 4 units (simulated)</Label>
        <ul className="space-y-2" role="listbox" aria-label="Compute nodes">
          {nodes.map((n) => {
            const nu = usage(n);
            const on = n.id === sel;
            return (
              <li key={n.id} role="option" aria-selected={on}>
                <button
                  type="button"
                  onClick={() => (setSel(n.id), setMsg(null))}
                  className={cn("relative grid w-full grid-cols-[auto_1fr_auto] items-center gap-3 border px-3 py-2.5 text-left focus-visible:outline-1 focus-visible:outline-dashed", on ? "border-[var(--c)] bg-[var(--c)]/10" : "border-line-strong hover:border-[var(--c)]/60")}
                  style={{ outlineColor: "var(--c)" }}
                  data-unit={n.id}
                >
                  <span aria-hidden className="absolute -left-4 top-1/2 h-px w-4 bg-[var(--c)]/50" />
                  <span className="flex gap-1" aria-hidden>
                    {[0, 1, 2].map((k) => (
                      <span key={k} className={cn("size-1.5", k < n.guests.length || n.kind === "bare-metal" ? "asg-led bg-[var(--c)]" : "bg-line-strong")} style={{ animationDelay: `${k * 0.4}s` }} />
                    ))}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[12px] font-semibold">{n.label}</span>
                    <span className="block text-[10px] text-fg-secondary">{KIND_LABEL[n.kind]} · {n.cores} cores · {n.memGb} GB</span>
                  </span>
                  <span className="w-20 space-y-1">
                    <Meter value={nu.vcpu} max={nu.vcpuMax || 1} label={`${n.label} vCPU allocation`} />
                    <Meter value={nu.mem} max={nu.memMax} label={`${n.label} memory allocation`} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* inspector */}
      <div className="border border-line p-3" data-inspect={node.id}>
        <div className="flex items-baseline gap-2">
          <p className="text-[14px] font-bold">{node.label}</p>
          <p className="text-[11px] text-fg-secondary">{KIND_LABEL[node.kind]}</p>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-[11px]">
          <div>
            <dt className="text-fg-muted">vCPU allocated</dt>
            <dd className="tabular-nums">{u.vcpu} / {u.vcpuMax} <span className="text-fg-muted">({node.cpuRatio}:1)</span></dd>
          </div>
          <div>
            <dt className="text-fg-muted">Memory allocated</dt>
            <dd className="tabular-nums">{u.mem} / {u.memMax} GB</dd>
          </div>
        </dl>
        <Label className="mt-3">Guests</Label>
        <ul className="mt-1.5 flex flex-wrap gap-1.5">
          {node.guests.length ? (
            node.guests.map((g) => (
              <li key={g.name} className="border border-line-strong px-2 py-0.5 text-[10.5px]">
                <span className="text-[var(--c)]">{g.kind === "vm" ? "VM" : "CT"}</span> {g.name} · {g.vcpu}c/{g.memGb}G
              </li>
            ))
          ) : (
            <li className="text-[11px] text-fg-muted">{node.kind === "bare-metal" ? "Runs one workload directly." : "No guests."}</li>
          )}
        </ul>

        <Label className="mt-4">Place a guest</Label>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <select value={kind} onChange={(e) => setKind(e.target.value as GuestKind)} aria-label="Guest type" className="h-7 border border-line-strong bg-bg-secondary px-1.5 text-[11px]">
            <option value="vm">Virtual machine</option>
            <option value="container">Container</option>
          </select>
          <select value={size} onChange={(e) => setSize(e.target.value as typeof size)} aria-label="Guest size" className="h-7 border border-line-strong bg-bg-secondary px-1.5 text-[11px]">
            {SIZES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label} · {s.vcpu} vCPU · {s.memGb} GB
              </option>
            ))}
          </select>
          <Btn primary onClick={place} data-place="">Place</Btn>
          <Btn onClick={() => (setNodes(clone()), setMsg(null))}>Reset</Btn>
        </div>
        {msg ? (
          <p role="status" className={cn("mt-2 text-[11px]", msg.ok ? "text-[#39E88B]" : "text-[#EAC85A]")} data-placement={msg.ok ? "ok" : "refused"}>
            {msg.ok ? "✓ " : "✗ "}
            {msg.text}
          </p>
        ) : null}
        <SimNote>Fictional hardware: node names, sizes and guests are examples, not an inventory.</SimNote>
      </div>
    </div>
  );
}
