"use client";

import type { ReactNode } from "react";
import { ERP_SPLIT_INPUT_CLASS } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpFormField, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";

interface DeliveryOrderLogisticsFieldsProps {
  idPrefix: string;
  courier: string;
  onCourierChange: (value: string) => void;
  trackingNo: string;
  onTrackingNoChange: (value: string) => void;
  trackingHint?: ReactNode;
  disabled?: boolean;
  autoFocusTracking?: boolean;
}

/**
 * Shared Courier / Fleet and Tracking / Waybill Number field pair reused by both
 * the DO dispatch sheet and the post-dispatch logistics update modal.
 */
export function DeliveryOrderLogisticsFields({
  idPrefix,
  courier,
  onCourierChange,
  trackingNo,
  onTrackingNoChange,
  trackingHint,
  disabled = false,
  autoFocusTracking = false,
}: DeliveryOrderLogisticsFieldsProps) {
  const courierId = `${idPrefix}-courier-name`;
  const trackingId = `${idPrefix}-tracking-number`;

  return (
    <>
      <ErpFormField htmlFor={courierId} label="Courier / Fleet">
        <ErpInput
          id={courierId}
          name="courier_name"
          type="text"
          noMargin
          disabled={disabled}
          autoComplete="off"
          maxLength={100}
          placeholder="e.g., JNE Cargo / Internal Fleet"
          value={courier}
          onChange={(e) => onCourierChange(e.target.value)}
          className={ERP_SPLIT_INPUT_CLASS}
        />
      </ErpFormField>

      <ErpFormField
        htmlFor={trackingId}
        label="Tracking / Waybill Number"
        hint={trackingHint}
      >
        <ErpInput
          id={trackingId}
          name="tracking_number"
          type="text"
          noMargin
          disabled={disabled}
          autoFocus={autoFocusTracking}
          autoComplete="off"
          maxLength={120}
          placeholder="e.g., JNE-88901234"
          value={trackingNo}
          onChange={(e) => onTrackingNoChange(e.target.value)}
          className={`${ERP_SPLIT_INPUT_CLASS} font-mono`}
        />
      </ErpFormField>
    </>
  );
}
