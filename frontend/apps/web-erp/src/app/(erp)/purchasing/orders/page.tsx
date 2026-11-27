"use client";

import type { ProductDto, PurchaseOrderDto, SupplierDto } from "@japra/api-contract";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { PurchaseOrderCancelModal } from "@/components/erp/purchasing/PurchaseOrderCancelModal";
import { PurchaseOrderEditModal } from "@/components/erp/purchasing/PurchaseOrderEditModal";
import { PurchaseOrderEmailModal } from "@/components/erp/purchasing/PurchaseOrderEmailModal";
import { PurchaseOrderPrintModal } from "@/components/erp/purchasing/PurchaseOrderPrintModal";
import { PurchaseOrderWhatsappModal } from "@/components/erp/purchasing/PurchaseOrderWhatsappModal";
import { PurchaseOrdersTable } from "@/components/erp/purchasing/PurchaseOrdersTable";
import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { useOverlayTarget } from "@/components/erp/shared/ErpOverlay";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";
import { ErpTabBar, type ErpButtonTabItem } from "@/components/erp/shared/ErpTabBar";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import {
  extractApiErrorMessage,
  fetchInventoryProducts,
  fetchPurchaseOrders,
  fetchSuppliers,
  cancelPurchaseOrder,
  createPurchaseOrderWhatsappLink,
  sendPurchaseOrderEmail,
  submitPurchaseOrder,
  updatePurchaseOrder,
  type CreatePurchaseOrderWhatsappLinkPayload,
  type PurchaseOrderWhatsappLinkResult,
  type SendPurchaseOrderEmailPayload,
  type UpdatePurchaseOrderPayload,
} from "@/lib/workspace/workspaceClient";

type PoStatusFilter =
  | "ALL"
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "PARTIALLY_RECEIVED"
  | "FULLY_RECEIVED"
  | "CLOSED"
  | "CANCELLED";

const PO_STATUS_LABELS: Array<{ key: PoStatusFilter; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "DRAFT", label: "Draft" },
  { key: "PENDING_APPROVAL", label: "Pending Approval" },
  { key: "APPROVED", label: "Approved" },
  { key: "PARTIALLY_RECEIVED", label: "Partially Received" },
  { key: "FULLY_RECEIVED", label: "Fully Received" },
  { key: "CLOSED", label: "Closed" },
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
      text: `Purchase Order ${created} created and submitted to the Approval Inbox.`,
    };
  }
  if (mode === "submit_failed") {
    return {
      kind: "error",
      text: `Draft Purchase Order ${created} saved, but automatic submission failed. Click Submit for Approval in the list below.`,
    };
  }
  return {
    kind: "notice",
    text: `Draft Purchase Order ${created} created.`,
  };
}

function PurchasingOrdersContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const [redirectBanner, setRedirectBanner] = useState(() => buildRedirectBanner(searchParams));
  const editTarget = useOverlayTarget<PurchaseOrderDto>();
  const cancelTarget = useOverlayTarget<PurchaseOrderDto>();
  const printTarget = useOverlayTarget<PurchaseOrderDto>();
  const emailTarget = useOverlayTarget<PurchaseOrderDto>();
  const whatsappTarget = useOverlayTarget<PurchaseOrderDto>();
  const [orders, setOrders] = useState<PurchaseOrderDto[]>([]);
  const [statusFilter, setStatusFilter] = useState<PoStatusFilter>("ALL");
  const [search, setSearch] = useState("");
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const { handleApiError } = feedback;
  const branchParam = selectedScope === "ALL" ? undefined : selectedScope;
  const canMutate = Boolean(
    context &&
      (!context.user.is_tenant_admin || context.tenant?.status === "TRIAL") &&
      context.user.permissions.includes("purchasing.create_po"),
  );

  useEffect(() => {
    if (searchParams.has("created") || searchParams.has("mode")) {
      router.replace("/purchasing/orders", { scroll: false });
    }
  }, [router, searchParams]);

  const loadData = useCallback(async () => {
    const [poRes, supRes, prodRes] = await Promise.all([
      fetchPurchaseOrders({ branch_id: branchParam }),
      fetchSuppliers(),
      fetchInventoryProducts({ branch_id: branchParam }),
    ]);
    if (poRes.ok && poRes.data) setOrders(poRes.data.data);
    else handleApiError(poRes.data, "Failed to load Purchase Orders.");
    if (supRes.ok && supRes.data) setSuppliers(supRes.data.data);
    if (prodRes.ok && prodRes.data) setProducts(prodRes.data.data);
    setLoading(false);
  }, [branchParam, handleApiError]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchPurchaseOrders({ branch_id: branchParam }),
      fetchSuppliers(),
      fetchInventoryProducts({ branch_id: branchParam }),
    ]).then(([poRes, supRes, prodRes]) => {
      if (!active) return;
      if (poRes.ok && poRes.data) setOrders(poRes.data.data);
      else handleApiError(poRes.data, "Failed to load Purchase Orders.");
      if (supRes.ok && supRes.data) setSuppliers(supRes.data.data);
      if (prodRes.ok && prodRes.data) setProducts(prodRes.data.data);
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

  async function handleUpdate(poId: string, payload: UpdatePurchaseOrderPayload): Promise<boolean> {
    clearAllFeedback();
    setModalError(null);
    setSubmitting(true);
    const res = await updatePurchaseOrder(poId, payload);
    setSubmitting(false);
    if (!res.ok) {
      setModalError(extractApiErrorMessage(res.data, "Failed to update draft Purchase Order."));
      return false;
    }
    editTarget.close();
    feedback.setNotice("Draft Purchase Order updated.");
    await loadData();
    return true;
  }

  async function handleCancel(poId: string): Promise<boolean> {
    clearAllFeedback();
    setModalError(null);
    setSubmitting(true);
    const res = await cancelPurchaseOrder(poId);
    setSubmitting(false);
    if (!res.ok) {
      setModalError(extractApiErrorMessage(res.data, "Failed to cancel draft Purchase Order."));
      return false;
    }
    cancelTarget.close();
    feedback.setNotice("Draft Purchase Order cancelled.");
    await loadData();
    return true;
  }

  async function handleSendEmail(
    poId: string,
    payload: SendPurchaseOrderEmailPayload,
  ): Promise<boolean> {
    clearAllFeedback();
    setModalError(null);
    setSubmitting(true);
    const res = await sendPurchaseOrderEmail(poId, payload);
    setSubmitting(false);
    if (!res.ok) {
      setModalError(extractApiErrorMessage(res.data, "Failed to send Purchase Order email."));
      return false;
    }
    const recipient = res.data?.recipient_email ?? payload.recipient_email ?? "supplier";
    emailTarget.close();
    feedback.setNotice(`Purchase Order PDF sent to ${recipient}.`);
    await loadData();
    return true;
  }

  async function handleSubmit(poId: string) {
    clearAllFeedback();
    setSubmitting(true);
    const res = await submitPurchaseOrder(poId);
    setSubmitting(false);
    if (!res.ok) return feedback.handleApiError(res.data, "Failed to submit PO for approval.");
    feedback.setNotice("Purchase Order submitted to Approval Inbox.");
    await loadData();
  }

  async function handleCreateWhatsappLink(
    poId: string,
    payload: CreatePurchaseOrderWhatsappLinkPayload,
  ): Promise<PurchaseOrderWhatsappLinkResult | null> {
    clearAllFeedback();
    setModalError(null);
    setSubmitting(true);
    const res = await createPurchaseOrderWhatsappLink(poId, payload);
    setSubmitting(false);
    if (!res.ok || !res.data) {
      setModalError(extractApiErrorMessage(res.data, "Failed to generate the WhatsApp PDF link."));
      return null;
    }
    feedback.setNotice(
      res.data.recipient_phone
        ? `Signed PDF link ready to share on WhatsApp (${res.data.recipient_phone}).`
        : "Signed PO PDF link created and ready to share.",
    );
    await loadData();
    return res.data;
  }

  const searchedOrders = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return orders;
    return orders.filter((po) => {
      if (po.po_number.toLowerCase().includes(query)) return true;
      if ((po.supplier_name ?? "").toLowerCase().includes(query)) return true;
      if ((po.supplier_code ?? "").toLowerCase().includes(query)) return true;
      return po.lines.some(
        (line) =>
          (line.sku ?? "").toLowerCase().includes(query) ||
          (line.product_name ?? "").toLowerCase().includes(query),
      );
    });
  }, [orders, search]);

  const statusTabs = useMemo<ErpButtonTabItem<PoStatusFilter>[]>(() => {
    const counts = new Map<string, number>();
    for (const po of searchedOrders) {
      counts.set(po.status, (counts.get(po.status) ?? 0) + 1);
    }

    return PO_STATUS_LABELS.map((tab) => ({
      key: tab.key,
      label: tab.label,
      count: tab.key === "ALL" ? searchedOrders.length : (counts.get(tab.key) ?? 0),
    }));
  }, [searchedOrders]);

  const filteredOrders = useMemo(
    () =>
      statusFilter === "ALL"
        ? searchedOrders
        : searchedOrders.filter((po) => po.status === statusFilter),
    [searchedOrders, statusFilter],
  );

  const tenantName =
    context?.tenant?.legal_name || context?.tenant?.display_name || "JapraERP";

  const activeErrorMessage =
    feedback.errorMessage ?? (redirectBanner?.kind === "error" ? redirectBanner.text : null);
  const activeNotice =
    feedback.notice ?? (redirectBanner?.kind === "notice" ? redirectBanner.text : null);

  return (
    <div className="space-y-5">
      <ErpPageHeader
        eyebrow="Purchasing · Commercial Procurement"
        title="Purchase Orders"
        description="Draft supplier orders, route through multi-tier Approval Inbox, and track receiving progress."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <input
              id="po-search"
              name="po_search"
              aria-label="Filter purchase orders by PO number, supplier, or SKU"
              type="search"
              autoComplete="off"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter PO / supplier / SKU..."
              className="min-h-9 w-full rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs text-ink sm:w-64"
            />
            {canMutate ? (
              <Link
                href="/purchasing/orders/create"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:opacity-90"
              >
                <Plus className="size-3.5" aria-hidden />
                <span>Create Purchase Order</span>
              </Link>
            ) : null}
          </div>
        }
      />
      <PurchasingSubNav />
      <ErpTabBar<PoStatusFilter>
        ariaLabel="Filter Purchase Orders by status"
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
          Loading Purchase Orders...
        </div>
      ) : (
        <PurchaseOrdersTable
          orders={filteredOrders}
          isFiltered={statusFilter !== "ALL" || Boolean(search.trim())}
          canSubmit={canMutate}
          submitting={submitting}
          onEditPo={(po) => {
            setModalError(null);
            editTarget.openWith(po);
          }}
          onCancelPo={(po) => {
            setModalError(null);
            cancelTarget.openWith(po);
          }}
          onPrintPo={(po) => {
            printTarget.openWith(po);
          }}
          onWhatsappPo={(po) => {
            setModalError(null);
            whatsappTarget.openWith(po);
          }}
          onEmailPo={(po) => {
            setModalError(null);
            emailTarget.openWith(po);
          }}
          onSubmitPo={handleSubmit}
        />
      )}

      <PurchaseOrderEditModal
        open={editTarget.open}
        order={editTarget.target}
        suppliers={suppliers}
        products={products}
        submitting={submitting}
        errorMessage={modalError}
        onClose={() => {
          setModalError(null);
          editTarget.close();
        }}
        onExited={editTarget.clear}
        onSubmit={handleUpdate}
      />

      <PurchaseOrderCancelModal
        open={cancelTarget.open}
        order={cancelTarget.target}
        submitting={submitting}
        errorMessage={modalError}
        onClose={() => {
          setModalError(null);
          cancelTarget.close();
        }}
        onExited={cancelTarget.clear}
        onConfirm={handleCancel}
      />

      <PurchaseOrderPrintModal
        open={printTarget.open}
        order={printTarget.target}
        tenantName={tenantName}
        onClose={printTarget.close}
        onExited={printTarget.clear}
      />

      <PurchaseOrderEmailModal
        open={emailTarget.open}
        order={emailTarget.target}
        tenantName={tenantName}
        submitting={submitting}
        errorMessage={modalError}
        onClose={() => {
          setModalError(null);
          emailTarget.close();
        }}
        onExited={emailTarget.clear}
        onSend={handleSendEmail}
      />

      <PurchaseOrderWhatsappModal
        open={whatsappTarget.open}
        order={whatsappTarget.target}
        submitting={submitting}
        errorMessage={modalError}
        onClose={() => {
          setModalError(null);
          whatsappTarget.close();
        }}
        onExited={whatsappTarget.clear}
        onGenerateLink={handleCreateWhatsappLink}
      />
    </div>
  );
}

export default function PurchasingOrdersPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-orders" }}>
      <Suspense
        fallback={
          <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
            Loading Purchase Orders...
          </div>
        }
      >
        <PurchasingOrdersContent />
      </Suspense>
    </ErpRouteGuard>
  );
}
