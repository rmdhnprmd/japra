import type { CSSProperties } from "react";
import { HoloCard } from "@/components/ui/HoloCard";
import { AUTH03_GATES, AUTH03_ROWS } from "../showcaseData";
import { ShowcaseStatusCard } from "./ShowcaseStatusCard";

export function Auth03Cards() {
  return (
    <>
      <HoloCard className="auth-card-enter w-[82%]" surfaceClassName="shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10.5px] font-semibold tracking-wide text-muted">
            HARD-ENFORCED MFA GATES
          </span>
          <span className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted">
            TOTP / FIDO2
          </span>
        </div>
        <ul className="mt-3 space-y-2">
          {AUTH03_GATES.map((gate, index) => (
            <li
              key={gate.code}
              className="auth-stagger-item flex items-center justify-between gap-2 rounded-lg border border-line bg-bg/60 px-3 py-2 text-[12px]"
              style={{ "--i": index } as CSSProperties}
            >
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-[11px] font-semibold text-accent">{gate.code}</span>
                <span className="font-medium text-ink">{gate.title}</span>
              </div>
              <span className="font-mono text-[10.5px] font-semibold text-positive">Protected</span>
            </li>
          ))}
        </ul>
      </HoloCard>

      <ShowcaseStatusCard
        title="SEC-2FA · Kopi Nusantara HQ"
        titleClassName="font-mono text-[12px]"
        badge="Enforced"
        badgeClassName="text-[10.5px]"
      >
        {AUTH03_ROWS.map((row, index) => (
          <li
            key={row.tag}
            className="auth-stagger-item flex items-baseline gap-3 text-[11.5px]"
            style={{ "--i": index } as CSSProperties}
          >
            <span className="w-14 shrink-0 font-mono text-[10.5px] font-semibold text-muted">
              {row.tag}
            </span>
            <span className="text-ink">{row.text}</span>
          </li>
        ))}
      </ShowcaseStatusCard>
    </>
  );
}

