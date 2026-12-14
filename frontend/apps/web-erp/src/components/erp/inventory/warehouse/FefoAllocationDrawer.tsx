"use client";

import type {
  BatchAllocationResponse,
  BatchAllocationStrategy,
  ProductDto,
} from "@japra/api-contract";
import { ArrowDownUp, CheckCircle2, Eye } from "lucide-react";
import { useState } from "react";
import {
  ERP_SPLIT_INPUT_CLASS,
  ERP_SPLIT_TEXTAREA_CLASS,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpButton,
  ErpFormField,
  ErpInput,
  ErpSegmentedControl,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncAction } from "@/components/erp/shared/hooks/useErpMutation";
import { ErpSheetDrawer } from "@/components/erp/shared/overlays/ErpSheetDrawer";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { allocateInventoryBatches } from "@/lib/workspace/client/warehouseAdvancedClient";
import { formatGroupedNumber } from "@/lib/workspace/formatters";

interface FefoAllocationDrawerProps {
  open: boolean;
  products: ProductDto[];
  branches: Array<{ id: string; name: string }>;
  defaultBranchId: string;
  presetProductId?: string;
  onClose: () => void;
  onRefresh: (msg: string) => Promise<void>;
}

const STRATEGY_OPTIONS: ReadonlyArray<{ value: BatchAllocationStrategy; label: string }> = [
  { value: "FEFO", label: "FEFO · Earliest Expiry" },
  { value: "FIFO", label: "FIFO · Earliest Received" },
];

/**
 * Quiet-luxury slide-over drawer for previewing and executing FEFO / FIFO batch allocation.
 */
