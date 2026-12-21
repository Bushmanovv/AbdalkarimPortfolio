"use client";

import { viewPath, type AsgardView } from "@/os/asgard-model";

import { useAsgard } from "./asgard-ui";
import { AsgardEmblem } from "./ModuleIcon";

export function Header({ trail }: { trail?: AsgardView }) {
  const { go } = useAsgard();
  const path = viewPath(trail ?? { module: null });
  return (
    <header className="flex items-center gap-3.5 @[48rem]/asg:gap-4">
      <button type="button" onClick={() => go({ module: null })} className="shrink-0 text-term-green focus-visible:outline-1 focus-visible:outline-dashed" aria-label="ASGARD overview">
        <AsgardEmblem size={44} className="drop-shadow-[0_0_8px_rgb(57_232_139/0.35)]" />
      </button>
      <div className="min-w-0">
        <h1 className="text-[22px] font-bold leading-none tracking-[0.14em] @[48rem]/asg:text-[28px]">
          <span aria-hidden className="mr-2 text-term-green">/</span>ASGARD
        </h1>
        <p className="mt-1.5 truncate text-[11.5px] text-fg-secondary @[48rem]/asg:text-[12.5px]">Infrastructure Engineering Laboratory</p>
      </div>
      <div className="ml-auto hidden text-right @[40rem]/asg:block">
        <p className="border border-line bg-bg-secondary px-2.5 py-1 text-[11px] text-term-green" data-path="">
          <span className="text-fg-muted">karim@karimos:</span>
          {path}
          <span className="text-fg-muted">$</span>
        </p>
        <p className="mt-1.5 text-[10.5px] tracking-[0.08em] text-fg-muted">Design. Deploy. Secure. Experiment.</p>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="mt-auto pt-4">
      <p className="border-t border-line pt-3 text-center text-[10.5px] tracking-[0.22em] text-fg-muted" data-footer="">
        ISOLATED EXPERIMENTS <span className="text-term-green">{"//"}</span> SIMULATED INFRASTRUCTURE
      </p>
    </footer>
  );
}

