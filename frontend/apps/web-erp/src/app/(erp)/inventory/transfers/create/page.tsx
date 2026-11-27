"use client";

import type { BranchTransferDestinationDto, ProductDto } from "@japra/api-contract";
import {
  ArrowLeft,
  ArrowRightLeft,
  Building2,
  FileCheck2,
  Package,
  Plus,
  Trash2,
  Truck,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { InventorySubNav } from "@/components/erp/inventory/InventorySubNav";
import {
  getActiveInventoryBranches,
  resolveEffectiveInventoryBranchId,
} from "@/components/erp/inventory/inventoryBranchScope";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { formatIdr } from "@/lib/workspace/formatters";
import {
  createBranchTransfer,
  fetchBranchTransfers,
  fetchInventoryProducts,
} from "@/lib/workspace/workspaceClient";

type TransferScope = "INTERNAL_UNIT" | "INTER_UNIT_REQUISITION" | "EMERGENCY_RELOCATION";

interface TransferLineState {
  key: string;
  product_id: string;
  requested_qty: string;
  notes: string;
}

const SCOPE_LABELS: Record<TransferScope, string> = {
  INTERNAL_UNIT: "Internal Unit Transfer",
  INTER_UNIT_REQUISITION: "Inter-Unit Requisition (Business+)",
  EMERGENCY_RELOCATION: "Emergency Relocation (+ BAP)",
};

const MAX_TRANSFER_LINES = 100;

function CreateInventoryTransferContent() {
  const router = useRouter();
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;

  const activeInventoryBranches = useMemo(() => getActiveInventoryBranches(context), [context]);
  const [manualOriginBranchId, setManualOriginBranchId] = useState("");
  const effectiveOriginBranchId = useMemo(
    () =>
      resolveEffectiveInventoryBranchId(
        context,
        selectedScope,
        manualOriginBranchId,
        activeInventoryBranches,
      ),
    [context, selectedScope, manualOriginBranchId, activeInventoryBranches],
  );

  const originBranch = useMemo(
    () =>
      activeInventoryBranches.find((b) => b.id === effectiveOriginBranchId) ??
      (context?.user.branch?.id === effectiveOriginBranchId
        ? {
            id: context.user.branch.id,
            business_unit_id: context.user.branch.business_unit_id,
            code: context.user.branch.code,
            name: context.user.branch.name,
            unitName: "",
          }
        : null),
    [activeInventoryBranches, effectiveOriginBranchId, context],
  );

  const [destinationBranches, setDestinationBranches] = useState<BranchTransferDestinationDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [loadingMaster, setLoadingMaster] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [destBranchId, setDestBranchId] = useState("");
  const [scope, setScope] = useState<TransferScope>("INTERNAL_UNIT");
  const [bapKey, setBapKey] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<TransferLineState[]>([
    { key: "trf-line-1", product_id: "", requested_qty: "1", notes: "" },
  ]);
  const [nextLineKey, setNextLineKey] = useState(2);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchBranchTransfers(effectiveOriginBranchId || undefined),
      fetchInventoryProducts({ branch_id: effectiveOriginBranchId || undefined }),
    ]).then(([trfRes, prodRes]) => {
      if (!active) return;
      if (trfRes.ok && trfRes.data) {
        if (trfRes.data.destination_branches) {
          setDestinationBranches(trfRes.data.destination_branches);
        }
      } else {
        handleApiError(trfRes.data, "Failed to load transfer destination branches.");
      }
      if (prodRes.ok && prodRes.data) {
        setProducts(prodRes.data.data);
      } else {
        handleApiError(prodRes.data, "Failed to load the origin branch product catalog.");
      }
      setLoadingMaster(false);
    });
    return () => {
      active = false;
    };
  }, [effectiveOriginBranchId, handleApiError]);

  const branchOptions = useMemo(() => {
    const unitByBranchId = new Map<string, string>();
    for (const unit of context?.organization.business_units ?? []) {
      for (const b of unit.branches) {
        unitByBranchId.set(b.id, b.business_unit_id);
      }
    }

    const raw =
      destinationBranches.length > 0
        ? destinationBranches.map((b) => ({
            id: b.id,
            code: b.code,
            name: b.name,
            unitName: b.unit_name,
            business_unit_id: unitByBranchId.get(b.id) ?? null,
          }))
        : activeInventoryBranches.map((b) => ({
            id: b.id,
            code: b.code,
            name: b.name,
            unitName: b.unitName,
            business_unit_id: b.business_unit_id,
          }));

    return raw.filter((b) => b.id !== effectiveOriginBranchId);
  }, [destinationBranches, activeInventoryBranches, context?.organization.business_units, effectiveOriginBranchId]);

  const selectedDestination = useMemo(
    () => branchOptions.find((b) => b.id === destBranchId) ?? null,
    [branchOptions, destBranchId],
  );

  const isCrossUnit = Boolean(
    originBranch &&
      selectedDestination?.business_unit_id &&
      originBranch.business_unit_id !== selectedDestination.business_unit_id,
  );

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  function addLine() {
    if (lines.length >= MAX_TRANSFER_LINES) return;
    setLines((prev) => [
      ...prev,
      { key: `trf-line-${nextLineKey}`, product_id: "", requested_qty: "1", notes: "" },
    ]);
    setNextLineKey((n) => n + 1);
  }

  function updateLine(key: string, patch: Partial<TransferLineState>) {
    setLines((prev) => prev.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }

  function removeLine(key: string) {
    setLines((prev) => (prev.length > 1 ? prev.filter((line) => line.key !== key) : prev));
  }

  const summary = useMemo(() => {
    let selectedSkuCount = 0;
    let totalQty = 0;
    let estimatedValue = 0;

    for (const line of lines) {
      if (!line.product_id) continue;
      selectedSkuCount += 1;
      const qty = Math.max(0, Number(line.requested_qty) || 0);
      totalQty += qty;

      const product = productMap.get(line.product_id);
      const originStock = product
        ? product.stocks.find((s) => s.branch_id === effectiveOriginBranchId) ?? product.stocks[0]
        : undefined;
      const unitCost = originStock?.avg_unit_cost ?? 0;
      estimatedValue += qty * unitCost;
    }

    return { selectedSkuCount, totalQty, estimatedValue };
  }, [lines, productMap, effectiveOriginBranchId]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    if (!effectiveOriginBranchId) {
      feedback.setErrorMessage("Select an origin branch first.");
      return;
    }
    if (!destBranchId) {
      feedback.setErrorMessage("Select a destination branch first.");
      return;
    }
    if (destBranchId === effectiveOriginBranchId) {
      feedback.setErrorMessage("Origin and destination branches must differ.");
      return;
    }
    if (isCrossUnit && scope === "INTERNAL_UNIT") {
      feedback.setErrorMessage(
        "Cross-business-unit transfers require Inter-Unit Requisition or Emergency Relocation.",
      );
      return;
    }
    if (scope === "EMERGENCY_RELOCATION" && !bapKey.trim()) {
      feedback.setErrorMessage(
        "Emergency Relocation requires a BAP Attachment Reference Key.",
      );
      return;
    }
    if (lines.length === 0 || lines.some((l) => !l.product_id || !(Number(l.requested_qty) > 0))) {
      feedback.setErrorMessage("Select a product SKU and enter a quantity greater than 0 on every transfer line.");
      return;
    }

    setSubmitting(true);
    const res = await createBranchTransfer({
      origin_branch_id: effectiveOriginBranchId,
      destination_branch_id: destBranchId,
      transfer_scope: scope,
      bap_attachment_key: bapKey.trim() || undefined,
      notes: notes.trim() || undefined,
      lines: lines.map((l) => ({
        product_id: l.product_id,
        requested_qty: Number(l.requested_qty),
        notes: l.notes.trim() || undefined,
      })),
    });
    setSubmitting(false);

    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to create branch transfer.");
      return;
    }

    const transferNo = res.data?.data?.transfer_number ?? "Transfer";
    router.push(`/inventory/transfers?created=${encodeURIComponent(transferNo)}`);
  }

  return (
    <div className="space-y-5">
      <ErpPageHeader
        eyebrow="Inventory · Inter-Branch Logistics"
        title="Create Branch Transfer"
        description="Create an inter-branch stock transfer (0% markup) at the origin Moving Average Cost via Due From / Due To clearing accounts."
        actions={
          <Link
            href="/inventory/transfers"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3.5 text-xs font-medium text-ink transition hover:border-accent hover:bg-surface-2"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            <span>Back to Transfers</span>
          </Link>
        }
      />

      <InventorySubNav />

      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {loadingMaster ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
          Loading branches and SKU catalog...
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="grid gap-5 lg:grid-cols-12 lg:items-start">
          <div className="space-y-5 lg:col-span-8">
            <section className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex items-center gap-2 border-b border-line pb-3">
                <Building2 className="size-4 text-accent" aria-hidden />
                <div>
                  <h2 className="text-sm font-semibold text-ink">Route &amp; Transfer Scope</h2>
                  <p className="text-[11px] text-muted">
                    Choose the origin branch, destination branch, transfer scope, and shipping notes.
                  </p>
                </div>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  {selectedScope === "ALL" ? (
                    <>
                      <label htmlFor="create-trf-origin" className="block text-xs font-medium text-ink">
                        Origin Branch *
                      </label>
                      <select
                        id="create-trf-origin"
                        name="origin_branch_id"
                        required
                        value={effectiveOriginBranchId}
                        onChange={(e) => {
                          const nextOrigin = e.target.value;
                          setManualOriginBranchId(nextOrigin);
                          if (destBranchId === nextOrigin) {
                            setDestBranchId("");
                          }
                        }}
                        className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                      >
                        <option value="">Select origin branch...</option>
                        {activeInventoryBranches.map((branch) => (
                          <option key={branch.id} value={branch.id}>
                            {branch.code} — {branch.name} ({branch.unitName})
                          </option>
                        ))}
                      </select>
                    </>
                  ) : (
                    <>
                      <p id="create-trf-origin-label" className="block text-xs font-medium text-ink">
                        Origin Branch *
                      </p>
                      <div
                        id="create-trf-origin"
                        aria-labelledby="create-trf-origin-label"
                        className="mt-1.5 flex min-h-9 items-center rounded-lg border border-line bg-bg/70 px-3 py-2 text-xs font-medium text-ink"
                      >
                        {originBranch
                          ? `${originBranch.code} — ${originBranch.name}`
                          : "Active Branch Scope"}
                      </div>
                    </>
                  )}
                </div>

                <div>
                  <label htmlFor="create-trf-dest" className="block text-xs font-medium text-ink">
                    Destination Branch *
                  </label>
                  <select
                    id="create-trf-dest"
                    name="destination_branch_id"
                    required
                    value={destBranchId}
                    onChange={(e) => {
                      const nextDest = e.target.value;
                      setDestBranchId(nextDest);
                      const matched = branchOptions.find((b) => b.id === nextDest);
                      if (
                        matched?.business_unit_id &&
                        originBranch?.business_unit_id &&
                        matched.business_unit_id !== originBranch.business_unit_id &&
                        scope === "INTERNAL_UNIT"
                      ) {
                        setScope("INTER_UNIT_REQUISITION");
                      }
                    }}
                    className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                  >
                    <option value="">Select destination branch...</option>
                    {branchOptions.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.unitName} &gt; {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                  {branchOptions.length === 0 ? (
                    <p className="mt-1.5 text-[11px] text-warning-ink">
                      No other active branches are available as transfer destinations.
                    </p>
                  ) : null}
                </div>

                <div>
                  <label htmlFor="create-trf-scope" className="block text-xs font-medium text-ink">
                    Transfer Scope *
                  </label>
                  <select
                    id="create-trf-scope"
                    name="transfer_scope"
                    value={scope}
                    onChange={(e) => setScope(e.target.value as TransferScope)}
                    className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                  >
                    <option value="INTERNAL_UNIT">Internal Unit Transfer</option>
                    <option value="INTER_UNIT_REQUISITION">Inter-Unit Requisition (Business+)</option>
                    <option value="EMERGENCY_RELOCATION">Emergency Relocation (+ BAP)</option>
                  </select>
                  {isCrossUnit && scope === "INTERNAL_UNIT" ? (
                    <p className="mt-1 text-[11px] text-warning-ink">
                      The destination branch belongs to a different business unit — use Inter-Unit Requisition or Emergency Relocation.
                    </p>
                  ) : null}
                </div>

                {scope === "EMERGENCY_RELOCATION" ? (
                  <div>
                    <label htmlFor="create-trf-bap" className="block text-xs font-medium text-ink">
                      BAP Attachment Key *
                    </label>
                    <input
                      id="create-trf-bap"
                      name="bap_attachment_key"
                      autoComplete="off"
                      required
                      maxLength={255}
                      placeholder="e.g., BAP-2026-001"
                      value={bapKey}
                      onChange={(e) => setBapKey(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
                    />
                  </div>
                ) : null}

                <div className="sm:col-span-2">
                  <label htmlFor="create-trf-notes" className="block text-xs font-medium text-ink">
                    Transfer Notes (Optional)
                  </label>
                  <textarea
                    id="create-trf-notes"
                    name="notes"
                    autoComplete="off"
                    rows={2}
                    maxLength={500}
                    placeholder="e.g., Weekend stock replenishment for the destination branch."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                  />
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
                <div className="flex items-center gap-2">
                  <Package className="size-4 text-accent" aria-hidden />
                  <div>
                    <h2 className="text-sm font-semibold text-ink">Transfer Line Items</h2>
                    <p className="text-[11px] text-muted">
                      Select one or more SKUs and specify the quantities requested from the origin branch.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={submitting || products.length === 0 || lines.length >= MAX_TRANSFER_LINES}
                  onClick={addLine}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-line-strong bg-bg px-3 py-1.5 text-xs font-medium text-ink transition hover:border-accent hover:bg-surface-2 disabled:opacity-50"
                >
                  <Plus className="size-3.5" aria-hidden />
                  <span>Add Item</span>
                </button>
              </div>

              {products.length === 0 ? (
                <div className="mt-4 rounded-xl border border-line bg-bg/60 p-4 text-xs text-muted">
                  No active product SKUs in this branch.{" "}
                  <Link
                    href="/inventory/products/create"
                    className="font-medium text-accent hover:underline"
                  >
                    Add SKU in Inventory →
                  </Link>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {lines.map((line, index) => {
                    const selectedProduct = line.product_id
                      ? productMap.get(line.product_id)
                      : undefined;
                    const originStock = selectedProduct
                      ? selectedProduct.stocks.find(
                          (s) => s.branch_id === effectiveOriginBranchId,
                        ) ?? selectedProduct.stocks[0]
                      : undefined;

                    return (
                      <div
                        key={line.key}
                        className="rounded-xl border border-line bg-bg/60 p-3.5"
                      >
                        <div className="mb-2.5 flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-semibold text-accent">
                            Item #{index + 1}
                          </span>
                          {lines.length > 1 ? (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => removeLine(line.key)}
                              aria-label={`Remove transfer item ${index + 1}`}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-muted transition hover:bg-danger-soft hover:text-danger-ink"
                            >
                              <Trash2 className="size-3.5" aria-hidden />
                              <span>Remove</span>
                            </button>
                          ) : null}
                        </div>

                        <div className="grid gap-3 sm:grid-cols-12">
                          <div className="sm:col-span-6">
                            <label
                              htmlFor={`${line.key}-product`}
                              className="block text-[11px] font-medium text-muted"
                            >
                              SKU / Product *
                            </label>
                            <select
                              id={`${line.key}-product`}
                              name={`lines[${index}].product_id`}
                              required
                              value={line.product_id}
                              onChange={(e) =>
                                updateLine(line.key, { product_id: e.target.value })
                              }
                              className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-2.5 py-1.5 text-xs text-ink"
                            >
                              <option value="">Select product...</option>
                              {products.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.sku} — {p.name} ({p.base_uom})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="sm:col-span-3">
                            <label
                              htmlFor={`${line.key}-qty`}
                              className="block text-[11px] font-medium text-muted"
                            >
                              Requested Qty {selectedProduct ? `(${selectedProduct.base_uom})` : ""} *
                            </label>
                            <input
                              id={`${line.key}-qty`}
                              name={`lines[${index}].requested_qty`}
                              autoComplete="off"
                              type="number"
                              min="0.01"
                              step="any"
                              required
                              value={line.requested_qty}
                              onChange={(e) =>
                                updateLine(line.key, { requested_qty: e.target.value })
                              }
                              className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-2.5 py-1.5 font-mono text-xs text-ink"
                            />
                          </div>

                          <div className="sm:col-span-3">
                            <label
                              htmlFor={`${line.key}-notes`}
                              className="block text-[11px] font-medium text-muted"
                            >
                              Line Notes
                            </label>
                            <input
                              id={`${line.key}-notes`}
                              name={`lines[${index}].notes`}
                              autoComplete="off"
                              maxLength={300}
                              placeholder="Optional"
                              value={line.notes}
                              onChange={(e) => updateLine(line.key, { notes: e.target.value })}
                              className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-2.5 py-1.5 text-xs text-ink"
                            />
                          </div>
                        </div>

                        {selectedProduct ? (
                          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
                            <span>
                              Origin Available:{" "}
                              <strong className="font-mono text-ink">
                                {originStock ? originStock.available_qty : 0}{" "}
                                {selectedProduct.base_uom}
                              </strong>
                            </span>
                            <span>
                              Avg Cost (0% Markup):{" "}
                              <strong className="font-mono text-ink">
                                {formatIdr(originStock?.avg_unit_cost ?? 0)}
                              </strong>
                            </span>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          <aside className="space-y-4 lg:col-span-4 lg:sticky lg:top-6">
            <div className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex items-center gap-2 border-b border-line pb-3">
                <FileCheck2 className="size-4 text-accent" aria-hidden />
                <h2 className="text-sm font-semibold text-ink">Transfer Summary</h2>
              </div>

              <dl className="mt-4 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-muted">Origin</dt>
                  <dd className="text-right font-medium text-ink">
                    {originBranch ? originBranch.name : "—"}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-muted">Destination</dt>
                  <dd className="text-right font-medium text-ink">
                    {selectedDestination ? selectedDestination.name : "Not selected"}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-muted">Scope</dt>
                  <dd className="text-right font-medium text-ink">{SCOPE_LABELS[scope]}</dd>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-muted">Items</dt>
                  <dd className="text-right font-mono text-ink">
                    {summary.selectedSkuCount} SKU · {summary.totalQty} {summary.totalQty === 1 ? "unit" : "units"}
                  </dd>
                </div>
              </dl>

              <div className="mt-4 border-t border-line pt-4 font-mono text-xs">
                <div className="flex items-center justify-between text-sm font-semibold text-ink">
                  <span>Est. Clearing Value</span>
                  <span>{formatIdr(summary.estimatedValue)}</span>
                </div>
                <p className="mt-1 font-sans text-[11px] text-muted">
                  Calculated at 0% markup using the origin branch Moving Average Cost.
                </p>
              </div>

              <div className="mt-5 space-y-2.5">
                <button
                  type="submit"
                  disabled={submitting || products.length === 0 || branchOptions.length === 0}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold text-accent-ink transition hover:opacity-90 disabled:opacity-50"
                >
                  <ArrowRightLeft className="size-3.5" aria-hidden />
                  <span>{submitting ? "Creating Transfer..." : "Create Transfer"}</span>
                </button>

                <Link
                  href="/inventory/transfers"
                  className="inline-flex w-full items-center justify-center rounded-xl px-4 py-2 text-xs font-medium text-muted transition hover:bg-surface-2 hover:text-ink"
                >
                  Cancel
                </Link>
              </div>
            </div>

            <div className="rounded-2xl border border-line bg-bg/60 p-4 text-[11px] text-muted">
              <div className="flex items-start gap-2">
                <Truck className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
                <p>
                  <strong className="text-ink">Transfer Flow:</strong>{" "}
                  <span className="font-mono text-ink">INTERNAL_UNIT</span> transfers start as Draft
                  and are ready to dispatch. Inter-unit and emergency transfers route to the{" "}
                  <span className="font-mono text-ink">Approval Inbox</span> first.
                </p>
              </div>
            </div>
          </aside>
        </form>
      )}
    </div>
  );
}

export default function CreateInventoryTransferPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "inventory",
        subKey: "inventory-transfers",
      }}
      requirePermissions={["inventory.branch_transfer"]}
      requireOperationalMutation
    >
      <CreateInventoryTransferContent />
    </ErpRouteGuard>
  );
}
