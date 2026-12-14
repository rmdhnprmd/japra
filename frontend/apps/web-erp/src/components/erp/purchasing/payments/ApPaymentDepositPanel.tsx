"use client";

import type { ApPaymentContextOrderDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { Landmark } from "lucide-react";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpFormField, ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";

interface ApPaymentDepositPanelProps {
  idPrefix: string;
  supplierId: string;
  loadingContext: boolean;
  activeOrders: ApPaymentContextOrderDto[];
  purchaseOrderId: string;
  onPurchaseOrderChange: (poId: string) => void;
  disabled?: boolean;
}

export function ApPaymentDepositPanel({
  idPrefix,
  supplierId,
  loadingContext,
  activeOrders,
  purchaseOrderId,
  onPurchaseOrderChange,
  disabled = false,
}: ApPaymentDepositPanelProps) {
  return (
    <ErpSplitFormSection
      title="Supplier Deposit / Uang Muka PO (1125)"
      description="Funds enter Supplier Overpayment & Credit Receivable (1125) immediately and can later offset open AP bills via Apply Credit."
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <ErpFormField
          htmlFor={`${idPrefix}-purchase-order`}
          label="Link to Purchase Order (Optional)"
          hint="Linking a PO records the deposit reference on the PO and Supplier Credit Ledger."
          className="sm:col-span-2"
        >
          <ErpSelect
            id={`${idPrefix}-purchase-order`}
            value={purchaseOrderId}
            onChange={(e) => onPurchaseOrderChange(e.target.value)}
            disabled={disabled || !supplierId || loadingContext}
            noMargin
            className={ERP_SPLIT_INPUT_CLASS}
          >
            <option value="">Unlinked Supplier Deposit (General 1125 Credit)</option>
            {activeOrders.map((po) => (
              <option key={po.id} value={po.id}>
                {po.po_number} · {po.status} · {formatIdr(po.total_amount)}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>
      </div>

      <div className="mt-5 border-t border-line/70 pt-4">
        <ErpGovernanceNote icon={Landmark} tone="accent" title="Asset 1125 Accounting">
          Posting this deposit records{" "}
          <span className="font-mono font-semibold text-ink">DR 1125 Supplier Credit Receivable</span>{" "}
          and{" "}
          <span className="font-mono font-semibold text-ink">CR Cash/Bank</span>{" "}
          without modifying any AP bill yet. Once a Supplier Bill is approved, apply this
          deposit from the Bill or Supplier Credit Ledger.
        </ErpGovernanceNote>
      </div>
    </ErpSplitFormSection>
  );
}
