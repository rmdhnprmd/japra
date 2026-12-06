"use client";

import type {
  BatchAllocationResponse,
  BatchAllocationStrategy,
  ProductDto,
} from "@japra/api-contract";
import { ArrowDownUp, CheckCircle2, Eye } from "lucide-react";
import { useState } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncAction } from "@/components/erp/shared/hooks/useErpMutation";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { allocateInventoryBatches } from "@/lib/workspace/client/warehouseAdvancedClient";
import { formatGroupedNumber } from "@/lib/workspace/formatters";

interface FefoAllocationPanelProps {
  products: ProductDto[];
  branches: Array<{ id: string; name: string }>;
  defaultBranchId: string;
  onRefresh: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}

/**
 * Dry-run preview and execution tool for FEFO / FIFO warehouse batch allocation.
 */
export function FefoAllocationPanel({
  products,
  branches,
  defaultBranchId,
  onRefresh,
  onError,
}: FefoAllocationPanelProps) {
  const [branchId, setBranchId] = useState(defaultBranchId);
  const [productId, setProductId] = useState("");
  const [qty, setQty] = useState("5");
  const [strategy, setStrategy] = useState<BatchAllocationStrategy>("FEFO");
  const [result, setResult] = useState<BatchAllocationResponse | null>(null);
  const { submitting: running, runAction } = useErpAsyncAction(onError);

  const runAllocation = async (dryRun: boolean) => {
    if (!branchId || !productId || Number(qty) <= 0) return;
    await runAction(
      () =>
        allocateInventoryBatches({
          branch_id: branchId,
          product_id: productId,
          qty: Number(qty),
          strategy,
          dry_run: dryRun,
        }),
      {
        errorFallback: "Allocation failed.",
        onSuccess: async (res) => {
          setResult(res);
          if (!dryRun) {
            await onRefresh(
              `${strategy} allocation executed (${res.allocations.length} batch lines deducted).`,
            );
          }
        },
      },
    );
  };

  return (
    <ErpFormSectionCard
      icon={ArrowDownUp}
      title="FEFO / FIFO Picking & Allocation Engine"
      description="Preview or execute automatic batch deduction ordered by earliest expiry (FEFO) or earliest receipt (FIFO)."
      className="space-y-4"
    >
      <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
        <ErpFormField htmlFor="wh-alloc-branch" label="Branch" size="compact" required>
          <ErpSelect
            id="wh-alloc-branch"
            name="branch_id"
            sizeVariant="compact"
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
          >
            <option value="">Select branch...</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        <ErpFormField htmlFor="wh-alloc-product" label="Product" size="compact" required>
          <ErpSelect
            id="wh-alloc-product"
            name="product_id"
            sizeVariant="compact"
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
          >
            <option value="">Select product...</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.sku} — {p.name}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        <ErpFormField htmlFor="wh-alloc-qty" label="Quantity" size="compact" required>
          <ErpInput
            id="wh-alloc-qty"
            name="qty"
            type="number"
            step="0.01"
            min="0.01"
            sizeVariant="compact"
            mono
            placeholder="5"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="wh-alloc-strategy" label="Strategy" size="compact">
          <ErpSelect
            id="wh-alloc-strategy"
            name="strategy"
            sizeVariant="compact"
            value={strategy}
            onChange={(e) => setStrategy(e.target.value as BatchAllocationStrategy)}
          >
            <option value="FEFO">FEFO (Earliest Expiry)</option>
            <option value="FIFO">FIFO (Earliest Received)</option>
          </ErpSelect>
        </ErpFormField>

        <div className="flex items-end gap-2">
          <ErpButton
            type="button"
            variant="secondary"
            size="sm"
            disabled={running}
            onClick={() => void runAllocation(true)}
            className="flex-1"
          >
            Preview
          </ErpButton>
          <ErpButton
            type="button"
            size="sm"
            disabled={running}
            onClick={() => void runAllocation(false)}
            className="flex-1"
          >
            Deduct
          </ErpButton>
        </div>
      </div>

      {result ? (
        <ErpCallout
          tone={result.dry_run ? "neutral" : "success"}
          size="md"
          role="status"
          icon={
            result.dry_run ? (
              <Eye className="mt-0.5 size-4 shrink-0" aria-hidden />
            ) : (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
            )
          }
        >
          <div className="font-semibold text-ink">
            {result.dry_run ? "Dry-Run Plan" : "Executed Deduction"} ({result.strategy}) — Requested{" "}
            {formatGroupedNumber(Number(result.requested_qty))}
          </div>
          <ul className="mt-2 space-y-1">
            {result.allocations.map((line) => (
              <li key={line.batch_id} className="flex flex-wrap justify-between gap-2 text-ink">
                <span>
                  <strong className="font-mono">{line.batch_number}</strong> (Bin:{" "}
                  {line.bin_code ?? "Unassigned"}, Exp: {line.expiry_date ?? "N/A"})
                </span>
                <span className="font-mono tabular-nums">
                  Pick {formatGroupedNumber(Number(line.allocated_qty))} → Rem{" "}
                  {formatGroupedNumber(Number(line.remaining_on_hand))}
                </span>
              </li>
            ))}
          </ul>
        </ErpCallout>
      ) : null}
    </ErpFormSectionCard>
  );
}
