import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { HoloCard } from "@/components/ui/HoloCard";
import { AUTH02_ROWS, AUTH02_SKUS } from "../showcaseData";
import { ShowcaseStatusCard } from "./ShowcaseStatusCard";

export function Auth02Cards() {
  return (
    <>
      <HoloCard className="auth-card-enter w-[82%]" surfaceClassName="shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10.5px] font-semibold tracking-wide text-muted">
            BRANCH WAREHOUSE · JKT-SUDIRMAN
          </span>
          <span className="font-mono text-[10px] font-medium text-accent">Synced 12s ago</span>
        </div>
        <div className="mt-2 flex items-baseline gap-2.5">
          <span className="auth-kpi-value font-display text-[22px] font-semibold tracking-tight text-ink tabular">
            1,284 SKUs
          </span>
          <span className="auth-kpi-badge rounded-full bg-tint-mint px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--tint-ink-mint)]">
            99.4% Stock Match
          </span>
        </div>
        <ul className="mt-3 space-y-2 border-t border-line pt-3">
          {AUTH02_SKUS.map((sku, index) => (
            <li
              key={sku.name}
              className="auth-stagger-item flex items-center justify-between gap-2 text-[12px]"
              style={{ "--i": index } as CSSProperties}
            >
              <span className="text-ink">{sku.name}</span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-muted tabular">{sku.qty}</span>
                <span
                  className={cn(
                    "rounded px-1.5 py-0.5 font-mono text-[9.5px] font-semibold",
                    sku.tone === "mint"
                      ? "bg-tint-mint text-[var(--tint-ink-mint)]"
                      : "bg-tint-peach text-[var(--tint-ink-peach)]",
                  )}
                >
                  {sku.status}
                </span>
              </div>
            </li>
          ))}
        </ul>
      </HoloCard>

      <ShowcaseStatusCard title="POS-04 · Shift #SH-884 (KASIR-01)" badge="Handoff Ready">
        {AUTH02_ROWS.map((row, index) => (
          <li
            key={row.tag}
            className="auth-stagger-item flex items-baseline gap-3 text-[12px]"
            style={{ "--i": index } as CSSProperties}
          >
            <span className="w-11 shrink-0 font-mono text-[10.5px] font-semibold text-muted">
              {row.tag}
            </span>
            <span className="text-ink">{row.text}</span>
          </li>
        ))}
      </ShowcaseStatusCard>
    </>
  );
}

