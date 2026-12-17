"use client";

import {
  ErpSplitCreateShell,
  ErpSplitFormCanvas,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitNotesSection } from "@/components/erp/shared/documents/ErpSplitNotesSection";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { InventorySubNav } from "../InventorySubNav";
import { DeliveryOrderLinesEditor } from "./DeliveryOrderLinesEditor";
import { DeliveryOrderLogisticsSection } from "./DeliveryOrderLogisticsSection";
import { DeliveryOrderSummarySidebar } from "./DeliveryOrderSummarySidebar";
import { useCreateDeliveryOrderForm } from "./useCreateDeliveryOrderForm";

function CreateDeliveryOrderContent() {
  const form = useCreateDeliveryOrderForm();
  const { feedback, selectedSo, summary } = form;

  return (
    <ErpSplitCreateShell
      title="Dispatch Delivery Order (DO)"
      description="Dispatch physical stock from confirmed or partially delivered sales orders with Moving Average COGS deduction and anti-self-dispatch SoD protection."
      backHref="/inventory/movements?tab=delivery-orders"
      backLabel="Back to Delivery Orders"
      subNav={<InventorySubNav />}
      feedback={feedback}
      loadingMaster={form.loading}
      loadingMessage="Loading deliverable sales orders..."
      onSubmit={form.handleSubmit}
      formCanvas={
        <ErpSplitFormCanvas>
          <DeliveryOrderLogisticsSection
            deliverableSos={form.deliverableSos}
            selectedSoId={form.selectedSoId}
            selectedSo={selectedSo}
            deliverableLineCount={form.deliverableLines.length}
            onSelectSo={form.handleSelectSo}
            resolutionMode={form.resolutionMode}
            onResolutionModeChange={form.setResolutionMode}
            courier={form.courier}
            onCourierChange={form.setCourier}
            trackingNo={form.trackingNo}
            onTrackingNoChange={form.setTrackingNo}
            disabled={form.submitting}
          />

          <DeliveryOrderLinesEditor
            selectedSo={selectedSo}
            deliverableLines={form.deliverableLines}
            batches={form.batches}
            lineQtys={form.lineQtys}
            strategyMap={form.strategyMap}
            batchIdMap={form.batchIdMap}
            disabled={form.submitting}
            onUpdateLineQty={form.updateLineQty}
            onUpdateLineStrategy={form.updateLineStrategy}
            onUpdateLineBatchId={form.updateLineBatchId}
            onFillRemaining={form.handleFillRemaining}
            onClearQty={form.handleClearQty}
          />

          <ErpSplitNotesSection
            id="do-notes"
            title="Dispatch Notes"
            description="Optional. Recorded with the delivery order dossier and courier handover log."
            label="Shipping & Handover Remarks"
            maxLength={1000}
            rows={3}
            placeholder="Warehouse shipping notes, courier instructions, or partial/hold reason..."
            value={form.notes}
            onChange={form.setNotes}
            disabled={form.submitting}
          />
        </ErpSplitFormCanvas>
      }
      dossierRail={
        <DeliveryOrderSummarySidebar
          selectedSo={selectedSo}
          deliverableLineCount={form.deliverableLines.length}
          resolutionMode={form.resolutionMode}
          courier={form.courier}
          trackingNo={form.trackingNo}
          summary={summary}
          isSameMaker={form.isSameMaker}
          submitting={form.submitting}
        />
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
