"use client";

import { ClipboardCheck, PackageCheck, ShieldCheck } from "lucide-react";
import { ErpDocumentCreateShell } from "@/components/erp/shared/ErpDocumentCreateShell";
import {
  ErpDocumentSummarySidebar,
  ErpFormAsideNotice,
} from "@/components/erp/shared/ErpDocumentSummary";
import { ErpButton } from "@/components/erp/shared/ErpFormPrimitives";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ErpSuspenseBoundary";
import { formatIdr } from "@/lib/workspace/formatters";
import { GrnInspectionLinesEditor } from "./GrnInspectionLinesEditor";
import { GrnOrderDetailsSection } from "./GrnOrderDetailsSection";
import { PurchasingSubNav } from "./PurchasingSubNav";
import { useCreateGrnForm } from "./useCreateGrnForm";

function CreateGrnContent() {
  const form = useCreateGrnForm();
  const { feedback, selectedPo, summary } = form;

  return (
    <ErpDocumentCreateShell
      title="Record Goods Received (GRN)"
      description="Record physical goods received against approved or partially received purchase orders with anti-self-GRN SoD protection."
      backHref="/purchasing/grn"
      backLabel="Back to GRNs"
      subNav={<PurchasingSubNav />}
      feedback={feedback}
      loadingMaster={form.loading}
      loadingMessage="Loading receivable purchase orders..."
      onSubmit={form.handleSubmit}
      wrapLinesSection={false}
      detailsSection={
        <GrnOrderDetailsSection
          receivableOrders={form.receivableOrders}
          selectedPoId={form.selectedPoId}
          selectedPo={selectedPo}
          onSelectPo={form.handleSelectPo}
          deliveryNo={form.deliveryNo}
          onDeliveryNoChange={form.setDeliveryNo}
          notes={form.notes}
          onNotesChange={form.setNotes}
        />
      }
      linesSection={
        <GrnInspectionLinesEditor
          selectedPo={selectedPo}
          goodQtyMap={form.goodQtyMap}
          damagedQtyMap={form.damagedQtyMap}
          lineNotesMap={form.lineNotesMap}
          onGoodQtyChange={(lineId, value) =>
            form.setGoodQtyMap((prev) => ({ ...prev, [lineId]: value }))
          }
          onDamagedQtyChange={(lineId, value) =>
            form.setDamagedQtyMap((prev) => ({ ...prev, [lineId]: value }))
          }
          onLineNotesChange={(lineId, value) =>
            form.setLineNotesMap((prev) => ({ ...prev, [lineId]: value }))
          }
          onFillRemaining={form.handleFillRemaining}
          onClearQty={form.handleClearQty}
        />
      }
      sidebar={
        <ErpDocumentSummarySidebar
          icon={ClipboardCheck}
          title="Receiving Summary"
          rows={[
            {
              label: "Purchase Order",
              mono: true,
              value: selectedPo ? selectedPo.po_number : "Not selected",
            },
            { label: "Supplier", value: selectedPo?.supplier_name ?? "—" },
            { label: "Branch", value: selectedPo?.branch_name ?? "—" },
            {
              label: "Total Good Qty",
              mono: true,
              bold: true,
              value: summary.totalGood,
            },
            {
              label: "Damaged / RTV Qty",
              mono: true,
              bold: false,
              value: summary.totalDamaged,
            },
          ]}
          totalSection={
            <div className="flex items-center justify-between text-sm font-semibold text-ink">
              <span>Est. Intake Value</span>
              <span>{formatIdr(summary.estimatedValue)}</span>
            </div>
          }
          cancelHref="/purchasing/grn"
          actions={
            <ErpButton
              type="submit"
              size="lg"
              rounded="xl"
              fullWidth
              disabled={form.submitting || !selectedPo || summary.hasOverReceive}
              className="gap-2"
            >
              <PackageCheck className="size-3.5" aria-hidden />
              <span>{form.submitting ? "Posting GRN..." : "Post GRN & Update Stock"}</span>
            </ErpButton>
          }
          asideNotice={
            <ErpFormAsideNotice icon={ShieldCheck} title="SoD & PSAK 202 Guard">
              The PO creator cannot record a GRN for the same order (anti-self-GRN). Posting a GRN
              automatically updates Moving Average stock and posts the GRN Clearing GL journal.
            </ErpFormAsideNotice>
          }
        />
      }
    />
  );
}

export function CreateGrnWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading GRN Form...">
      <CreateGrnContent />
    </ErpSuspenseBoundary>
  );
}
