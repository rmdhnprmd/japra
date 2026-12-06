"use client";

import type { ManufacturingWorkOrderDetailRecord } from "@japra/api-contract";
import { useState } from "react";
import {
  ErpButton,
  ErpCheckboxField,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncAction } from "@/components/erp/shared/hooks/useErpMutation";
import { ErpStatCard } from "@/components/erp/shared/ui/ErpStatCard";
import { ErpTableEmptyRow, ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import {
  consumeWorkOrderMaterials,
  receiveWorkOrderOutput,
} from "@/lib/workspace/client/manufacturingClient";
import { formatGroupedNumber, formatIdr } from "@/lib/workspace/formatters";

interface Props {
  workOrder: ManufacturingWorkOrderDetailRecord;
  onUpdated: (wo: ManufacturingWorkOrderDetailRecord, msg: string) => void;
  onError: (msg: string) => void;
  onClose: () => void;
}

export function WorkOrderExecutionPanel({ workOrder, onUpdated, onError, onClose }: Props) {
  const [goodQty, setGoodQty] = useState(
    String(Math.max(0, workOrder.planned_qty - workOrder.completed_qty)),
  );
  const [scrapQty, setScrapQty] = useState("0");
  const [completeNow, setCompleteNow] = useState(true);
  const { submitting: busy, runAction } = useErpAsyncAction(onError);

  const canOperate = workOrder.status === "RELEASED" || workOrder.status === "IN_PROGRESS";

  const handleConsumeRemaining = async () => {
    const lines = workOrder.required_materials
      .filter((m) => m.remaining_qty > 0)
      .map((m) => ({ component_product_id: m.component_product_id, qty: m.remaining_qty }));

    if (lines.length === 0) {
      onError("All required BOM materials have already been consumed.");
      return;
    }

    await runAction(() => consumeWorkOrderMaterials(workOrder.id, lines), {
      errorFallback: "Failed to consume raw materials.",
      onSuccess: (res) => {
        onUpdated(
          res.work_order,
          `Raw materials consumed & WIP journal posted (${res.journal_entry_id ?? "OK"}).`,
        );
      },
    });
  };

  const handleReceiveOutput = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAction(
      () =>
        receiveWorkOrderOutput(workOrder.id, {
          good_qty: Number(goodQty) || 0,
          scrap_qty: Number(scrapQty) || 0,
          complete_work_order: completeNow,
        }),
      {
        errorFallback: "Failed to receive finished goods.",
        onSuccess: (res) => {
          onUpdated(
            res.work_order,
            `Finished goods received at ${formatIdr(res.unit_cost)}/unit & costing journal posted.`,
          );
        },
      },
    );
  };

  return (
    <ErpFormSectionCard
      title={`${workOrder.wo_number} — ${workOrder.finished_product_name}`}
      titleAs="h3"
      titleClassName="text-base"
      description={`BOM ${workOrder.bom_code} · Planned ${formatGroupedNumber(workOrder.planned_qty)} · Completed ${formatGroupedNumber(workOrder.completed_qty)} · Scrap ${formatGroupedNumber(workOrder.scrap_qty)}`}
      actions={
        <ErpButton variant="secondary" size="xs" onClick={onClose}>
          Close
        </ErpButton>
      }
      className="space-y-5"
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <ErpStatCard
          label="Material WIP"
          value={formatIdr(workOrder.total_material_cost)}
          valueClassName="text-sm"
        />
        <ErpStatCard
          label="Overhead + Labor"
          value={formatIdr(workOrder.total_overhead_cost + workOrder.total_labor_cost)}
          valueClassName="text-sm"
        />
        <ErpStatCard
          label="FG Cost Capitalized"
          value={formatIdr(workOrder.total_fg_cost)}
          valueClassName="text-sm text-positive"
        />
        <ErpStatCard
          label="Scrap Expense"
          value={formatIdr(workOrder.total_scrap_cost)}
          valueClassName={
            workOrder.total_scrap_cost > 0 ? "text-sm text-danger-ink" : "text-sm"
          }
        />
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">
            Required Raw Materials
          </h4>
          {canOperate ? (
            <ErpButton
              variant="primary"
              size="sm"
              disabled={busy}
              onClick={() => void handleConsumeRemaining()}
            >
              Issue Remaining Materials to WIP
            </ErpButton>
          ) : null}
        </div>
        <ErpTableShell
          head={
            <tr>
              <th className="px-3 py-2 text-left">Component</th>
              <th className="px-3 py-2 text-right">Expected</th>
              <th className="px-3 py-2 text-right">Consumed</th>
              <th className="px-3 py-2 text-right">Remaining</th>
            </tr>
          }
        >
          {workOrder.required_materials.length === 0 ? (
            <ErpTableEmptyRow colSpan={4} message="No required raw materials listed." />
          ) : (
            workOrder.required_materials.map((m) => (
              <tr key={m.component_product_id} className="hover:bg-surface-2/60">
                <td className="px-3 py-2 font-medium text-ink">
                  <span className="font-mono text-muted">{m.component_sku}</span> —{" "}
                  {m.component_name}
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-ink">
                  {formatGroupedNumber(m.expected_qty)}
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-ink">
                  {formatGroupedNumber(m.consumed_qty)}
                </td>
                <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-ink">
                  {formatGroupedNumber(m.remaining_qty)}
                </td>
              </tr>
            ))
          )}
        </ErpTableShell>
      </div>

      {canOperate ? (
        <form
          onSubmit={handleReceiveOutput}
          className="space-y-3 rounded-xl border border-line bg-surface-2/50 p-4"
        >
          <h4 className="text-xs font-semibold uppercase tracking-wide text-ink">
            Receive Finished Goods &amp; Costing
          </h4>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <ErpFormField label="Good Qty" required>
              <ErpInput
                type="number"
                step="0.01"
                min="0"
                value={goodQty}
                onChange={(e) => setGoodQty(e.target.value)}
                required
              />
            </ErpFormField>
            <ErpFormField label="Scrap Qty">
              <ErpInput
                type="number"
                step="0.01"
                min="0"
                value={scrapQty}
                onChange={(e) => setScrapQty(e.target.value)}
              />
            </ErpFormField>
            <div className="flex items-end pb-1">
              <ErpCheckboxField
                label="Mark Work Order Completed"
                checked={completeNow}
                onChange={(e) => setCompleteNow(e.target.checked)}
              />
            </div>
          </div>
          <ErpButton type="submit" variant="positive" size="sm" disabled={busy}>
            Post FG Receipt &amp; Costing Journal
          </ErpButton>
        </form>
      ) : null}
    </ErpFormSectionCard>
  );
}
