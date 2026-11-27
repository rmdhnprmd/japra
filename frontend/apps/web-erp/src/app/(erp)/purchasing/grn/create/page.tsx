"use client";

import type { PurchaseOrderDto } from "@japra/api-contract";
import { ArrowLeft, Building2, ClipboardCheck, PackageCheck, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState, type FormEvent } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { formatIdr } from "@/lib/workspace/formatters";
import { fetchPurchaseOrders, recordGrn } from "@/lib/workspace/workspaceClient";

function CreateGrnContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialPoId = searchParams.get("po_id") ?? "";

  const { selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;

  const branchParam = selectedScope === "ALL" ? undefined : selectedScope;

  const [receivableOrders, setReceivableOrders] = useState<PurchaseOrderDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [selectedPoId, setSelectedPoId] = useState("");
  const [deliveryNo, setDeliveryNo] = useState("");
  const [notes, setNotes] = useState("");
  const [goodQtyMap, setGoodQtyMap] = useState<Record<string, string>>({});
  const [damagedQtyMap, setDamagedQtyMap] = useState<Record<string, string>>({});
  const [lineNotesMap, setLineNotesMap] = useState<Record<string, string>>({});

  function applyPoLineDefaults(po: PurchaseOrderDto | undefined) {
    if (!po) {
      setGoodQtyMap({});
      setDamagedQtyMap({});
      setLineNotesMap({});
      return;
    }
    const good: Record<string, string> = {};
    const damaged: Record<string, string> = {};
    const lNotes: Record<string, string> = {};
    po.lines.forEach((line) => {
      good[line.id] = String(line.remaining_qty);
      damaged[line.id] = "0";
      lNotes[line.id] = "";
    });
    setGoodQtyMap(good);
    setDamagedQtyMap(damaged);
    setLineNotesMap(lNotes);
  }

  useEffect(() => {
    let active = true;
    fetchPurchaseOrders({ branch_id: branchParam, receivable_only: "true" }).then((poRes) => {
      if (!active) return;
      if (poRes.ok && poRes.data) {
        const list = poRes.data.data;
        setReceivableOrders(list);
        if (initialPoId) {
          const matched = list.find((po) => po.id === initialPoId);
          if (matched) {
            setSelectedPoId(matched.id);
            applyPoLineDefaults(matched);
          }
        }
      } else {
        handleApiError(poRes.data, "Failed to load receivable purchase orders.");
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [branchParam, handleApiError, initialPoId]);

  const selectedPo = useMemo(
    () => receivableOrders.find((po) => po.id === selectedPoId) ?? null,
    [receivableOrders, selectedPoId],
  );

  function handleSelectPo(poId: string) {
    setSelectedPoId(poId);
    applyPoLineDefaults(receivableOrders.find((item) => item.id === poId));
  }

  function handleFillRemaining() {
    applyPoLineDefaults(selectedPo ?? undefined);
  }

  function handleClearQty() {
    if (!selectedPo) return;
    const zeroMap: Record<string, string> = {};
    selectedPo.lines.forEach((line) => {
      zeroMap[line.id] = "0";
    });
    setGoodQtyMap(zeroMap);
    setDamagedQtyMap({ ...zeroMap });
  }

  const summary = useMemo(() => {
    if (!selectedPo) {
      return { totalGood: 0, totalDamaged: 0, estimatedValue: 0, hasOverReceive: false };
    }
    return selectedPo.lines.reduce(
      (acc, line) => {
        const good = Math.max(0, Number(goodQtyMap[line.id] ?? 0) || 0);
        const damaged = Math.max(0, Number(damagedQtyMap[line.id] ?? 0) || 0);
        const over = good > line.remaining_qty + 1e-6;
        return {
          totalGood: acc.totalGood + good,
          totalDamaged: acc.totalDamaged + damaged,
          estimatedValue: acc.estimatedValue + good * line.unit_price,
          hasOverReceive: acc.hasOverReceive || over,
        };
      },
      { totalGood: 0, totalDamaged: 0, estimatedValue: 0, hasOverReceive: false },
    );
  }, [selectedPo, goodQtyMap, damagedQtyMap]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    if (!selectedPo) {
      feedback.setErrorMessage("Select an approved or partially received purchase order first.");
      return;
    }

    if (summary.totalGood + summary.totalDamaged <= 0) {
      feedback.setErrorMessage("Enter a received quantity (Good Qty or Damaged/RTV) for at least one line.");
      return;
    }

    if (summary.hasOverReceive) {
      feedback.setErrorMessage("Accepted Good Qty must stay within the remaining open PO quantity.");
      return;
    }

    setSubmitting(true);
    const res = await recordGrn({
      branch_id: selectedPo.branch_id || branchParam,
      purchase_order_id: selectedPo.id,
      vendor_delivery_no: deliveryNo.trim() || undefined,
      notes: notes.trim() || undefined,
      lines: selectedPo.lines.map((line) => ({
        purchase_order_line_id: line.id,
        received_qty: Number(goodQtyMap[line.id] ?? 0) || 0,
        damaged_qty: Number(damagedQtyMap[line.id] ?? 0) || 0,
        notes: lineNotesMap[line.id]?.trim() || undefined,
      })),
    });
    setSubmitting(false);

    if (!res.ok || !res.data?.data) {
      feedback.handleApiError(res.data, "Failed to record the Goods Received Note (GRN).");
      return;
    }

    const createdGrn = res.data.data;
    router.push(`/purchasing/grn?created=${encodeURIComponent(createdGrn.grn_number)}`);
  }

  return (
    <div className="space-y-5">
      <ErpPageHeader
        eyebrow="Purchasing · Warehouse Receiving"
        title="Record Goods Received (GRN)"
        description="Record physical goods received against approved or partially received purchase orders with anti-self-GRN SoD protection."
        actions={
          <Link
            href="/purchasing/grn"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3.5 text-xs font-medium text-ink transition hover:border-accent hover:bg-surface-2"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            <span>Back to GRNs</span>
          </Link>
        }
      />

      <PurchasingSubNav />

      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {loading ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
          Loading receivable purchase orders...
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="grid gap-5 lg:grid-cols-12 lg:items-start">
          <div className="space-y-5 lg:col-span-8">
            <section className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex items-center gap-2 border-b border-line pb-3">
                <Building2 className="size-4 text-accent" aria-hidden />
                <div>
                  <h2 className="text-sm font-semibold text-ink">Purchase Order &amp; Delivery Note</h2>
                  <p className="text-[11px] text-muted">
                    Select an approved PO, enter the vendor delivery note number, and add warehouse notes.
                  </p>
                </div>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="grn-purchase-order-id" className="block text-xs font-medium text-ink">
                    Approved Purchase Order *
                  </label>
                  <select
                    id="grn-purchase-order-id"
                    name="purchase_order_id"
                    required
                    value={selectedPoId}
                    onChange={(e) => handleSelectPo(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                  >
                    <option value="">Select approved PO...</option>
                    {receivableOrders.map((po) => (
                      <option key={po.id} value={po.id}>
                        {po.po_number} — {po.supplier_name ?? "Supplier"} ({po.branch_name ?? "Branch"} · {po.status})
                      </option>
                    ))}
                  </select>
                  {receivableOrders.length === 0 ? (
                    <p className="mt-1.5 text-[11px] text-warning-ink">
                      No approved or partially received purchase orders found.{" "}
                      <Link href="/purchasing/orders" className="font-medium text-accent hover:underline">
                        View Purchase Orders →
                      </Link>
                    </p>
                  ) : null}
                </div>

                <div>
                  <p id="grn-branch-display-label" className="block text-xs font-medium text-ink">
                    Receiving Branch
                  </p>
                  <div
                    id="grn-branch-display"
                    aria-labelledby="grn-branch-display-label"
                    className="mt-1.5 flex min-h-9 items-center rounded-lg border border-line bg-bg/70 px-3 py-2 text-xs font-medium text-ink"
                  >
                    {selectedPo
                      ? `${selectedPo.branch_code ? `${selectedPo.branch_code} — ` : ""}${selectedPo.branch_name ?? selectedPo.branch_id}`
                      : "Matches the selected PO's branch"}
                  </div>
                </div>

                <div>
                  <label htmlFor="grn-vendor-delivery-no" className="block text-xs font-medium text-ink">
                    Vendor Delivery Note No.
                  </label>
                  <input
                    id="grn-vendor-delivery-no"
                    name="vendor_delivery_no"
                    placeholder="e.g., DN-2026-0041"
                    value={deliveryNo}
                    onChange={(e) => setDeliveryNo(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="grn-notes" className="block text-xs font-medium text-ink">
                    Warehouse Receiving Notes
                  </label>
                  <textarea
                    id="grn-notes"
                    name="notes"
                    rows={2}
                    maxLength={500}
                    placeholder="Delivery condition notes, carrier plate number, or partial receipt remarks..."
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
                      Item Inspection {selectedPo ? `(${selectedPo.lines.length} SKU)` : ""}
                    </h2>
                    <p className="text-[11px] text-muted">
                      Enter accepted Good Qty (updates stock &amp; PO receipt) and Damaged/RTV Qty (returned to vendor; stays open for replacement).
                    </p>
                  </div>
                </div>
                {selectedPo ? (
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

              {!selectedPo ? (
                <div className="mt-4 rounded-xl border border-line bg-bg/60 p-6 text-center text-xs text-muted">
                  Select a purchase order above to view items to receive.
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {selectedPo.lines.map((line, index) => {
                    const good = Math.max(0, Number(goodQtyMap[line.id] ?? 0) || 0);
                    const isOver = good > line.remaining_qty + 1e-6;

                    return (
                      <div
                        key={line.id}
                        className={`rounded-xl border p-3.5 transition ${
                          isOver ? "border-red-500/60 bg-red-500/5" : "border-line bg-bg/60"
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-xs font-medium text-ink">
                              <span className="mr-1.5 font-mono text-[11px] text-accent">#{index + 1}</span>
                              <span className="font-mono text-accent">{line.sku}</span> {line.product_name}
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] text-muted">
                              Ordered: {line.ordered_qty} {line.uom_name} · Accepted: {line.received_qty}
                              {(line.damaged_qty ?? 0) > 0 ? ` · Damaged/RTV: ${line.damaged_qty}` : ""} ·{" "}
                              <span className="font-semibold text-ink">
                                Remaining: {line.remaining_qty} {line.uom_name}
                              </span>
                            </p>
                          </div>
                          <span className="font-mono text-[11px] text-muted">
                            Unit Cost: {formatIdr(line.unit_price)}
                          </span>
                        </div>

                        <div className="mt-3 grid gap-3 sm:grid-cols-12">
                          <div className="sm:col-span-3">
                            <label
                              htmlFor={`grn-good-${line.id}`}
                              className="block text-[11px] font-medium text-muted"
                            >
                              Good Qty ({line.uom_name})
                            </label>
                            <input
                              id={`grn-good-${line.id}`}
                              name={`received_qty_${line.id}`}
                              type="number"
                              min="0"
                              step="0.01"
                              value={goodQtyMap[line.id] ?? "0"}
                              onChange={(e) =>
                                setGoodQtyMap((prev) => ({ ...prev, [line.id]: e.target.value }))
                              }
                              className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-2.5 py-1.5 font-mono text-xs text-ink"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label
                              htmlFor={`grn-damaged-${line.id}`}
                              className="block text-[11px] font-medium text-muted"
                            >
                              Damaged / RTV
                            </label>
                            <input
                              id={`grn-damaged-${line.id}`}
                              name={`damaged_qty_${line.id}`}
                              type="number"
                              min="0"
                              step="0.01"
                              value={damagedQtyMap[line.id] ?? "0"}
                              onChange={(e) =>
                                setDamagedQtyMap((prev) => ({ ...prev, [line.id]: e.target.value }))
                              }
                              className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-2.5 py-1.5 font-mono text-xs text-ink"
                            />
                          </div>
                          <div className="sm:col-span-6">
                            <label
                              htmlFor={`grn-line-notes-${line.id}`}
                              className="block text-[11px] font-medium text-muted"
                            >
                              Line Notes (optional)
                            </label>
                            <input
                              id={`grn-line-notes-${line.id}`}
                              name={`line_notes_${line.id}`}
                              maxLength={300}
                              placeholder="Reason for discrepancy or damage..."
                              value={lineNotesMap[line.id] ?? ""}
                              onChange={(e) =>
                                setLineNotesMap((prev) => ({ ...prev, [line.id]: e.target.value }))
                              }
                              className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-2.5 py-1.5 text-xs text-ink"
                            />
                          </div>
                        </div>

                        {isOver ? (
                          <p className="mt-2 text-[11px] font-medium text-red-600 dark:text-red-400">
                            Accepted Good Qty ({good}) exceeds the remaining open quantity ({line.remaining_qty}).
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
                <h2 className="text-sm font-semibold text-ink">Receiving Summary</h2>
              </div>

              <dl className="mt-4 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-muted">Purchase Order</dt>
                  <dd className="text-right font-mono font-medium text-ink">
                    {selectedPo ? selectedPo.po_number : "Not selected"}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-muted">Supplier</dt>
                  <dd className="text-right font-medium text-ink">
                    {selectedPo?.supplier_name ?? "—"}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-muted">Branch</dt>
                  <dd className="text-right font-medium text-ink">
                    {selectedPo?.branch_name ?? "—"}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-muted">Total Good Qty</dt>
                  <dd className="text-right font-mono font-semibold text-ink">
                    {summary.totalGood}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-muted">Damaged / RTV Qty</dt>
                  <dd className="text-right font-mono text-ink">
                    {summary.totalDamaged}
                  </dd>
                </div>
              </dl>

              <div className="mt-4 border-t border-line pt-4 font-mono text-xs">
                <div className="flex items-center justify-between text-sm font-semibold text-ink">
                  <span>Est. Intake Value</span>
                  <span>{formatIdr(summary.estimatedValue)}</span>
                </div>
              </div>

              <div className="mt-5 space-y-2.5">
                <button
                  type="submit"
                  disabled={submitting || !selectedPo || summary.hasOverReceive}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold text-accent-ink transition hover:opacity-90 disabled:opacity-50"
                >
                  <PackageCheck className="size-3.5" aria-hidden />
                  <span>{submitting ? "Posting GRN..." : "Post GRN & Update Stock"}</span>
                </button>

                <Link
                  href="/purchasing/grn"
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
                  <strong className="text-ink">SoD &amp; PSAK 202 Guard:</strong> The PO creator cannot record a GRN for the same order (anti-self-GRN). Posting a GRN automatically updates Moving Average stock and posts the GRN Clearing GL journal.
                </p>
              </div>
            </div>
          </aside>
        </form>
      )}
    </div>
  );
}

export default function CreatePurchasingGrnPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-grn" }}
      requirePermissions={["purchasing.receive_grn", "inventory.receive_stock"]}
    >
      <Suspense
        fallback={
          <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
            Loading GRN Form...
          </div>
        }
      >
        <CreateGrnContent />
      </Suspense>
    </ErpRouteGuard>
  );
}
