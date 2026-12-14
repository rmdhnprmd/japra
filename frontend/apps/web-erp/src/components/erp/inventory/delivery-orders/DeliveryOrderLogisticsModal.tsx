"use client";

import type { DeliveryOrderDto } from "@japra/api-contract";
import { ShieldCheck, Truck } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  ERP_SPLIT_TEXTAREA_CLASS,
  ErpSplitFormCanvas,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpLockedCodeBadge,
  ErpModalDirtyStatus,
  ErpSheetModal,
  ErpSheetSummaryStrip,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { formatDateId, formatEnumLabel } from "@/lib/workspace/formatters";
import { DeliveryOrderLogisticsFields } from "./DeliveryOrderLogisticsFields";
import { summarizeDeliveryOrderFulfillment } from "./deliveryOrderUtils";

export interface DeliveryOrderLogisticsPayload {
  courier_name: string | null;
  tracking_number: string | null;
  notes: string | null;
}

interface DeliveryOrderLogisticsModalProps {
  order: DeliveryOrderDto | null;
  open: boolean;
  submitting: boolean;
  onClose: () => void;
  onExited?: () => void;
  onSubmit: (
    order: DeliveryOrderDto,
    payload: DeliveryOrderLogisticsPayload,
  ) => Promise<void>;
}

const MODAL_TITLE_ID = "delivery-order-logistics-modal-title";

function normalizeInput(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function DeliveryOrderLogisticsModalForm({
  order,
  open,
  submitting,
  onClose,
  onExited,
  onSubmit,
}: {
  order: DeliveryOrderDto;
  open: boolean;
  submitting: boolean;
  onClose: () => void;
  onExited?: () => void;
  onSubmit: (
    order: DeliveryOrderDto,
    payload: DeliveryOrderLogisticsPayload,
  ) => Promise<void>;
}) {
  const initialCourier = order.courier_name ?? "";
  const initialTracking = order.tracking_number ?? "";
  const initialNotes = order.notes ?? "";
  const hasTracking = Boolean(initialTracking.trim());

  const [courier, setCourier] = useState(initialCourier);
  const [trackingNo, setTrackingNo] = useState(initialTracking);
  const [notes, setNotes] = useState(initialNotes);

  const isDirty =
    normalizeInput(courier) !== normalizeInput(initialCourier) ||
    normalizeInput(trackingNo) !== normalizeInput(initialTracking) ||
    normalizeInput(notes) !== normalizeInput(initialNotes);

  const summary = summarizeDeliveryOrderFulfillment(order);

  async function handleFormSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!isDirty || submitting) return;

    await onSubmit(order, {
      courier_name: normalizeInput(courier),
      tracking_number: normalizeInput(trackingNo),
      notes: normalizeInput(notes),
    });
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      title={hasTracking ? "Update Tracking & Logistics" : "Add Tracking & Logistics"}
      titleId={MODAL_TITLE_ID}
      titleBadge={
        <ErpLockedCodeBadge
          code={order.do_number}
          title="Delivery order number is permanent once dispatched"
        />
      }
      subtitle={`SO ${order.so_number ?? "—"} · ${order.customer_name?.trim() || "Customer"}`}
      panelClassName="w-full max-w-xl"
      onSubmit={handleFormSubmit}
      footerLeading={
        <ErpModalDirtyStatus
          canSubmit={true}
          isDirty={isDirty}
          dirtyLabel="Unsaved logistics changes"
          cleanLabel="No changes yet"
        />
      }
      cancelLabel="Cancel"
      submitLabel={hasTracking ? "Save Logistics" : "Save Tracking"}
      submitIcon={<Truck className="size-3.5" aria-hidden />}
      submitting={submitting}
      submitDisabled={!isDirty || submitting}
    >
      <ErpSplitFormCanvas className="space-y-5 p-5 sm:p-6">
        <ErpSheetSummaryStrip
          className="border-b border-line pb-4"
          items={[
            {
              label: "Fulfillment",
              mono: true,
              value: `${summary.dispatchedTotal} / ${summary.requestedTotal} ${summary.uomLabel}`,
            },
            {
              label: "Status",
              value: formatEnumLabel(order.status),
            },
            {
              label: "Dispatched",
              mono: true,
              value: formatDateId(order.dispatched_at ?? order.created_at),
            },
          ]}
        />

        <ErpSplitFormSection
          title="Shipping & Waybill Details"
          description="Record or update courier and waybill information once provided by the carrier."
        >
          <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
            <DeliveryOrderLogisticsFields
              idPrefix="do-edit"
              courier={courier}
              onCourierChange={setCourier}
              trackingNo={trackingNo}
              onTrackingNoChange={setTrackingNo}
              autoFocusTracking={!hasTracking}
              disabled={submitting}
            />

            <ErpFormField
              htmlFor="do-edit-notes"
              label="Dispatch Notes"
              className="sm:col-span-2"
            >
              <ErpTextarea
                id="do-edit-notes"
                name="notes"
                noMargin
                rows={3}
                maxLength={1000}
                disabled={submitting}
                placeholder="Warehouse shipping notes, courier instructions, or waybill reference..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={ERP_SPLIT_TEXTAREA_CLASS}
              />
            </ErpFormField>
          </div>
        </ErpSplitFormSection>

        <ErpGovernanceNote icon={ShieldCheck} title="Stock & COGS Locked">
          Updating courier or waybill details only updates shipping metadata and records an
          audit trail entry. Physical stock movements and COGS journal entries remain unchanged.
        </ErpGovernanceNote>
      </ErpSplitFormCanvas>
    </ErpSheetModal>
  );
}

/**
 * Quiet-luxury modal sheet for adding or updating post-dispatch courier,
 * waybill/tracking number, and shipping remarks on an existing Delivery Order.
 */
export function DeliveryOrderLogisticsModal({
  order,
  open,
  submitting,
  onClose,
  onExited,
  onSubmit,
}: DeliveryOrderLogisticsModalProps) {
  if (!order) return null;

  return (
    <DeliveryOrderLogisticsModalForm
      key={order.id}
      order={order}
      open={open}
      submitting={submitting}
      onClose={onClose}
      onExited={onExited}
      onSubmit={onSubmit}
    />
  );
}
