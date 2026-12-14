"use client";

import { BlueprintCell } from "@/components/landing/primitives/BlueprintGrid";
import { getMatrixModulePlanBadges } from "@/lib/docs/plans";
import type { AccessMatrixData } from "@/lib/docs/types";

import { useDocsLocale } from "./DocsLocaleProvider";
import { PlanTierBadge } from "./PlanTierBadge";

interface RoleAccessMatrixProps {
  matrix: AccessMatrixData;
}

type CellVariant = "empty" | "full" | "approval" | "partial" | "custom";

const APPROVAL_KEYWORDS = [
  "Final",
  "Approval",
  "Approve",
  "Supervisor",
  "L1",
  "L2",
  "Cairkan",
  "Disburse",
] as const;

const CELL_BADGE_CLASSES: Record<Exclude<CellVariant, "empty">, string> = {
  full: "inline-flex items-center justify-center border border-[#121314] bg-[#121314] px-2 py-0.5 font-mono text-[11px] font-medium text-[#f8fcfd]",
  approval:
    "inline-block border border-[#121314]/35 bg-[#d591fe]/30 px-2 py-0.5 font-mono text-[10.5px] font-medium leading-tight text-[#121314]",
  partial:
    "inline-block border border-[#121314]/35 bg-[#121314]/10 px-2 py-0.5 font-mono text-[10.5px] font-medium leading-tight text-[#121314]",
  custom:
    "inline-block border border-[#121314]/20 bg-[#f8fcfd]/60 px-2 py-0.5 font-mono text-[10.5px] leading-tight text-[#121314]",
};

function classifyMatrixCell(
  raw: string,
  noAccessAria: string,
  fullAccessAria: string
): {
  variant: CellVariant;
  text: string;
  ariaLabel?: string;
} {
  const text = raw.trim();
  if (text === "—") {
    return { variant: "empty", text, ariaLabel: noAccessAria };
  }
  if (text === "✓") {
    return { variant: "full", text, ariaLabel: fullAccessAria };
  }
  if (APPROVAL_KEYWORDS.some((kw) => text.includes(kw))) {
    return { variant: "approval", text };
  }
  if (text.startsWith("✓")) {
    return { variant: "partial", text };
  }
  return { variant: "custom", text };
}

function MatrixCellBadge({
  value,
  noAccessAria,
  fullAccessAria,
}: {
  value: string;
  noAccessAria: string;
  fullAccessAria: string;
}) {
  const cell = classifyMatrixCell(value, noAccessAria, fullAccessAria);
  if (cell.variant === "empty") {
    return (
      <span
        aria-label={cell.ariaLabel}
        className="font-mono text-[12px] text-[#2c3239]/55"
      >
        {cell.text}
      </span>
    );
  }

  return (
    <span
      aria-label={cell.ariaLabel}
      className={CELL_BADGE_CLASSES[cell.variant]}
    >
      {cell.text}
    </span>
  );
}

export function RoleAccessMatrix({ matrix }: RoleAccessMatrixProps) {
  const { locale, copy } = useDocsLocale();

  const legendItems = [
    {
      badge: "✓",
      label: copy.matrix.legendOperational,
      className: "bg-[#121314] text-[#f8fcfd]",
    },
    {
      badge: "L1 / Final",
      label: copy.matrix.legendApproval,
      className: "border border-[#121314]/35 bg-[#d591fe]/30 text-[#121314]",
    },
    {
      badge: copy.matrix.legendReadBadge,
      label: copy.matrix.legendReadLabel,
      className: "border border-[#121314]/20 bg-[#f8fcfd]/60 text-[#121314]",
    },
  ] as const;

  return (
    <section data-reveal="" aria-labelledby="role-matrix-heading">
      <div className="mb-5 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        <div>
          <h2
            id="role-matrix-heading"
            className="text-[#121314]"
            style={{
              fontFamily: "var(--app-font-display)",
              fontSize: "clamp(1.5rem, 2.5vw, 2.15rem)",
              fontWeight: 500,
              letterSpacing: "-0.02em",
            }}
          >
            {copy.matrix.heading}
          </h2>
          <p className="mt-1.5 text-[14.5px] text-[#2c3239]">
            {copy.matrix.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 font-mono text-[10.5px] uppercase text-[#2c3239]">
          {legendItems.map((item) => (
            <span key={item.label} className="inline-flex items-center gap-1.5">
              <span className={`inline-block px-1.5 py-0.5 ${item.className}`}>
                {item.badge}
              </span>
              {item.label}
            </span>
          ))}
          <span
            aria-hidden="true"
            className="hidden h-3 w-px bg-[#121314]/25 sm:inline-block"
          />
          <span className="inline-flex items-center gap-1.5">
            <span className="text-[#2c3239]/80">
              {copy.matrix.legendPlansHeading}:
            </span>
            <PlanTierBadge tier="all" size="xs" surface="light" />
            <PlanTierBadge tier="business-plus" size="xs" surface="light" />
            <PlanTierBadge tier="enterprise" size="xs" surface="light" />
          </span>
        </div>
      </div>

      <BlueprintCell
        borders={{ top: true, right: true, bottom: true, left: true }}
        nodes={["tl", "tr", "bl", "br"]}
        className="relative bg-[#f8fcfd]/40"
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[66rem] border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-[#121314]/25 bg-[#121314] text-[#f8fcfd]">
                {matrix.headers.map((header, idx) => (
                  <th
                    key={header}
                    scope="col"
                    className={`px-3.5 py-3 font-mono text-[10.5px] font-medium tracking-[0.06em] uppercase ${
                      idx === 0
                        ? "sticky left-0 z-10 min-w-[13.5rem] border-r border-[rgba(175,184,194,0.2)] bg-[#121314]"
                        : "min-w-[6.5rem]"
                    }`}
                  >
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#121314]/15">
              {matrix.rows.map((row) => {
                const moduleName = row[0] ?? "";
                const planBadges = getMatrixModulePlanBadges(moduleName);
                return (
                  <tr
                    key={moduleName}
                    className="transition-colors hover:bg-[#121314]/[0.04]"
                  >
                    <th
                      scope="row"
                      className="sticky left-0 z-10 border-r border-[#121314]/15 bg-[#c5ccd4] px-3.5 py-3 text-left font-medium text-[#121314]"
                    >
                      <span className="block leading-snug">{moduleName}</span>
                      <span className="mt-1.5 flex flex-wrap gap-1">
                        {planBadges.map((badge) => (
                          <PlanTierBadge
                            key={`${moduleName}-${badge.tier}`}
                            tier={badge.tier}
                            prefixPlus={badge.prefixPlus}
                            size="xs"
                            surface="light"
                            locale={locale}
                            title={badge.tooltip[locale]}
                          />
                        ))}
                      </span>
                    </th>
                    {row.slice(1).map((cell, cIdx) => (
                      <td
                        key={`${moduleName}-${cIdx}`}
                        className="px-3.5 py-2.5 align-middle"
                      >
                        <MatrixCellBadge
                          value={cell}
                          noAccessAria={copy.matrix.noAccessAria}
                          fullAccessAria={copy.matrix.fullAccessAria}
                        />
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </BlueprintCell>
    </section>
  );
}
