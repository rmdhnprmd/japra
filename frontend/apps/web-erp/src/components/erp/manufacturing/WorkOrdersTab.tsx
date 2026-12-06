"use client";

import type {
  ManufacturingBomRecord,
  ManufacturingWorkOrderDetailRecord,
  ManufacturingWorkOrderRecord,
} from "@japra/api-contract";
import { useState } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableEmptyRow, ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import {
  cancelWorkOrder,
  createWorkOrder,
  fetchWorkOrderDetail,
  releaseWorkOrder,
} from "@/lib/workspace/client/manufacturingClient";
import { formatEnumLabel, formatGroupedNumber } from "@/lib/workspace/formatters";
import { WorkOrderExecutionPanel } from "./WorkOrderExecutionPanel";

const WORK_ORDER_TONE_OVERRIDES = {
  DRAFT: "neutral",
  IN_PROGRESS: "warning",
} as const;

interface Props {
  workOrders: ManufacturingWorkOrderRecord[];
  activeBoms: ManufacturingBomRecord[];
  onRefresh: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}

export function WorkOrdersTab({ workOrders, activeBoms, onRefresh, onError }: Props) {
  const [bomId, setBomId] = useState(activeBoms[0]?.id || "");
  const [plannedQty, setPlannedQty] = useState("10");
  const [scheduledDate, setScheduledDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedWo, setSelectedWo] = useState<ManufacturingWorkOrderDetailRecord | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const runRowAction = async (
    targetKey: string,
    action: () => Promise<void>,
    errorFallback: string,
  ) => {
    setBusyId(targetKey);
    try {
      await action();
    } catch (err) {
      onError(err instanceof Error ? err.message : errorFallback);
    } finally {
      setBusyId(null);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetBomId = bomId || activeBoms[0]?.id;
    if (!targetBomId) {
      onError("Create an ACTIVE BOM first before creating a Work Order.");
      return;
    }
    await runRowAction(
      "create",
      async () => {
        const res = await createWorkOrder({
          bom_id: targetBomId,
          planned_qty: Number(plannedQty) || 1,
          scheduled_date: scheduledDate,
        });
        setSelectedWo(res.work_order);
        await onRefresh(`Work Order ${res.work_order.wo_number} created.`);
      },
      "Failed to create Work Order.",
    );
  };

  const openDetail = (woId: string) =>
    runRowAction(
      woId,
      async () => {
        const res = await fetchWorkOrderDetail(woId);
        setSelectedWo(res.work_order);
      },
      "Failed to load Work Order detail.",
    );

  const handleTransition = (woId: string, kind: "release" | "cancel") =>
    runRowAction(
      woId,
      async () => {
        const res =
          kind === "release" ? await releaseWorkOrder(woId) : await cancelWorkOrder(woId);
        if (selectedWo?.id === woId) {
          setSelectedWo(res.work_order);
        }
        await onRefresh(
          `Work Order ${res.work_order.wo_number} ${kind === "release" ? "released" : "cancelled"}.`,
        );
      },
      "Failed to transition Work Order.",
    );

  return (
    <div className="space-y-6">
      <ErpFormSectionCard
        title="New Production Work Order"
        titleAs="h3"
        description="Schedule a production run from an active Bill of Materials."
      >
        <form onSubmit={handleCreate} className="mt-4 flex flex-wrap items-end gap-3">
          <ErpFormField label="Active BOM" className="min-w-[200px] flex-1">
            <ErpSelect
              value={bomId || activeBoms[0]?.id || ""}
              onChange={(e) => setBomId(e.target.value)}
            >
              {activeBoms.length === 0 ? (
                <option value="">No ACTIVE BOM available</option>
              ) : (
                activeBoms.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.bom_code} v{b.version} — {b.finished_product_name}
                  </option>
                ))
              )}
            </ErpSelect>
          </ErpFormField>
          <ErpFormField label="Planned Qty" required className="w-32">
            <ErpInput
              type="number"
              step="0.01"
              min="0.01"
              value={plannedQty}
              onChange={(e) => setPlannedQty(e.target.value)}
              required
            />
          </ErpFormField>
          <ErpFormField label="Scheduled Date" className="w-40">
            <ErpInput
              type="date"
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
            />
          </ErpFormField>
          <ErpButton
            type="submit"
            variant="primary"
            size="md"
            disabled={busyId === "create" || activeBoms.length === 0}
          >
            Create Work Order
          </ErpButton>
        </form>
      </ErpFormSectionCard>

      {selectedWo ? (
        <WorkOrderExecutionPanel
          workOrder={selectedWo}
          onUpdated={async (wo, msg) => {
            setSelectedWo(wo);
            await onRefresh(msg);
          }}
          onError={onError}
          onClose={() => setSelectedWo(null)}
        />
      ) : null}

      <ErpTableShell
        head={
          <tr>
            <th className="px-4 py-3 text-left">Work Order</th>
            <th className="px-4 py-3 text-left">Finished Product</th>
            <th className="px-4 py-3 text-right">Planned / Done</th>
            <th className="px-4 py-3 text-left">Status</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        }
      >
        {workOrders.length === 0 ? (
          <ErpTableEmptyRow colSpan={5} message="No Work Orders yet." />
        ) : (
          workOrders.map((wo) => (
            <tr key={wo.id} className="hover:bg-surface-2/60">
              <td className="px-4 py-3 font-semibold text-ink">
                <span className="font-mono">{wo.wo_number}</span>
                <div className="font-normal text-muted">
                  {wo.bom_code} · {wo.scheduled_date}
                </div>
              </td>
              <td className="px-4 py-3 text-ink">
                <span className="font-mono text-muted">{wo.finished_product_sku}</span> —{" "}
                {wo.finished_product_name}
              </td>
              <td className="px-4 py-3 text-right font-mono tabular-nums text-ink">
                {formatGroupedNumber(wo.planned_qty)} /{" "}
                <span className="font-semibold text-positive">
                  {formatGroupedNumber(wo.completed_qty)}
                </span>
                {wo.scrap_qty > 0 ? (
                  <span className="ml-1 text-danger-ink">
                    ({formatGroupedNumber(wo.scrap_qty)} scrap)
                  </span>
                ) : null}
              </td>
              <td className="px-4 py-3">
                <ErpStatusBadge
                  tone={resolveErpStatusTone(wo.status, WORK_ORDER_TONE_OVERRIDES)}
                >
                  {formatEnumLabel(wo.status)}
                </ErpStatusBadge>
              </td>
              <td className="px-4 py-3 text-right">
                <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                  {wo.status === "DRAFT" ? (
                    <ErpButton
                      variant="primary"
                      size="xs"
                      disabled={busyId === wo.id}
                      onClick={() => void handleTransition(wo.id, "release")}
                    >
                      Release
                    </ErpButton>
                  ) : null}
                  {wo.status === "DRAFT" || wo.status === "RELEASED" ? (
                    <ErpButton
                      variant="danger"
                      size="xs"
                      disabled={busyId === wo.id}
                      onClick={() => void handleTransition(wo.id, "cancel")}
                    >
                      Cancel
                    </ErpButton>
                  ) : null}
                  <ErpButton
                    variant="secondary"
                    size="xs"
                    disabled={busyId === wo.id}
                    onClick={() => void openDetail(wo.id)}
                  >
                    Inspect / Execute
                  </ErpButton>
                </div>
              </td>
            </tr>
          ))
        )}
      </ErpTableShell>
    </div>
  );
}
