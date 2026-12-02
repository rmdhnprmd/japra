"use client";

import type { ApBillDto } from "@japra/api-contract";
import { ErpDocumentCardFooter } from "@/components/erp/shared/documents/ErpDocumentCardActions";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";

interface ApBillCardActionsProps {
  bill: ApBillDto;
  isSelfMaker: boolean;
  canVerify: boolean;
  canPay: boolean;
  submitting: boolean;
  onVerify: (billId: string) => Promise<void>;
  onEscalateVerify: (billId: string) => Promise<void>;
  onTogglePayDrawer: () => void;
  onRequestEmergencySettlement: (bill: ApBillDto) => Promise<void>;
}

/**
 * Status-gated verification, escalation, and payment triggers for an AP Bill card.
 */
export function ApBillCardActions({
  bill,
  isSelfMaker,
  canVerify,
  canPay,
  submitting,
  onVerify,
  onEscalateVerify,
  onTogglePayDrawer,
  onRequestEmergencySettlement,
}: ApBillCardActionsProps) {
  const isPendingVerification = bill.status === "PENDING_VERIFICATION";
  const canEscalatePay = ["APPROVED", "PARTIALLY_PAID"].includes(bill.status);

  return (
    <ErpDocumentCardFooter
      right={
        <>
          {canVerify && isPendingVerification && !isSelfMaker ? (
            <ErpButton
              size="sm"
              disabled={submitting}
              onClick={() => void onVerify(bill.id)}
            >
              Verify 3-Way Match
            </ErpButton>
          ) : null}
          {isPendingVerification ? (
            <ErpButton
              variant="secondary"
              size="sm"
              disabled={submitting}
              onClick={() => void onEscalateVerify(bill.id)}
              className="px-2.5 text-[11px]"
            >
              Escalate Verify (TA)
            </ErpButton>
          ) : null}
          {canPay && canEscalatePay && !isSelfMaker ? (
            <ErpButton variant="cta" size="sm" onClick={onTogglePayDrawer}>
              Pay AP
            </ErpButton>
          ) : null}
          {canEscalatePay ? (
            <ErpButton
              variant="secondary"
              size="sm"
              disabled={submitting}
              onClick={() => void onRequestEmergencySettlement(bill)}
              className="px-2.5 text-[11px]"
            >
              Request TA Settlement
            </ErpButton>
          ) : null}
        </>
      }
    />
  );
}
