"use client";

import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";
import {
  ErpSplitCreateShell,
  ErpSplitFormCanvas,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitNotesSection } from "@/components/erp/shared/documents/ErpSplitNotesSection";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { GrnInspectionLinesEditor } from "./GrnInspectionLinesEditor";
import { GrnOrderDetailsSection } from "./GrnOrderDetailsSection";
import { GrnSummarySidebar } from "./GrnSummarySidebar";
import { useCreateGrnForm } from "./useCreateGrnForm";

function CreateGrnContent() {
  const form = useCreateGrnForm();

  return (
    <ErpSplitCreateShell
      title="Record Goods Received (GRN)"
      description="Record physical goods received against approved or partially received purchase orders with anti-self-GRN SoD protection."
      backHref="/purchasing/grn"
      backLabel="Back to GRNs"
      subNav={<PurchasingSubNav />}
      feedback={form.feedback}
      loadingMaster={form.loading}
      loadingMessage="Loading receivable purchase orders..."
      onSubmit={form.handleSubmit}
      formCanvas={
        <ErpSplitFormCanvas>
          <GrnOrderDetailsSection
            receivableOrders={form.receivableOrders}
            selectedPoId={form.selectedPoId}
            selectedPo={form.selectedPo}
            onSelectPo={form.handleSelectPo}
            deliveryNo={form.deliveryNo}
            onDeliveryNoChange={form.setDeliveryNo}
            disabled={form.submitting}
          />

          <GrnInspectionLinesEditor
            selectedPo={form.selectedPo}
            bins={form.bins}
            goodQtyMap={form.goodQtyMap}
            damagedQtyMap={form.damagedQtyMap}
            lineNotesMap={form.lineNotesMap}
            batchNoMap={form.batchNoMap}
            expiryDateMap={form.expiryDateMap}
            binIdMap={form.binIdMap}
            disabled={form.submitting}
            onGoodQtyChange={form.setGoodQty}
            onDamagedQtyChange={form.setDamagedQty}
            onLineNotesChange={form.setLineNote}
            onBatchNoChange={form.setBatchNo}
            onExpiryDateChange={form.setExpiryDate}
            onBinIdChange={form.setBinId}
            onFillRemaining={form.handleFillRemaining}
            onClearQty={form.handleClearQty}
          />

          <ErpSplitNotesSection
            id="grn-notes"
            title="Warehouse Receiving Notes"
            description="Optional. Recorded with the GRN audit log and delivery inspection dossier."
            label="Receiving Remarks"
            maxLength={500}
            rows={3}
            placeholder="Delivery condition notes, carrier plate number, or partial receipt remarks..."
            value={form.notes}
            onChange={form.setNotes}
            disabled={form.submitting}
          />
        </ErpSplitFormCanvas>
      }
      dossierRail={
        <GrnSummarySidebar
          selectedPo={form.selectedPo}
          deliveryNo={form.deliveryNo}
          summary={form.summary}
          submitting={form.submitting}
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
