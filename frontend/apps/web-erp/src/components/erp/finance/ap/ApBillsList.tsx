"use client";

import type { ApBillDto } from "@japra/api-contract";
import { ApBillCard } from "@/components/erp/finance/ap/ApBillCard";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";

interface ApBillsListProps {
  bills: ApBillDto[];
  isFiltered?: boolean;
  currentUserId: string | undefined;
  canVerify: boolean;
  canEscalateVerify: boolean;
  canRequestSettlement: boolean;
  submitting: boolean;
  onVerify: (billId: string) => Promise<void>;
  onEscalateVerify: (billId: string) => Promise<void>;
  onRequestEmergencySettlement: (bill: ApBillDto) => Promise<void>;
}

export function ApBillsList({
  bills,
  isFiltered = false,
  currentUserId,
  canVerify,
  canEscalateVerify,
  canRequestSettlement,
  submitting,
  onVerify,
  onEscalateVerify,
  onRequestEmergencySettlement,
}: ApBillsListProps) {
  if (bills.length === 0) {
    return (
      <ErpStatusBox
        message={
          isFiltered
            ? "No Supplier Bills match the current status or search filter."
            : "No Supplier Bills found in scope."
        }
      />
    );
  }

  return (
    <div className="space-y-3">
      {bills.map((bill) => (
        <ApBillCard
          key={bill.id}
          bill={bill}
          isSelfMaker={bill.created_by === currentUserId}
          canVerify={canVerify}
          canEscalateVerify={canEscalateVerify}
          canRequestSettlement={canRequestSettlement}
          submitting={submitting}
          onVerify={onVerify}
          onEscalateVerify={onEscalateVerify}
          onRequestEmergencySettlement={onRequestEmergencySettlement}
        />
      ))}
    </div>
  );
}
