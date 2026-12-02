"use client";

import { ClipboardCheck, ShieldCheck, Truck } from "lucide-react";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpDocumentCreateShell } from "@/components/erp/shared/documents/ErpDocumentCreateShell";
import {
  ErpDocumentSummarySidebar,
  ErpFormAsideNotice,
} from "@/components/erp/shared/documents/ErpDocumentSummary";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { DeliveryOrderLinesEditor } from "./DeliveryOrderLinesEditor";
import { DeliveryOrderLogisticsSection } from "./DeliveryOrderLogisticsSection";
import { InventorySubNav } from "../InventorySubNav";
import {
  DELIVERY_RESOLUTION_LABELS,
  useCreateDeliveryOrderForm,
} from "./useCreateDeliveryOrderForm";

function CreateDeliveryOrderContent() {
  const form = useCreateDeliveryOrderForm();
  const { feedback, selectedSo, summary } = form;

  return (
    <ErpDocumentCreateShell
      title="Dispatch Delivery Order (DO)"
      description="Dispatch physical stock from confirmed or partially delivered sales orders with Moving Average COGS deduction and anti-self-dispatch SoD protection."
      backHref="/inventory/movements?tab=delivery-orders"
      backLabel="Back to Delivery Orders"
      subNav={<InventorySubNav />}
      feedback={feedback}
      loadingMaster={form.loading}
      loadingMessage="Loading deliverable sales orders..."
      onSubmit={form.handleSubmit}
      wrapLinesSection={false}
      detailsSection={
        <DeliveryOrderLogisticsSection
          deliverableSos={form.deliverableSos}
          selectedSoId={form.selectedSoId}
          selectedSo={selectedSo}
          onSelectSo={form.handleSelectSo}
          resolutionMode={form.resolutionMode}
          onResolutionModeChange={form.setResolutionMode}
          courier={form.courier}
          onCourierChange={form.setCourier}
          trackingNo={form.trackingNo}
          onTrackingNoChange={form.setTrackingNo}
          notes={form.notes}
          onNotesChange={form.setNotes}
        />
      }
      linesSection={
        <DeliveryOrderLinesEditor
          selectedSo={selectedSo}
          deliverableLines={form.deliverableLines}
          lineQtys={form.lineQtys}
          onUpdateLineQty={form.updateLineQty}
          onFillRemaining={form.handleFillRemaining}
          onClearQty={form.handleClearQty}
        />
      }
      sidebar={
        <ErpDocumentSummarySidebar
          icon={ClipboardCheck}
          title="Dispatch Summary"
          rows={[
            {
              label: "Sales Order",
              mono: true,
              value: selectedSo ? selectedSo.so_number : "Not selected",
            },
            { label: "Customer", value: selectedSo?.customer_name ?? "—" },
            { label: "Dispatch Branch", value: selectedSo?.branch_name ?? "—" },
            {
              label: "Mode",
              mono: true,
              value: (
                <span className="text-[11px]">
                  {DELIVERY_RESOLUTION_LABELS[form.resolutionMode]}
                </span>
              ),
            },
            {
              label: "Active Lines",
              mono: true,
              bold: false,
              value: selectedSo
                ? `${summary.selectedLineCount} / ${form.deliverableLines.length} SKU`
                : "0",
            },
            {
              label: "Total Dispatch Qty",
              mono: true,
              bold: true,
              value: summary.totalDispatchQty,
            },
            {
              label: "Remaining Open Qty",
              mono: true,
              bold: false,
              value: summary.totalRemainingAfter,
            },
          ]}
          cancelHref="/inventory/movements?tab=delivery-orders"
          actions={
            <ErpButton
              type="submit"
              size="lg"
              rounded="xl"
              fullWidth
              disabled={
                form.submitting ||
                !selectedSo ||
                summary.selectedLineCount === 0 ||
                summary.hasOverDispatch
              }
              className="gap-2"
            >
              <Truck className="size-3.5" aria-hidden />
              <span>
                {form.submitting ? "Dispatching..." : "Dispatch Delivery Order"}
              </span>
            </ErpButton>
          }
          asideNotice={
            <ErpFormAsideNotice icon={ShieldCheck} title="SoD & PSAK 202 Guard">
              The sales order creator cannot dispatch a DO for the same order. Dispatch
              automatically deducts Moving Average stock, records a{" "}
              <code className="font-mono">SALES_DO</code> ledger entry, and posts the COGS journal
              (5101 → 1130).
            </ErpFormAsideNotice>
          }
        >
          {form.isSameMaker ? (
            <ErpCallout tone="danger" size="sm" role="alert" className="mt-4">
              You created this sales order. The server blocks self-dispatch under the
              anti-self-dispatch SoD policy.
            </ErpCallout>
          ) : null}
        </ErpDocumentSummarySidebar>
      }
    />
  );
}

export function CreateDeliveryOrderWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading Delivery Order form...">
      <CreateDeliveryOrderContent />
    </ErpSuspenseBoundary>
  );
}
