"use client";

import type { ProductDto, SupplierDto } from "@japra/api-contract";
import { ArrowLeft, Building2, FileCheck2, Save, Send, Truck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import {
  calculateDraftPoTotals,
  createEmptyDraftPoLine,
  PurchaseOrderLineItemsEditor,
  serializeDraftPoLines,
  type DraftPoLineState,
} from "@/components/erp/purchasing/PurchaseOrderLineItemsEditor";
import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { formatIdr } from "@/lib/workspace/formatters";
import {
  createPurchaseOrder,
  fetchInventoryProducts,
  fetchSuppliers,
  submitPurchaseOrder,
} from "@/lib/workspace/workspaceClient";

function CreatePurchaseOrderContent() {
  const router = useRouter();
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;

  const activePurchasingBranches = useMemo(() => {
    const units = context?.organization.business_units ?? [];
    return units.flatMap((unit) =>
      unit.branches
        .filter((branch) => branch.status === "ACTIVE" && branch.active_modules.includes("purchasing"))
        .map((branch) => ({ ...branch, unitName: unit.name })),
    );
  }, [context]);

  const [manualBranchId, setManualBranchId] = useState("");
  const effectiveBranchId = useMemo(() => {
    if (selectedScope !== "ALL") return selectedScope;
    if (manualBranchId && activePurchasingBranches.some((b) => b.id === manualBranchId)) {
      return manualBranchId;
    }
    return context?.user.branch_id ?? activePurchasingBranches[0]?.id ?? "";
  }, [selectedScope, manualBranchId, activePurchasingBranches, context?.user.branch_id]);

  const effectiveBranch =
    activePurchasingBranches.find((b) => b.id === effectiveBranchId) ??
    (context?.user.branch?.id === effectiveBranchId ? context.user.branch : null);

  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [loadingMaster, setLoadingMaster] = useState(true);
  const [submittingMode, setSubmittingMode] = useState<"draft" | "submit" | null>(null);

  const [supplierId, setSupplierId] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<DraftPoLineState[]>(() => [
    createEmptyDraftPoLine("line-1"),
  ]);
  const [nextLineKey, setNextLineKey] = useState(2);

  const submitModeRef = useRef<"draft" | "submit">("draft");

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchSuppliers(),
      fetchInventoryProducts({ branch_id: effectiveBranchId || undefined }),
    ]).then(([supRes, prodRes]) => {
      if (!active) return;
      if (supRes.ok && supRes.data) setSuppliers(supRes.data.data);
      else handleApiError(supRes.data, "Failed to load suppliers.");
      if (prodRes.ok && prodRes.data) setProducts(prodRes.data.data);
      else handleApiError(prodRes.data, "Failed to load product catalog.");
      setLoadingMaster(false);
    });
    return () => {
      active = false;
    };
  }, [effectiveBranchId, handleApiError]);

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.id === supplierId) ?? null,
    [suppliers, supplierId],
  );

  const totals = calculateDraftPoTotals(lines);
  const selectedItemCount = lines.filter((l) => Boolean(l.product_id)).length;
  const submitting = submittingMode !== null;

  function addLine() {
    setLines((prev) => [
      ...prev,
      createEmptyDraftPoLine(`line-${nextLineKey}`, products, false, effectiveBranchId),
    ]);
    setNextLineKey((n) => n + 1);
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    if (!effectiveBranchId) {
      feedback.setErrorMessage("Select a target branch before creating a purchase order.");
      return;
    }
    if (!supplierId) {
      feedback.setErrorMessage("Select a supplier first.");
      return;
    }
    if (lines.length === 0 || lines.some((l) => !l.product_id)) {
      feedback.setErrorMessage("Select a SKU on every line item.");
      return;
    }

    const mode = submitModeRef.current;
    setSubmittingMode(mode);

    const createRes = await createPurchaseOrder({
      branch_id: effectiveBranchId,
      supplier_id: supplierId,
      expected_delivery_date: deliveryDate || undefined,
      notes: notes.trim() || undefined,
      lines: serializeDraftPoLines(lines),
    });

    if (!createRes.ok || !createRes.data?.data) {
      setSubmittingMode(null);
      feedback.handleApiError(createRes.data, "Failed to create draft purchase order.");
      return;
    }

    const createdPo = createRes.data.data;

    if (mode === "submit") {
      const submitRes = await submitPurchaseOrder(createdPo.id);
      setSubmittingMode(null);
      if (!submitRes.ok) {
        router.push(
          `/purchasing/orders?created=${encodeURIComponent(createdPo.po_number)}&mode=submit_failed`,
        );
        return;
      }
      router.push(
        `/purchasing/orders?created=${encodeURIComponent(createdPo.po_number)}&mode=submitted`,
      );
      return;
    }

    setSubmittingMode(null);
    router.push(`/purchasing/orders?created=${encodeURIComponent(createdPo.po_number)}&mode=draft`);
  }

  return (
    <div className="space-y-5">
      <ErpPageHeader
        eyebrow="Purchasing · Commercial Procurement"
        title="Create Purchase Order"
        description="Create a multi-item purchase order with target branch, supplier, delivery date, unit prices, and estimated PPN."
        actions={
          <Link
            href="/purchasing/orders"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3.5 text-xs font-medium text-ink transition hover:border-accent hover:bg-surface-2"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            <span>Back to Purchase Orders</span>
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

      {loadingMaster ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
          Loading suppliers and SKU catalog...
        </div>
      ) : (
        <form onSubmit={handleCreate} className="grid gap-5 lg:grid-cols-12 lg:items-start">
          <div className="space-y-5 lg:col-span-8">
            <section className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex items-center gap-2 border-b border-line pb-3">
                <Building2 className="size-4 text-accent" aria-hidden />
                <div>
                  <h2 className="text-sm font-semibold text-ink">Supplier &amp; Delivery Details</h2>
                  <p className="text-[11px] text-muted">
                    Select the receiving branch, supplier, expected delivery date, and PO notes.
                  </p>
                </div>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  {selectedScope === "ALL" ? (
                    <>
                      <label htmlFor="create-po-branch" className="block text-xs font-medium text-ink">
                        Target Branch *
                      </label>
                      <select
                        id="create-po-branch"
                        name="branch_id"
                        required
                        value={effectiveBranchId}
                        onChange={(e) => setManualBranchId(e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                      >
                        <option value="">Select target branch...</option>
                        {activePurchasingBranches.map((branch) => (
                          <option key={branch.id} value={branch.id}>
                            {branch.code} — {branch.name}
                          </option>
                        ))}
                      </select>
                    </>
                  ) : (
                    <>
                      <p id="create-po-branch-label" className="block text-xs font-medium text-ink">
                        Target Branch *
                      </p>
                      <div
                        id="create-po-branch"
                        aria-labelledby="create-po-branch-label"
                        className="mt-1.5 flex min-h-9 items-center rounded-lg border border-line bg-bg/70 px-3 py-2 text-xs font-medium text-ink"
                      >
                        {effectiveBranch
                          ? `${effectiveBranch.code} — ${effectiveBranch.name}`
                          : "Active Branch Scope"}
                      </div>
                    </>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="create-po-delivery-date"
                    className="block text-xs font-medium text-ink"
                  >
                    Expected Delivery Date
                  </label>
                  <input
                    id="create-po-delivery-date"
                    name="expected_delivery_date"
                    type="date"
                    value={deliveryDate}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                  />
                </div>

                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="create-po-supplier"
                      className="block text-xs font-medium text-ink"
                    >
                      Supplier *
                    </label>
                    <Link
                      href="/purchasing/suppliers"
                      className="text-[11px] font-medium text-accent hover:underline"
                    >
                      Manage Vendors →
                    </Link>
                  </div>
                  <select
                    id="create-po-supplier"
                    name="supplier_id"
                    required
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                  >
                    <option value="">Select supplier...</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                  {suppliers.length === 0 ? (
                    <p className="mt-1.5 text-[11px] text-warning-ink">
                      No suppliers registered yet. Add a supplier in the Suppliers menu first.
                    </p>
                  ) : null}
                </div>

                {selectedSupplier ? (
                  <div className="sm:col-span-2 rounded-xl border border-line bg-bg/60 p-3 text-[11px]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-ink">
                        {selectedSupplier.code} — {selectedSupplier.name}
                      </span>
                      <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 font-mono text-[10px] text-ink">
                        Terms: NET {selectedSupplier.payment_terms_days} days
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-muted">
                      <span>Email: {selectedSupplier.contact_email ?? "Not set"}</span>
                      <span>WhatsApp / Phone: {selectedSupplier.phone_number ?? "Not set"}</span>
                      {selectedSupplier.tax_id_npwp ? (
                        <span>NPWP: {selectedSupplier.tax_id_npwp}</span>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                <div className="sm:col-span-2">
                  <label htmlFor="create-po-notes" className="block text-xs font-medium text-ink">
                    Notes / Delivery Instructions
                  </label>
                  <textarea
                    id="create-po-notes"
                    name="notes"
                    rows={2}
                    maxLength={500}
                    placeholder="e.g., Deliver to the rear warehouse before 3:00 PM; include the Tax Invoice (Faktur Pajak)."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                  />
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-line bg-surface p-5">
              {products.length === 0 ? (
                <div className="rounded-xl border border-line bg-bg/60 p-4 text-xs text-muted">
                  No active product SKUs in this branch.{" "}
                  <Link href="/inventory/products/create" className="font-medium text-accent hover:underline">
                    Add SKU in Inventory →
                  </Link>
                </div>
              ) : (
                <PurchaseOrderLineItemsEditor
                  lines={lines}
                  products={products}
                  branchId={effectiveBranchId}
                  submitting={submitting}
                  idPrefix="create-po"
                  showLineNotes
                  onAddLine={addLine}
                  onChangeLines={setLines}
                />
              )}
            </section>
          </div>

          <aside className="space-y-4 lg:col-span-4 lg:sticky lg:top-6">
            <div className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex items-center gap-2 border-b border-line pb-3">
                <FileCheck2 className="size-4 text-accent" aria-hidden />
                <h2 className="text-sm font-semibold text-ink">Order Summary</h2>
              </div>

              <dl className="mt-4 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-muted">Branch</dt>
                  <dd className="text-right font-medium text-ink">
                    {effectiveBranch ? effectiveBranch.name : "—"}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-muted">Supplier</dt>
                  <dd className="text-right font-medium text-ink">
                    {selectedSupplier ? selectedSupplier.name : "Not selected"}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-muted">Items</dt>
                  <dd className="text-right font-mono text-ink">
                    {selectedItemCount} SKU · {totals.totalQty} {totals.totalQty === 1 ? "unit" : "units"}
                  </dd>
                </div>
              </dl>

              <div className="mt-4 space-y-2 border-t border-line pt-4 font-mono text-xs">
                <div className="flex items-center justify-between text-muted">
                  <span>Subtotal</span>
                  <span>{formatIdr(totals.subtotal)}</span>
                </div>
                <div className="flex items-center justify-between text-muted">
                  <span>Est. Tax (PPN)</span>
                  <span>{formatIdr(totals.tax)}</span>
                </div>
                <div className="flex items-center justify-between border-t border-line pt-2.5 text-sm font-semibold text-ink">
                  <span>Grand Total</span>
                  <span>{formatIdr(totals.total)}</span>
                </div>
              </div>

              {context?.user.requires_signature ? (
                <div className="mt-4 rounded-xl border border-line bg-bg/60 p-3 text-[11px]">
                  {context.user.has_signature && context.user.signature_data_url ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-ink">PO Creator Signature</span>
                        <span className="rounded-full bg-tint-mint px-2 py-0.5 font-mono text-[9.5px] font-medium text-[var(--tint-ink-mint)]">
                          Auto-Attached
                        </span>
                      </div>
                      <div className="flex h-14 items-center justify-center rounded-lg border border-line bg-white p-1.5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={context.user.signature_data_url}
                          alt="Your signature"
                          className="max-h-11 max-w-full object-contain"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <p className="font-medium text-warning-ink">Digital signature not set</p>
                      <p className="text-muted">
                        Set up your signature in Settings to attach it automatically to draft and submitted POs.
                      </p>
                      <Link
                        href="/profile/security?tab=signature"
                        className="inline-block font-medium text-accent hover:underline"
                      >
                        Set Up Signature in Settings →
                      </Link>
                    </div>
                  )}
                </div>
              ) : null}

              <div className="mt-5 space-y-2.5">
                <button
                  type="submit"
                  disabled={submitting || products.length === 0 || suppliers.length === 0}
                  onClick={() => {
                    submitModeRef.current = "submit";
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold text-accent-ink transition hover:opacity-90 disabled:opacity-50"
                >
                  <Send className="size-3.5" aria-hidden />
                  <span>
                    {submittingMode === "submit"
                      ? "Creating & Submitting..."
                      : "Save & Submit for Approval"}
                  </span>
                </button>

                <button
                  type="submit"
                  disabled={submitting || products.length === 0 || suppliers.length === 0}
                  onClick={() => {
                    submitModeRef.current = "draft";
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-line-strong bg-bg px-4 py-2.5 text-xs font-semibold text-ink transition hover:border-accent hover:bg-surface-2 disabled:opacity-50"
                >
                  <Save className="size-3.5 text-muted" aria-hidden />
                  <span>{submittingMode === "draft" ? "Saving Draft..." : "Save as Draft"}</span>
                </button>

                <Link
                  href="/purchasing/orders"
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
                  <strong className="text-ink">Purchasing Flow:</strong> Draft POs can still be edited
                  or cancelled. Once{" "}
                  <span className="font-mono text-ink">APPROVED</span> in the Approval Inbox, you can
                  print the official PDF, send it to the supplier via email or WhatsApp, and record
                  goods receipt (GRN).
                </p>
              </div>
            </div>
          </aside>
        </form>
      )}
    </div>
  );
}

export default function CreatePurchaseOrderPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-orders" }}
      requirePermissions={["purchasing.create_po"]}
    >
      <CreatePurchaseOrderContent />
    </ErpRouteGuard>
  );
}
