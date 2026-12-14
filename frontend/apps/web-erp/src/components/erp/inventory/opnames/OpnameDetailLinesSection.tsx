"use client";

import type { StockOpnameDto, StockOpnameLineDto } from "@japra/api-contract";
import { RotateCcw } from "lucide-react";
import { useMemo, useState } from "react";
import { InventoryDetailProductCell } from "@/components/erp/inventory/shared/InventoryDetailBlocks";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpDetailNotesBlock } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpTabBar } from "@/components/erp/shared/navigation/ErpTabBar";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { cn } from "@/lib/utils";
import {
  formatDateTimeId,
  formatGroupedNumber,
  formatIdr,
} from "@/lib/workspace/formatters";
import {
  formatOpnameQty,
  formatSignedOpnameQty,
  type OpnameSessionMetrics,
} from "./opnameUtils";

type LineViewFilter = "all" | "variance";

/**
 * Full-width counted SKU snapshot and variance table for the Stock Opname detail page.
 */
export function OpnameDetailLinesSection({
  opname,
  summary,
  canRecord,
  submitting,
  tenantTimezone,
  onRecountLine,
}: {
  opname: StockOpnameDto;
  summary: OpnameSessionMetrics;
  canRecord: boolean;
  submitting: boolean;
  tenantTimezone?: string | null;
  onRecountLine: (line: StockOpnameLineDto) => void;
}) {
  const [lineFilter, setLineFilter] = useState<LineViewFilter>("all");

  const varianceLines = useMemo(
    () =>
      opname.lines.filter(
        (line) => Math.abs(line.adjustment_variance) >= 0.0001,
      ),
    [opname.lines],
  );

  const visibleLines = lineFilter === "variance" ? varianceLines : opname.lines;
  const skuWord = summary.lineCount === 1 ? "SKU" : "SKUs";

  return (
    <ErpSplitFormSection
      title="Counted SKU Snapshots"
      description={
        opname.lines.length === 0
          ? "No physical counts recorded in this session yet."
          : `${formatGroupedNumber(summary.lineCount)} ${skuWord} logged with point-in-time system snapshots and unit cost valuation.`
      }
      actions={
        opname.lines.length > 0 ? (
          <ErpTabBar<LineViewFilter>
            ariaLabel="Filter counted SKU snapshots"
            size="sm"
            tone="surface"
            activeKey={lineFilter}
            onChange={setLineFilter}
            items={[
              { key: "all", label: "All", count: opname.lines.length },
              {
                key: "variance",
                label: "With Variance",
                count: varianceLines.length,
              },
            ]}
          />
        ) : undefined
      }
    >
      {opname.lines.length === 0 ? (
        <ErpStatusBox
          variant="dashed"
          message={
            canRecord
              ? "Select a SKU above to capture your first timestamped physical count."
              : "No SKU snapshots were recorded for this session."
          }
        />
      ) : visibleLines.length === 0 ? (
        <ErpStatusBox
          variant="dashed"
          message="All counted SKUs match system stock with zero variance."
        />
      ) : (
        <ErpTableShell
          minWidthClassName="min-w-[780px] border-collapse"
          head={
            <tr>
              <th className="px-4 py-2.5">Product</th>
              <th className="px-4 py-2.5 text-right">System</th>
              <th className="px-4 py-2.5 text-right">Counted</th>
              <th className="px-4 py-2.5 text-right">Variance</th>
              <th className="px-4 py-2.5 text-right">Unit Cost</th>
              <th className="px-4 py-2.5 text-right">Variance Value</th>
              <th className="px-4 py-2.5">Counted At</th>
              {canRecord ? (
                <th className="px-4 py-2.5 text-right">Action</th>
              ) : null}
            </tr>
          }
        >
          {visibleLines.map((line) => {
            const variance = line.adjustment_variance;
            const hasVariance = Math.abs(variance) >= 0.0001;
            const uomSuffix = line.base_uom ? ` ${line.base_uom}` : "";
            const varianceClass = !hasVariance
              ? "text-muted"
              : variance < 0
                ? "text-danger-ink"
                : "text-[var(--tint-ink-mint)]";

            return (
              <tr
                key={line.id}
                className="transition-colors hover:bg-surface-2/30"
              >
                <td className="px-4 py-3">
                  <InventoryDetailProductCell
                    productId={line.product_id}
                    productName={line.product_name}
                    sku={line.sku}
                    notes={line.notes}
                  />
                </td>

                <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted">
                  {formatOpnameQty(line.counted_at_snapshot_qty)}
                  {uomSuffix}
                </td>

                <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums text-ink">
                  {formatOpnameQty(line.counted_qty)}
                  {uomSuffix}
                </td>

                <td
                  className={cn(
                    "whitespace-nowrap px-4 py-3 text-right font-mono font-medium tabular-nums",
                    varianceClass,
                  )}
                >
                  {hasVariance ? formatSignedOpnameQty(variance) : "0"}
                </td>

                <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted">
                  {formatIdr(line.unit_cost_snapshot)}
                </td>

                <td
                  className={cn(
                    "whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums",
                    varianceClass,
                  )}
                >
                  {line.variance_value > 0
                    ? `+${formatIdr(line.variance_value)}`
                    : formatIdr(line.variance_value)}
                </td>

                <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-muted">
                  {formatDateTimeId(line.counted_at, "—", tenantTimezone)}
                </td>

                {canRecord ? (
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <ErpButton
                      type="button"
                      variant="ghost"
                      size="xs"
                      rounded="lg"
                      disabled={submitting}
                      onClick={() => onRecountLine(line)}
                      className="gap-1 text-muted hover:text-ink"
                    >
                      <RotateCcw className="size-3" aria-hidden />
                      <span>Recount</span>
                    </ErpButton>
                  </td>
                ) : null}
              </tr>
            );
          })}
        </ErpTableShell>
      )}

      <ErpDetailNotesBlock title="Session Notes" notes={opname.notes} />
    </ErpSplitFormSection>
  );
}
