"use client";

import type { PurchaseOrderDto, SupplierBillDto, SupplierDto } from "@japra/api-contract";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";
import { SupplierBillCancelModal } from "@/components/erp/purchasing/SupplierBillCancelModal";
import { SupplierBillEditModal } from "@/components/erp/purchasing/SupplierBillEditModal";
import { SupplierBillsTable } from "@/components/erp/purchasing/SupplierBillsTable";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { useOverlayTarget } from "@/components/erp/shared/ErpOverlay";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";
import { ErpTabBar, type ErpButtonTabItem } from "@/components/erp/shared/ErpTabBar";
import { canOperationalMutate } from "@/components/erp/shared/erpPermissions";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import {
  cancelSupplierBill,
  extractApiErrorMessage,
  fetchPurchaseOrders,
  fetchSupplierBills,
  fetchSuppliers,
  submitSupplierBill,
  updateSupplierBill,
  type UpdateSupplierBillPayload,
} from "@/lib/workspace/workspaceClient";

type BillStatusFilter =
  | "ALL"
  | "DRAFT"
  | "PENDING_VERIFICATION"
  | "VERIFIED"
  | "APPROVED"
  | "PARTIALLY_PAID"
  | "PAID"
  | "CANCELLED";

const BILL_STATUS_LABELS: Array<{ key: BillStatusFilter; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "DRAFT", label: "Draft" },
  { key: "PENDING_VERIFICATION", label: "Pending Verification" },
  { key: "VERIFIED", label: "Verified" },
  { key: "APPROVED", label: "Approved" },
  { key: "PARTIALLY_PAID", label: "Partially Paid" },
  { key: "PAID", label: "Paid" },
  { key: "CANCELLED", label: "Cancelled" },
];

function buildRedirectBanner(searchParams: URLSearchParams): {
  kind: "notice" | "error";
  text: string;
} | null {
  const created = searchParams.get("created");
  if (!created) return null;

  const mode = searchParams.get("mode");
  if (mode === "submitted") {
    return {
      kind: "notice",
      text: `Supplier Bill ${created} created and sent to Finance for 3-way match verification.`,
    };
  }
  if (mode === "submit_failed") {
    return {
      kind: "error",
      text: `Draft Supplier Bill ${created} saved, but automatic submission failed. Click Submit for 3-Way Match in the table below.`,
    };
  }
  return {
    kind: "notice",
    text: `Draft Supplier Bill ${created} created.`,
  };
}

function PurchasingBillsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const [redirectBanner, setRedirectBanner] = useState(() => buildRedirectBanner(searchParams));
  const editTarget = useOverlayTarget<SupplierBillDto>();
  const cancelTarget = useOverlayTarget<SupplierBillDto>();
  const [bills, setBills] = useState<SupplierBillDto[]>([]);
  const [statusFilter, setStatusFilter] = useState<BillStatusFilter>("ALL");
  const [search, setSearch] = useState("");
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [orders, setOrders] = useState<PurchaseOrderDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const { handleApiError } = feedback;
  const branchParam = selectedScope === "ALL" ? undefined : selectedScope;
  const canMutate = canOperationalMutate(context, "purchasing.create_po");

  useEffect(() => {
    if (searchParams.has("created") || searchParams.has("mode")) {
      router.replace("/purchasing/bills", { scroll: false });
    }
  }, [router, searchParams]);

  const loadData = useCallback(async () => {
    const [billRes, supRes, poRes] = await Promise.all([
      fetchSupplierBills(branchParam),
      fetchSuppliers(),
      fetchPurchaseOrders({ branch_id: branchParam }),
    ]);
    if (billRes.ok && billRes.data) setBills(billRes.data.data);
    else handleApiError(billRes.data, "Failed to load Supplier Bills.");
    if (supRes.ok && supRes.data) setSuppliers(supRes.data.data);
    if (poRes.ok && poRes.data) setOrders(poRes.data.data);
    setLoading(false);
  }, [branchParam, handleApiError]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchSupplierBills(branchParam),
      fetchSuppliers(),
      fetchPurchaseOrders({ branch_id: branchParam }),
    ]).then(([billRes, supRes, poRes]) => {
      if (!active) return;
      if (billRes.ok && billRes.data) setBills(billRes.data.data);
      else handleApiError(billRes.data, "Failed to load Supplier Bills.");
      if (supRes.ok && supRes.data) setSuppliers(supRes.data.data);
      if (poRes.ok && poRes.data) setOrders(poRes.data.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [branchParam, handleApiError]);

  function clearAllFeedback() {
    feedback.clearFeedback();
    setRedirectBanner(null);
  }

  async function handleUpdate(
    billId: string,
    payload: UpdateSupplierBillPayload,
  ): Promise<boolean> {
    clearAllFeedback();
    setModalError(null);
    setSubmitting(true);
    const res = await updateSupplierBill(billId, payload);
    setSubmitting(false);
    if (!res.ok) {
      setModalError(extractApiErrorMessage(res.data, "Failed to update draft Supplier Bill."));
      return false;
    }
    editTarget.close();
    feedback.setNotice("Draft Supplier Bill updated.");
    await loadData();
    return true;
  }

  async function handleCancel(billId: string): Promise<boolean> {
    clearAllFeedback();
    setModalError(null);
    setSubmitting(true);
    const res = await cancelSupplierBill(billId);
    setSubmitting(false);
    if (!res.ok) {
      setModalError(extractApiErrorMessage(res.data, "Failed to cancel draft Supplier Bill."));
      return false;
    }
    cancelTarget.close();
    feedback.setNotice("Draft Supplier Bill cancelled.");
    await loadData();
    return true;
  }

  async function handleSubmit(billId: string) {
    clearAllFeedback();
    setSubmitting(true);
    const res = await submitSupplierBill(billId);
    setSubmitting(false);
    if (!res.ok) return feedback.handleApiError(res.data, "Failed to submit bill for verification.");
    feedback.setNotice("Supplier Bill handed off to Finance for 3-Way Match Verification.");
    await loadData();
  }

  const searchedBills = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return bills;
    return bills.filter((bill) => {
      if (bill.bill_number.toLowerCase().includes(query)) return true;
      if ((bill.vendor_invoice_no ?? "").toLowerCase().includes(query)) return true;
      if ((bill.tax_invoice_no ?? "").toLowerCase().includes(query)) return true;
      if ((bill.po_number ?? "").toLowerCase().includes(query)) return true;
      if ((bill.supplier_name ?? "").toLowerCase().includes(query)) return true;
      return bill.lines.some((line) => line.description.toLowerCase().includes(query));
    });
  }, [bills, search]);

  const statusTabs = useMemo<ErpButtonTabItem<BillStatusFilter>[]>(() => {
    const counts = new Map<string, number>();
    for (const bill of searchedBills) {
      counts.set(bill.status, (counts.get(bill.status) ?? 0) + 1);
    }

    return BILL_STATUS_LABELS.map((tab) => ({
      key: tab.key,
      label: tab.label,
      count: tab.key === "ALL" ? searchedBills.length : (counts.get(tab.key) ?? 0),
    }));
  }, [searchedBills]);

  const filteredBills = useMemo(
    () =>
      statusFilter === "ALL"
        ? searchedBills
        : searchedBills.filter((bill) => bill.status === statusFilter),
    [searchedBills, statusFilter],
  );

  const activeErrorMessage =
    feedback.errorMessage ?? (redirectBanner?.kind === "error" ? redirectBanner.text : null);
  const activeNotice =
    feedback.notice ?? (redirectBanner?.kind === "notice" ? redirectBanner.text : null);

  return (
    <div className="space-y-5">
      <ErpPageHeader
        eyebrow="Purchasing · AP Handoff"
        title="Supplier Bills"
        description="Draft vendor invoices with Tax Invoice (Faktur Pajak) metadata and submit to the Accountant 3-way match queue."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <input
              id="bill-search"
              name="bill_search"
              aria-label="Filter supplier bills by bill number, vendor invoice, Tax Invoice, PO, or supplier"
              type="search"
              autoComplete="off"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter Bill / Inv / Tax Invoice / PO..."
              className="min-h-9 w-full rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs text-ink sm:w-72"
            />
            {canMutate ? (
              <Link
                href="/purchasing/bills/create"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:opacity-90"
              >
                <Plus className="size-3.5" aria-hidden />
                <span>Create Supplier Bill</span>
              </Link>
            ) : null}
          </div>
        }
      />
      <PurchasingSubNav />
      <ErpTabBar<BillStatusFilter>
        ariaLabel="Filter Supplier Bills by status"
        activeKey={statusFilter}
        onChange={setStatusFilter}
        items={statusTabs}
      />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={activeErrorMessage}
        notice={activeNotice}
      />
      {loading ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
          Loading Supplier Bills...
        </div>
      ) : (
        <SupplierBillsTable
          bills={filteredBills}
          isFiltered={statusFilter !== "ALL" || Boolean(search.trim())}
          canSubmit={canMutate}
          submitting={submitting}
          onEditBill={(bill) => {
            setModalError(null);
            editTarget.openWith(bill);
          }}
          onCancelBill={(bill) => {
            setModalError(null);
            cancelTarget.openWith(bill);
          }}
          onSubmitBill={handleSubmit}
        />
      )}

      <SupplierBillEditModal
        open={editTarget.open}
        bill={editTarget.target}
        suppliers={suppliers}
        orders={orders}
        submitting={submitting}
        errorMessage={modalError}
        onClose={() => {
          setModalError(null);
          editTarget.close();
        }}
        onExited={editTarget.clear}
        onSubmit={handleUpdate}
      />

      <SupplierBillCancelModal
        open={cancelTarget.open}
        bill={cancelTarget.target}
        submitting={submitting}
        errorMessage={modalError}
        onClose={() => {
          setModalError(null);
          cancelTarget.close();
        }}
        onExited={cancelTarget.clear}
        onConfirm={handleCancel}
      />
    </div>
  );
}

export default function PurchasingBillsPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-bills" }}>
      <Suspense
        fallback={
          <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
            Loading Supplier Bills...
          </div>
        }
      >
        <PurchasingBillsContent />
      </Suspense>
    </ErpRouteGuard>
  );
}
