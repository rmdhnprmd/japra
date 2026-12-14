import type { ApBillDto } from "@japra/api-contract";
import { CheckCircle2, FileText, ShieldAlert } from "lucide-react";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";

interface BuildApBillQuickActionsOptions {
  bill: ApBillDto;
  isSelfMaker: boolean;
  canVerify: boolean;
  canEscalateVerify: boolean;
  canRequestSettlement: boolean;
  submitting: boolean;
  onOpenDetails?: () => void;
  onVerify: (billId: string) => Promise<void>;
  onEscalateVerify: (billId: string) => Promise<void>;
  onRequestEmergencySettlement: (bill: ApBillDto) => Promise<void>;
}

/**
 * Shared quick-action builder for AP Bill table rows and mobile cards.
 * Payment disbursement lives on the dedicated /finance/ap/[id] detail page.
 */
export function buildApBillQuickActions({
  bill,
  isSelfMaker,
  canVerify,
  canEscalateVerify,
  canRequestSettlement,
  submitting,
  onOpenDetails,
  onVerify,
  onEscalateVerify,
  onRequestEmergencySettlement,
}: BuildApBillQuickActionsOptions): ErpRowActionItem[] {
  const items: ErpRowActionItem[] = [];
  const isPendingVerification = bill.status === "PENDING_VERIFICATION";
  const canEscalatePay = ["APPROVED", "PARTIALLY_PAID"].includes(bill.status);

  if (onOpenDetails) {
    items.push({
      id: "details",
      label: "Open details",
      icon: FileText,
      onSelect: onOpenDetails,
    });
  }

  if (canVerify && isPendingVerification && !isSelfMaker) {
    items.push({
      id: "verify-3way",
      label: "Verify 3-Way Match",
      icon: CheckCircle2,
      tone: "accent",
      disabled: submitting,
      onSelect: () => {
        void onVerify(bill.id);
      },
    });
  }

  if (canEscalateVerify && isPendingVerification) {
    items.push({
      id: "escalate-verify",
      label: "Escalate Verify (TA)",
      icon: ShieldAlert,
      disabled: submitting,
      onSelect: () => {
        void onEscalateVerify(bill.id);
      },
    });
  }

  if (canRequestSettlement && canEscalatePay) {
    items.push({
      id: "request-settlement",
      label: "Request TA Settlement",
      icon: ShieldAlert,
      disabled: submitting,
      onSelect: () => {
        void onRequestEmergencySettlement(bill);
      },
    });
  }

  return items;
}
