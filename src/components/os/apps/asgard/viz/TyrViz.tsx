"use client";

import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";
import { ACTIONS, authorize, POLICY, ROLES, type ActionId, type RoleId } from "@/os/asgard-sim";

import { useAsgard } from "../asgard-ui";
import { Label, SimNote, Toggle } from "./controls";

/**
 * TYR — a fictional role-based access matrix. Select a cell to send a
 * request through authentication, MFA (for privileged actions) and policy
 * evaluation; the authorisation signal lights each step in turn.
 */
export default function TyrViz() {
  const { live, visible } = useAsgard();
  const [role, setRole] = useState<RoleId>("operator");
  const [action, setAction] = useState<ActionId>("deploy");
  const [mfa, setMfa] = useState(true);
  const [shown, setShown] = useState(99);
  const r = authorize(role, action, { mfa });

  // Reveal the decision chain one step at a time.
  useEffect(() => {
    if (shown >= r.steps.length || !visible) return;
    const t = setTimeout(() => setShown((n) => n + 1), live ? 380 : 0);
    return () => clearTimeout(t);
  }, [shown, r.steps.length, visible, live]);

  const ask = (ro: RoleId, ac: ActionId) => {
    setRole(ro);
    setAction(ac);
    setShown(live ? 0 : 99);
  };

  return (
    <div className="grid gap-4 @[66rem]/asg:grid-cols-[minmax(0,1fr)_16.5rem]" data-tyr="">
      <div className="min-w-0 overflow-x-auto">
        <table className="w-full min-w-[31rem] border-collapse text-[10.5px]" aria-label="Fictional permission matrix">
          <thead>
            <tr>
              <th className="p-1.5 text-left font-normal text-fg-muted">role \ action</th>
              {ACTIONS.map((a) => (
                <th key={a.id} scope="col" className={cn("p-1.5 text-center font-normal", a.id === action ? "text-fg" : "text-fg-secondary")}>
                  {a.label}
                  {a.privileged ? <span className="mt-0.5 block text-[8.5px] tracking-[0.14em] text-[#EAC85A]">MFA</span> : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROLES.map((ro) => (
              <tr key={ro.id}>
                <th scope="row" className={cn("p-1.5 text-left font-semibold", ro.id === role ? "text-[var(--c)]" : "")}>{ro.label}</th>
                {ACTIONS.map((a) => {
                  const ok = POLICY[ro.id].includes(a.id);
                  const on = ro.id === role && a.id === action;
                  return (
                    <td key={a.id} className="p-0.5 text-center">
                      <button
                        type="button"
                        onClick={() => ask(ro.id, a.id)}
                        aria-pressed={on}
                        aria-label={`${ro.label}: ${a.label}: ${ok ? "allowed" : "not allowed"}`}
                        className={cn("h-7 w-full border text-[12px] focus-visible:outline-1 focus-visible:outline-dashed", on ? "border-[var(--c)] bg-[var(--c)]/15" : "border-line hover:border-[var(--c)]/60", ok ? "text-[var(--c)]" : "text-fg-muted")}
                        style={{ outlineColor: "var(--c)" }}
                        data-cell={`${ro.id}:${a.id}`}
                      >
                        {ok ? "✓" : "·"}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-[10.5px] text-fg-muted">✓ granted by policy · each role holds only what its job needs (least privilege).</p>
      </div>

      <aside className="border border-line p-3" aria-live="polite" data-decision={shown >= r.steps.length ? (r.granted ? "granted" : "denied") : "pending"}>
        <div className="flex items-center justify-between">
          <Label>Request</Label>
          <Toggle on={mfa} onChange={(v) => (setMfa(v), setShown(live ? 0 : 99))}>MFA present</Toggle>
        </div>
        <p className="mt-2 text-[12px]">
          <span className="font-semibold text-[var(--c)]">{ROLES.find((x) => x.id === role)!.label}</span> → {ACTIONS.find((x) => x.id === action)!.label}
        </p>
        <ol className="relative mt-3 space-y-2 pl-4">
          <span aria-hidden className="absolute bottom-2 left-[5px] top-2 w-px bg-line-strong" />
          {r.steps.map((s, i) => {
            const vis = i < shown;
            const last = s.step === "decision";
            return (
              <li key={i} className={cn("relative text-[11px] transition-opacity duration-200", vis ? "opacity-100" : "opacity-20")}>
                <span aria-hidden className={cn("absolute -left-4 top-1 size-2.5 border", vis && (s.ok ? "asg-auth" : ""))} style={{ borderColor: s.ok ? "var(--c)" : "#EAC85A", background: vis ? (s.ok ? "var(--c)" : "#EAC85A") : "transparent" }} />
                <span className="text-[9.5px] uppercase tracking-[0.14em] text-fg-muted">{s.step}</span>
                <p className={cn(last ? "text-[13px] font-bold" : "text-fg/90", last && (s.ok ? "text-[var(--c)]" : "text-[#EAC85A]"))}>{s.text}</p>
              </li>
            );
          })}
        </ol>
        <SimNote>Fictional roles, actions and credentials. No account, password or token exists behind this matrix.</SimNote>
      </aside>
    </div>
  );
}
