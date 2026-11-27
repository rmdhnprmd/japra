"use client";

import type { SalesOrderDto } from "@japra/api-contract";
import { ArrowLeft, ClipboardCheck, PackageCheck, ShieldCheck, Truck } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState, type FormEvent } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { InventorySubNav } from "@/components/erp/inventory/InventorySubNav";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { dispatchDeliveryOrder, fetchSalesOrders } from "@/lib/workspace/workspaceClient";

type ResolutionMode = "NORMAL" | "PARTIAL_DELIVERY" | "HOLD_ORDER";

const RESOLUTION_LABELS: Record<ResolutionMode, string> = {
  NORMAL: "Normal Full Dispatch",
  PARTIAL_DELIVERY: "Partial Delivery (OOS Split)",
  HOLD_ORDER: "Hold Order (On Backorder)",
};

function buildLineDefaults(so: SalesOrderDto | undefined): Record<string, string> {
  if (!so) return {};
  const defaults: Record<string, string> = {};
  for (const line of so.lines) {
    if (line.remaining_qty > 0) {
      defaults[line.id] = String(line.remaining_qty);
    }
  }
  return defaults;
}

function CreateDeliveryOrderContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialSoId = searchParams.get("so_id") ?? "";

  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;

  const branchParam = selectedScope === "ALL" ? undefined : selectedScope;

  const [deliverableSos, setDeliverableSos] = useState<SalesOrderDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [selectedSoId, setSelectedSoId] = useState("");
  const [resolutionMode, setResolutionMode] = useState<ResolutionMode>("NORMAL");
  const [courier, setCourier] = useState("");
  const [trackingNo, setTrackingNo] = useState("");
  const [notes, setNotes] = useState("");
  const [lineQtys, setLineQtys] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    fetchSalesOrders({ branch_id: branchParam, deliverable_only: true }).then((soRes) => {
      if (!active) return;
      if (soRes.ok && soRes.data) {
        const list = soRes.data.data;
        setDeliverableSos(list);
        if (initialSoId) {
          const matched = list.find((so) => so.id === initialSoId);
          if (matched) {
            setSelectedSoId(matched.id);
            setLineQtys(buildLineDefaults(matched));
          }
        }
      } else {
        handleApiError(soRes.data, "Failed to load deliverable sales orders.");
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [branchParam, handleApiError, initialSoId]);

  const selectedSo = useMemo(
    () => deliverableSos.find((so) => so.id === selectedSoId) ?? null,
    [deliverableSos, selectedSoId],
  );

  const deliverableLines = useMemo(
    () => (selectedSo ? selectedSo.lines.filter((line) => line.remaining_qty > 0) : []),
    [selectedSo],
  );

  function handleSelectSo(soId: string) {
    setSelectedSoId(soId);
    const matched = deliverableSos.find((so) => so.id === soId);
    setLineQtys(buildLineDefaults(matched));
  }

  function handleFillRemaining() {
    setLineQtys(buildLineDefaults(selectedSo ?? undefined));
  }

  function handleClearQty() {
    if (!selectedSo) return;
    const zeroed: Record<string, string> = {};
    for (const line of deliverableLines) {
      zeroed[line.id] = "0";
    }
    setLineQtys(zeroed);
  }

  const summary = useMemo(() => {
    if (!selectedSo) {
      return {
        selectedLineCount: 0,
        totalDispatchQty: 0,
        totalRemainingAfter: 0,
        hasOverDispatch: false,
      };
    }

    return deliverableLines.reduce(
      (acc, line) => {
        const qty = Math.max(0, Number(lineQtys[line.id] ?? 0) || 0);
        const over = qty > line.remaining_qty + 1e-6;
        return {
          selectedLineCount: acc.selectedLineCount + (qty > 0 ? 1 : 0),
          totalDispatchQty: acc.totalDispatchQty + qty,
          totalRemainingAfter: acc.totalRemainingAfter + Math.max(0, line.remaining_qty - qty),
          hasOverDispatch: acc.hasOverDispatch || over,
        };
      },
      { selectedLineCount: 0, totalDispatchQty: 0, totalRemainingAfter: 0, hasOverDispatch: false },
    );
  }, [deliverableLines, lineQtys, selectedSo]);

  const isSameMaker = Boolean(
    context?.user.id && selectedSo?.created_by && selectedSo.created_by === context.user.id,
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    if (!selectedSo) {
      feedback.setErrorMessage("Select a confirmed or partially delivered sales order first.");
      return;
    }

    if (summary.hasOverDispatch) {
      feedback.setErrorMessage("Dispatch quantity must stay within the remaining open quantity on the sales order.");
      return;
    }

    const payloadLines = deliverableLines
      .map((line) => ({
        sales_order_line_id: line.id,
        qty: Math.max(0, Number(lineQtys[line.id] ?? 0) || 0),
      }))
      .filter((row) => row.qty > 0);

    if (payloadLines.length === 0) {
      feedback.setErrorMessage("Enter a dispatch quantity greater than 0 for at least one line.");
      return;
    }

    setSubmitting(true);
    const res = await dispatchDeliveryOrder({
      branch_id: selectedSo.branch_id || branchParam,
      sales_order_id: selectedSo.id,
      courier_name: courier.trim() || undefined,
      tracking_number: trackingNo.trim() || undefined,
      notes: notes.trim() || undefined,
      resolution_mode: resolutionMode,
      lines: payloadLines,
    });
    setSubmitting(false);

    if (!res.ok || !res.data?.data) {
      feedback.handleApiError(res.data, "Failed to process the outbound delivery order.");
      return;
    }

    const createdDo = res.data.data;
    router.push(
      `/inventory/movements?tab=delivery-orders&dispatched=${encodeURIComponent(createdDo.do_number)}`,
    );
  }

  return (
    <div className="space-y-5">
      <ErpPageHeader
        eyebrow="Inventory Ledger · Outbound Fulfillment"
        title="Dispatch Delivery Order (DO)"
        description="Dispatch physical stock from confirmed or partially delivered sales orders with Moving Average COGS deduction and anti-self-dispatch SoD protection."
        actions={
          <Link
            href="/inventory/movements?tab=delivery-orders"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3.5 text-xs font-medium text-ink transition hover:border-accent hover:bg-surface-2"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            <span>Back to Delivery Orders</span>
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

      {loading ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
          Loading deliverable sales orders...
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="grid gap-5 lg:grid-cols-12 lg:items-start">
          <div className="space-y-5 lg:col-span-8">
            <section className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex items-center gap-2 border-b border-line pb-3">
                <Truck className="size-4 text-accent" aria-hidden />
                <div>
                  <h2 className="text-sm font-semibold text-ink">Sales Order &amp; Logistics</h2>
                  <p className="text-[11px] text-muted">
                    Select an active sales order, choose an out-of-stock (OOS) handling mode, and enter shipping details.
                  </p>
                </div>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="do-sales-order-id" className="block text-xs font-medium text-ink">
                    Deliverable Sales Order *
                  </label>
                  <select
                    id="do-sales-order-id"
                    name="sales_order_id"
                    required
                    value={selectedSoId}
                    onChange={(e) => handleSelectSo(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                  >
                    <option value="">Select Confirmed / Partial Sales Order...</option>
                    {deliverableSos.map((so) => (
                      <option key={so.id} value={so.id}>
                        {so.so_number} — {so.customer_name ?? "Customer"} ({so.branch_name ?? "Branch"} · {so.status})
                      </option>
                    ))}
                  </select>
                  {deliverableSos.length === 0 ? (
                    <p className="mt-1.5 text-[11px] text-warning-ink">
                      No confirmed or partially delivered sales orders in this scope.{" "}
                      <Link href="/sales/orders" className="font-medium text-accent hover:underline">
                        View Sales Orders →
                      </Link>
                    </p>
                  ) : null}
                </div>

                <div>
                  <p id="do-branch-display-label" className="block text-xs font-medium text-ink">
                    Dispatch Branch
                  </p>
                  <div
                    id="do-branch-display"
                    aria-labelledby="do-branch-display-label"
                    className="mt-1.5 flex min-h-9 items-center rounded-lg border border-line bg-bg/70 px-3 py-2 text-xs font-medium text-ink"
                  >
                    {selectedSo
                      ? (selectedSo.branch_name ?? selectedSo.branch_id)
                      : "Matches the selected sales order's branch"}
                  </div>
                </div>

                <div>
                  <label htmlFor="do-resolution-mode" className="block text-xs font-medium text-ink">
                    Stock Conflict / OOS Handling *
                  </label>
                  <select
                    id="do-resolution-mode"
                    name="resolution_mode"
                    value={resolutionMode}
                    onChange={(e) => setResolutionMode(e.target.value as ResolutionMode)}
                    className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                  >
                    <option value="NORMAL">Normal Full Dispatch</option>
                    <option value="PARTIAL_DELIVERY">Partial Delivery (OOS Split)</option>
                    <option value="HOLD_ORDER">Hold Order (On Backorder)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="do-courier-name" className="block text-xs font-medium text-ink">
                    Courier / Fleet
                  </label>
                  <input
                    id="do-courier-name"
                    name="courier_name"
                    type="text"
                    autoComplete="off"
                    maxLength={100}
                    placeholder="e.g., JNE Cargo / Internal Fleet"
                    value={courier}
                    onChange={(e) => setCourier(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                  />
                </div>

                <div>
                  <label htmlFor="do-tracking-number" className="block text-xs font-medium text-ink">
                    Tracking / Waybill Number
                  </label>
                  <input
                    id="do-tracking-number"
                    name="tracking_number"
                    type="text"
                    autoComplete="off"
                    maxLength={120}
                    placeholder="e.g., JNE-88901234"
                    value={trackingNo}
                    onChange={(e) => setTrackingNo(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="do-notes" className="block text-xs font-medium text-ink">
                    Dispatch Notes
                  </label>
                  <textarea
                    id="do-notes"
                    name="notes"
                    autoComplete="off"
                    rows={2}
                    maxLength={1000}
                    placeholder="Warehouse shipping notes, courier instructions, or partial/hold reason..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                  />
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                <div className="flex items-center gap-2">
                  <PackageCheck className="size-4 text-accent" aria-hidden />
                  <div>
                    <h2 className="text-sm font-semibold text-ink">
                      Lines to Dispatch {selectedSo ? `(${deliverableLines.length} deliverable SKU)` : ""}
                    </h2>
                    <p className="text-[11px] text-muted">
                      Set dispatch quantities per order line. Enter 0 for lines held back.
                    </p>
                  </div>
                </div>
                {selectedSo && deliverableLines.length > 0 ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleFillRemaining}
                      className="rounded-lg border border-line-strong bg-bg px-2.5 py-1 text-[11px] font-medium text-ink transition hover:border-accent"
                    >
                      Fill Remaining
                    </button>
                    <button
                      type="button"
                      onClick={handleClearQty}
                      className="rounded-lg border border-line-strong bg-bg px-2.5 py-1 text-[11px] font-medium text-muted transition hover:border-accent hover:text-ink"
                    >
                      Zero All
                    </button>
                  </div>
                ) : null}
              </div>

              {!selectedSo ? (
                <div className="mt-4 rounded-xl border border-line bg-bg/60 p-6 text-center text-xs text-muted">
                  Select a sales order above to view items ready for dispatch.
                </div>
              ) : deliverableLines.length === 0 ? (
                <div className="mt-4 rounded-xl border border-line bg-bg/60 p-6 text-center text-xs text-muted">
                  All items on this sales order have been fully delivered.
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {deliverableLines.map((line, index) => {
                    const dispatchQty = Math.max(0, Number(lineQtys[line.id] ?? 0) || 0);
                    const isOver = dispatchQty > line.remaining_qty + 1e-6;

                    return (
                      <div
                        key={line.id}
                        className={`rounded-xl border p-3.5 transition ${
                          isOver ? "border-red-500/60 bg-red-500/5" : "border-line bg-bg/60"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="text-xs font-medium text-ink">
                              <span className="mr-1.5 font-mono text-[11px] text-accent">#{index + 1}</span>
                              <span className="font-mono text-accent">{line.sku}</span>{" "}
                              {line.product_name}
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] text-muted">
                              Ordered: {line.ordered_qty} {line.uom_name} · Delivered: {line.delivered_qty} ·{" "}
                              <span className="font-semibold text-ink">
                                Remaining: {line.remaining_qty} {line.uom_name}
                              </span>
                            </p>
                          </div>

                          <div className="w-36">
                            <label
                              htmlFor={`do-line-qty-${line.id}`}
                              className="block text-[11px] font-medium text-muted"
                            >
                              Dispatch Qty ({line.uom_name})
                            </label>
                            <input
                              id={`do-line-qty-${line.id}`}
                              name={`line_qty_${line.id}`}
                              type="number"
                              min="0"
                              max={line.remaining_qty}
                              step="0.01"
                              autoComplete="off"
                              value={lineQtys[line.id] ?? "0"}
                              onChange={(e) =>
                                setLineQtys((prev) => ({ ...prev, [line.id]: e.target.value }))
                              }
                              className="mt-1 w-full rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-right font-mono text-xs text-ink"
                            />
                          </div>
                        </div>

                        {isOver ? (
                          <p className="mt-2 text-[11px] font-medium text-red-600 dark:text-red-400">
                            Dispatch quantity ({dispatchQty}) exceeds the remaining open quantity ({line.remaining_qty}).
                          </p>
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
                <ClipboardCheck className="size-4 text-accent" aria-hidden />
                <h2 className="text-sm font-semibold text-ink">Dispatch Summary</h2>
              </div>

              <dl className="mt-4 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-muted">Sales Order</dt>
                  <dd className="text-right font-mono font-medium text-ink">
                    {selectedSo ? selectedSo.so_number : "Not selected"}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-muted">Customer</dt>
                  <dd className="text-right font-medium text-ink">
                    {selectedSo?.customer_name ?? "—"}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-muted">Dispatch Branch</dt>
                  <dd className="text-right font-medium text-ink">
                    {selectedSo?.branch_name ?? "—"}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-muted">Mode</dt>
                  <dd className="text-right font-mono text-[11px] font-medium text-ink">
                    {RESOLUTION_LABELS[resolutionMode]}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-muted">Active Lines</dt>
                  <dd className="text-right font-mono text-ink">
                    {selectedSo ? `${summary.selectedLineCount} / ${deliverableLines.length} SKU` : "0"}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-muted">Total Dispatch Qty</dt>
                  <dd className="text-right font-mono font-semibold text-ink">
                    {summary.totalDispatchQty}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-muted">Remaining Open Qty</dt>
                  <dd className="text-right font-mono text-ink">
                    {summary.totalRemainingAfter}
                  </dd>
                </div>
              </dl>

              {isSameMaker ? (
                <div className="mt-4 rounded-xl border border-danger-border bg-danger-soft px-3 py-2 text-[11px] text-danger-ink">
                  You created this sales order. The server blocks self-dispatch under the anti-self-dispatch SoD policy.
                </div>
              ) : null}

              <div className="mt-5 space-y-2.5">
                <button
                  type="submit"
                  disabled={
                    submitting ||
                    !selectedSo ||
                    summary.selectedLineCount === 0 ||
                    summary.hasOverDispatch
                  }
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold text-accent-ink transition hover:opacity-90 disabled:opacity-50"
                >
                  <Truck className="size-3.5" aria-hidden />
                  <span>{submitting ? "Dispatching..." : "Dispatch Delivery Order"}</span>
                </button>

                <Link
                  href="/inventory/movements?tab=delivery-orders"
                  className="inline-flex w-full items-center justify-center rounded-xl px-4 py-2 text-xs font-medium text-muted transition hover:bg-surface-2 hover:text-ink"
                >
                  Cancel
                </Link>
              </div>
            </div>

            <div className="rounded-2xl border border-line bg-bg/60 p-4 text-[11px] text-muted">
              <div className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
                <p>
                  <strong className="text-ink">SoD &amp; PSAK 202 Guard:</strong> The sales order creator cannot dispatch a DO for the same order. Dispatch automatically deducts Moving Average stock, records a <code className="font-mono">SALES_DO</code> ledger entry, and posts the COGS journal (5101 → 1130).
                </p>
              </div>
            </div>
          </aside>
        </form>
      )}
    </div>
  );
}

export default function CreateDeliveryOrderPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "inventory", subKey: "inventory-movements" }}
      requirePermissions={["inventory.dispatch_outbound"]}
      requireOperationalMutation
    >
      <Suspense
        fallback={
          <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
            Loading Delivery Order form...
          </div>
        }
      >
        <CreateDeliveryOrderContent />
      </Suspense>
    </ErpRouteGuard>
  );
}
