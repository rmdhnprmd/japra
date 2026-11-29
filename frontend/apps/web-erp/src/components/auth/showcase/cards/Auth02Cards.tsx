import type { CSSProperties } from "react";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { AUTH02_ROWS, AUTH02_SKUS } from "../showcaseData";
import { ShowcaseFeatureCard } from "./ShowcaseFeatureCard";
import { ShowcaseKeyValueRow, ShowcaseStatusCard } from "./ShowcaseStatusCard";

export function Auth02Cards() {
  return (
    <>
      <ShowcaseFeatureCard
        eyebrow="BRANCH WAREHOUSE · JKT-SUDIRMAN"
        headerRight={
          <span className="font-mono text-[10px] font-medium text-accent">Synced 12s ago</span>
        }
      >
        <div className="mt-2 flex items-baseline gap-2.5">
          <span className="auth-kpi-value font-display text-[22px] font-semibold tracking-tight text-ink tabular">
            1,284 SKUs
          </span>
          <StatusBadge tone="mint" className="auth-kpi-badge px-2 text-[10.5px]">
            99.4% Stock Match
          </StatusBadge>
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
                <StatusBadge
                  tone={sku.tone === "mint" ? "mint" : "peach"}
                  shape="rounded"
                  className="px-1.5 text-[9.5px]"
                >
                  {sku.status}
                </StatusBadge>
              </div>
            </li>
          ))}
        </ul>
      </ShowcaseFeatureCard>

      <ShowcaseStatusCard title="POS-04 · Shift #SH-884 (KASIR-01)" badge="Handoff Ready">
        {AUTH02_ROWS.map((row, index) => (
          <ShowcaseKeyValueRow
            key={row.tag}
            index={index}
            label={row.tag}
            value={row.text}
            labelClassName="w-11"
          />
        ))}
      </ShowcaseStatusCard>
    </>
  );
}
