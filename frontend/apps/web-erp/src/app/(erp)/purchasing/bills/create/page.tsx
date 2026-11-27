"use client";

import type { PurchaseOrderDto, SupplierDto } from "@japra/api-contract";
import {
  ArrowLeft,
  Building2,
  FileCheck2,
  FileText,
  Save,
  Send,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";
import { isPurchaseOrderApproved } from "@/components/erp/purchasing/purchaseOrderShareUtils";
import {
  buildDraftBillLinesFromPo,
  calculateDraftBillTotals,
  createEmptyBillLine,
  serializeDraftBillLines,
  SupplierBillLineItemsEditor,
  type DraftBillLineState,
} from "@/components/erp/purchasing/SupplierBillLineItemsEditor";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { formatIdr } from "@/lib/workspace/formatters";
import {
  createSupplierBill,
  fetchPurchaseOrders,
  fetchSuppliers,
  submitSupplierBill,
} from "@/lib/workspace/workspaceClient";

function defaultDueDate(days = 30): string {
  return new Date(Date.now() + Math.max(0, days) * 86400000).toISOString().slice(0, 10);
}

function CreateSupplierBillContent() {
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
  const [orders, setOrders] = useState<PurchaseOrderDto[]>([]);
  const [loadingMaster, setLoadingMaster] = useState(true);
  const [submittingMode, setSubmittingMode] = useState<"draft" | "submit" | null>(null);

  const [supplierId, setSupplierId] = useState("");
  const [poId, setPoId] = useState("");
  const [vendorInvoiceNo, setVendorInvoiceNo] = useState("");
  const [taxInvoiceNo, setTaxInvoiceNo] = useState("");
  const [dueDate, setDueDate] = useState(() => defaultDueDate(30));
  const [dueDateTouched, setDueDateTouched] = useState(false);
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<DraftBillLineState[]>(() => [createEmptyBillLine("bill-line-1")]);
  const [nextLineKey, setNextLineKey] = useState(2);

  const submitModeRef = useRef<"draft" | "submit">("draft");

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchSuppliers(),
      fetchPurchaseOrders({ branch_id: effectiveBranchId || undefined }),
    ]).then(([supRes, poRes]) => {
      if (!active) return;
      if (supRes.ok && supRes.data) setSuppliers(supRes.data.data);
      else handleApiError(supRes.data, "Failed to load suppliers.");
      if (poRes.ok && poRes.data) setOrders(poRes.data.data);
      else handleApiError(poRes.data, "Failed to load purchase orders.");
      setLoadingMaster(false);
    });
    return () => {
      active = false;
    };
  }, [effectiveBranchId, handleApiError]);

  const linkableOrders = useMemo(
    () => orders.filter((po) => isPurchaseOrderApproved(po.status)),
    [orders],
  );

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.id === supplierId) ?? null,
    [suppliers, supplierId],
  );

  const selectedPo = useMemo(
    () => linkableOrders.find((po) => po.id === poId) ?? null,
    [linkableOrders, poId],
  );

  function handleSupplierChange(nextSupplierId: string) {
    setSupplierId(nextSupplierId);
    if (!dueDateTouched) {
      const sup = suppliers.find((s) => s.id === nextSupplierId);
      if (sup) {
        setDueDate(defaultDueDate(sup.payment_terms_days));
      }
    }
  }

  function applyPoLines(po: PurchaseOrderDto) {
    if (po.lines.length === 0) return;
    const { lines: mapped, nextKey } = buildDraftBillLinesFromPo(po, nextLineKey);
    setLines(mapped);
    setNextLineKey(nextKey);
  }

  function handlePoChange(nextPoId: string) {
    setPoId(nextPoId);
    const po = linkableOrders.find((item) => item.id === nextPoId);
    if (!po) return;

    if (po.supplier_id) {
      handleSupplierChange(po.supplier_id);
    }

    const isUntouchedSingleLine =
      lines.length === 1 && !lines[0].description.trim() && Number(lines[0].unit_price) === 0;
    if (isUntouchedSingleLine && po.lines.length > 0) {
      applyPoLines(po);
    }
  }

  function addLine() {
    setLines((prev) => [...prev, createEmptyBillLine(`bill-line-${nextLineKey}`)]);
    setNextLineKey((n) => n + 1);
  }

  const totals = useMemo(() => calculateDraftBillTotals(lines), [lines]);

  const submitting = submittingMode !== null;

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    if (!effectiveBranchId) {
      feedback.setErrorMessage("Select a target branch before creating a supplier bill.");
      return;
    }
    if (!supplierId) {
      feedback.setErrorMessage("Select a supplier first.");
      return;
    }
    if (!dueDate) {
      feedback.setErrorMessage("Specify a due date.");
      return;
    }
    if (lines.length === 0 || lines.some((l) => !l.description.trim() || (Number(l.qty) || 0) <= 0)) {
      feedback.setErrorMessage("Enter a description and quantity greater than 0 on every bill line.");
      return;
    }

    const mode = submitModeRef.current;
    setSubmittingMode(mode);

    const createRes = await createSupplierBill({
      branch_id: effectiveBranchId,
      supplier_id: supplierId,
      purchase_order_id: poId || undefined,
      vendor_invoice_no: vendorInvoiceNo.trim() || undefined,
      tax_invoice_no: taxInvoiceNo.trim() || undefined,
      due_date: dueDate,
      notes: notes.trim() || undefined,
      lines: serializeDraftBillLines(lines),
    });

    if (!createRes.ok || !createRes.data?.data) {
      setSubmittingMode(null);
      feedback.handleApiError(createRes.data, "Failed to create draft supplier bill.");
      return;
    }

    const createdBill = createRes.data.data;

    if (mode === "submit") {
      const submitRes = await submitSupplierBill(createdBill.id);
      setSubmittingMode(null);
      if (!submitRes.ok) {
        router.push(
          `/purchasing/bills?created=${encodeURIComponent(createdBill.bill_number)}&mode=submit_failed`,
        );
        return;
      }
      router.push(
        `/purchasing/bills?created=${encodeURIComponent(createdBill.bill_number)}&mode=submitted`,
      );
      return;
    }

    setSubmittingMode(null);
    router.push(`/purchasing/bills?created=${encodeURIComponent(createdBill.bill_number)}&mode=draft`);
  }

  return (
    <div className="space-y-5">
      <ErpPageHeader
        eyebrow="Purchasing · AP Handoff"
        title="Create Supplier Bill"
        description="Record multi-item vendor bills with Tax Invoice (Faktur Pajak) numbers and PO references for Finance 3-way match verification."
        actions={
          <Link
            href="/purchasing/bills"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3.5 text-xs font-medium text-ink transition hover:border-accent hover:bg-surface-2"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            <span>Back to Supplier Bills</span>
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
          Loading suppliers and purchase orders...
        </div>
      ) : (
        <form onSubmit={handleCreate} className="grid gap-5 lg:grid-cols-12 lg:items-start">
          <div className="space-y-5 lg:col-span-8">
            <section className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex items-center gap-2 border-b border-line pb-3">
                <Building2 className="size-4 text-accent" aria-hidden />
                <div>
                  <h2 className="text-sm font-semibold text-ink">Vendor &amp; Invoice Metadata</h2>
                  <p className="text-[11px] text-muted">
                    Specify the branch, supplier, optional PO reference, vendor invoice number, Tax Invoice (Faktur Pajak) number, and due date.
                  </p>
                </div>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  {selectedScope === "ALL" ? (
                    <>
                      <label htmlFor="bill-branch" className="block text-xs font-medium text-ink">
                        Target Branch *
                      </label>
                      <select
                        id="bill-branch"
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
                      <p id="bill-branch-label" className="block text-xs font-medium text-ink">
                        Target Branch *
                      </p>
                      <div
                        id="bill-branch"
                        aria-labelledby="bill-branch-label"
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
                  <label htmlFor="bill-due-date" className="block text-xs font-medium text-ink">
                    Due Date *
                  </label>
                  <input
                    id="bill-due-date"
                    name="due_date"
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => {
                      setDueDateTouched(true);
                      setDueDate(e.target.value);
                    }}
                    className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="bill-supplier-id" className="block text-xs font-medium text-ink">
                      Supplier *
                    </label>
                    <Link
                      href="/purchasing/suppliers/create"
                      className="text-[11px] font-medium text-accent hover:underline"
                    >
                      + Add Supplier
                    </Link>
                  </div>
                  <select
                    id="bill-supplier-id"
                    name="supplier_id"
                    required
                    value={supplierId}
                    onChange={(e) => handleSupplierChange(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                  >
                    <option value="">Select supplier...</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="bill-purchase-order-id"
                      className="block text-xs font-medium text-ink"
                    >
                      Link Purchase Order (Optional)
                    </label>
                    {selectedPo && selectedPo.lines.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => applyPoLines(selectedPo)}
                        className="text-[11px] font-medium text-accent hover:underline"
                      >
                        Copy items from PO
                      </button>
                    ) : null}
                  </div>
                  <select
                    id="bill-purchase-order-id"
                    name="purchase_order_id"
                    value={poId}
                    onChange={(e) => handlePoChange(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                  >
                    <option value="">No PO / Non-PO Expense...</option>
                    {linkableOrders.map((po) => (
                      <option key={po.id} value={po.id}>
                        {po.po_number} — {po.supplier_name ?? "Supplier"} ({po.status})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="bill-vendor-invoice-no" className="block text-xs font-medium text-ink">
                    Vendor Invoice No.
                  </label>
                  <input
                    id="bill-vendor-invoice-no"
                    name="vendor_invoice_no"
                    placeholder="e.g., INV/SUP/2026/088"
                    value={vendorInvoiceNo}
                    onChange={(e) => setVendorInvoiceNo(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                  />
                </div>

                <div>
                  <label htmlFor="bill-tax-invoice-no" className="block text-xs font-medium text-ink">
                    Tax Invoice (Faktur Pajak) No. (Optional)
                  </label>
                  <input
                    id="bill-tax-invoice-no"
                    name="tax_invoice_no"
                    placeholder="e.g., 010.005-26.12345678"
                    value={taxInvoiceNo}
                    onChange={(e) => setTaxInvoiceNo(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="bill-notes" className="block text-xs font-medium text-ink">
                    Notes / Verification Remarks
                  </label>
                  <textarea
                    id="bill-notes"
                    name="notes"
                    rows={2}
                    maxLength={500}
                    placeholder="Additional notes for Finance / 3-way match..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                  />
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-line bg-surface p-5">
              <SupplierBillLineItemsEditor
                lines={lines}
                submitting={submitting}
                idPrefix="bill-line"
                onAddLine={addLine}
                onChangeLines={setLines}
              />
            </section>
          </div>

          <aside className="space-y-4 lg:col-span-4 lg:sticky lg:top-6">
            <div className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex items-center gap-2 border-b border-line pb-3">
                <FileCheck2 className="size-4 text-accent" aria-hidden />
                <h2 className="text-sm font-semibold text-ink">Bill Summary</h2>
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
                  <dt className="text-muted">Linked PO</dt>
                  <dd className="text-right font-mono text-ink">
                    {selectedPo ? selectedPo.po_number : "Non-PO"}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-muted">Due Date</dt>
                  <dd className="text-right font-mono text-ink">{dueDate || "—"}</dd>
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

              <div className="mt-5 space-y-2.5">
                <button
                  type="submit"
                  disabled={submitting || suppliers.length === 0}
                  onClick={() => {
                    submitModeRef.current = "submit";
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold text-accent-ink transition hover:opacity-90 disabled:opacity-50"
                >
                  <Send className="size-3.5" aria-hidden />
                  <span>
                    {submittingMode === "submit"
                      ? "Creating & Submitting..."
                      : "Save & Submit for 3-Way Match"}
                  </span>
                </button>

                <button
                  type="submit"
                  disabled={submitting || suppliers.length === 0}
                  onClick={() => {
                    submitModeRef.current = "draft";
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-line-strong bg-bg px-4 py-2.5 text-xs font-semibold text-ink transition hover:border-accent hover:bg-surface-2 disabled:opacity-50"
                >
                  <Save className="size-3.5 text-muted" aria-hidden />
                  <span>{submittingMode === "draft" ? "Saving Draft..." : "Save as Draft"}</span>
                </button>

                <Link
                  href="/purchasing/bills"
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
                  <strong className="text-ink">3-Way Match Handoff:</strong> Once submitted, the bill enters the Finance / Accountant (
                  <span className="inline-flex items-center gap-1 px-0.5 align-text-bottom">
                    <FileText className="size-3" aria-hidden />
                    <span>AP</span>
                  </span>
                  ) queue to match PO, GRN, and invoice details before payment disbursement.
                </p>
              </div>
            </div>
          </aside>
        </form>
      )}
    </div>
  );
}

export default function CreateSupplierBillPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-bills" }}
      requirePermissions={["purchasing.create_po"]}
    >
      <CreateSupplierBillContent />
    </ErpRouteGuard>
  );
}