export function FefoAllocationDrawer({
  open,
  products,
  branches,
  defaultBranchId,
  presetProductId = "",
  onClose,
  onRefresh,
}: FefoAllocationDrawerProps) {
  const [branchOverride, setBranchOverride] = useState<string | null>(null);
  const [productOverride, setProductOverride] = useState<string | null>(null);
  const [qty, setQty] = useState("5");
  const [strategy, setStrategy] = useState<BatchAllocationStrategy>("FEFO");
  const [notes, setNotes] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [result, setResult] = useState<BatchAllocationResponse | null>(null);

  const { submitting: running, runAction } = useErpAsyncAction(setLocalError);

  const branchId = branchOverride ?? defaultBranchId;
  const productId = productOverride ?? presetProductId;

  const handleExited = () => {
    setBranchOverride(null);
    setProductOverride(null);
    setLocalError(null);
    setResult(null);
    setNotes("");
  };

  const canRun = Boolean(branchId && productId && Number(qty) > 0);

  const runAllocation = async (dryRun: boolean) => {
    if (!branchId || !productId || Number(qty) <= 0) {
      setLocalError("Select branch, product, and enter a positive quantity.");
      return;
    }
    setLocalError(null);
    await runAction(
      () =>
        allocateInventoryBatches({
          branch_id: branchId,
          product_id: productId,
          qty: Number(qty),
          strategy,
          dry_run: dryRun,
          notes: notes.trim() || undefined,
        }),
      {
        errorFallback: "Batch allocation failed.",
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
    <ErpSheetDrawer
      open={open}
      onClose={onClose}
      onExited={handleExited}
      titleId="fefo-allocation-drawer-title"
      title={
        <span className="inline-flex items-center gap-2">
          <ArrowDownUp className="size-4 text-accent" aria-hidden />
          <span>FEFO / FIFO Picking &amp; Allocation</span>
        </span>
      }
      subtitle="Preview or execute automatic batch deduction ordered by earliest expiry or earliest receipt."
      panelClassName="w-full max-w-xl"
      errorMessage={localError}
      closeDisabled={running}
      footerActions={
        <>
          <ErpButton
            type="button"
            variant="secondary"
            size="md"
            rounded="xl"
            onClick={onClose}
            disabled={running}
            className="bg-surface px-4"
          >
            Close
          </ErpButton>
          <ErpButton
            type="button"
            variant="secondary"
            size="md"
            rounded="xl"
            disabled={running || !canRun}
            onClick={() => void runAllocation(true)}
            className="gap-1.5 px-4"
          >
            <Eye className="size-3.5" aria-hidden />
            <span>Preview Plan</span>
          </ErpButton>
          <ErpButton
            type="button"
            variant="primary"
            size="md"
            rounded="xl"
            disabled={running || !canRun}
            onClick={() => void runAllocation(false)}
            className="gap-1.5 px-4"
          >
            <CheckCircle2 className="size-3.5" aria-hidden />
            <span>{running ? "Processing..." : "Execute Deduction"}</span>
          </ErpButton>
        </>
      }
    >
      <div className="divide-y divide-line px-5 py-6 sm:px-7">
        <section className="space-y-4 pb-6">
          <ErpFormField htmlFor="wh-drawer-branch" label="Branch" required>
            <ErpSelect
              id="wh-drawer-branch"
              name="branch_id"
              noMargin
              value={branchId}
              onChange={(e) => setBranchOverride(e.target.value)}
              className={ERP_SPLIT_INPUT_CLASS}
            >
              <option value="">Select branch...</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>

          <ErpFormField htmlFor="wh-drawer-product" label="Product" required>
            <ErpSelect
              id="wh-drawer-product"
              name="product_id"
              noMargin
              value={productId}
              onChange={(e) => setProductOverride(e.target.value)}
              className={ERP_SPLIT_INPUT_CLASS}
            >
              <option value="">Select product...</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} — {p.name}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <ErpFormField htmlFor="wh-drawer-qty" label="Pick Quantity" required>
              <ErpInput
                id="wh-drawer-qty"
                name="qty"
                type="number"
                step="0.01"
                min="0.01"
                mono
                noMargin
                placeholder="5"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className={ERP_SPLIT_INPUT_CLASS}
              />
            </ErpFormField>

            <div>
              <p className="block text-xs font-medium text-ink">Allocation Strategy</p>
              <ErpSegmentedControl<BatchAllocationStrategy>
                ariaLabel="Batch allocation strategy"
                options={STRATEGY_OPTIONS}
                value={strategy}
                onChange={setStrategy}
                disabled={running}
              />
            </div>
          </div>

          <ErpFormField htmlFor="wh-drawer-notes" label="Picking Notes">
            <ErpTextarea
              id="wh-drawer-notes"
              name="notes"
              rows={2}
              maxLength={500}
              noMargin
              placeholder="Optional picking reference or order note..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={ERP_SPLIT_TEXTAREA_CLASS}
            />
          </ErpFormField>
        </section>

        {result ? (
          <section className="pt-6">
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
                {result.dry_run ? "Dry-Run Plan" : "Executed Deduction"} ({result.strategy}) —
                Requested {formatGroupedNumber(Number(result.requested_qty))}
              </div>
              {result.allocations.length === 0 ? (
                <p className="mt-1.5 text-xs text-muted">
                  No eligible active stock found for the selected product and branch.
                </p>
              ) : (
                <ul className="mt-2.5 divide-y divide-line/60 text-xs">
                  {result.allocations.map((line) => (
                    <li
                      key={line.batch_id}
                      className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-ink first:pt-0 last:pb-0"
                    >
                      <div>
                        <strong className="font-mono">{line.batch_number}</strong>
                        <span className="ml-2 text-muted">
                          Bin: {line.bin_code ?? "Unassigned"} · Exp: {line.expiry_date ?? "N/A"}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums">
                        Pick {formatGroupedNumber(Number(line.allocated_qty))} → Rem{" "}
                        {formatGroupedNumber(Number(line.remaining_on_hand))}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </ErpCallout>
          </section>
        ) : null}
      </div>
    </ErpSheetDrawer>
  );
}
