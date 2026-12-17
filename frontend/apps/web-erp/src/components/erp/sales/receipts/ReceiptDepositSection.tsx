"use client";

import type { CustomerReceiptContextOrderDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { Landmark } from "lucide-react";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";

interface ReceiptDepositSectionProps {
  idPrefix: string;
  customerId: string;
  loadingContext: boolean;
  activeOrders: CustomerReceiptContextOrderDto[];
  salesOrderId: string;
  onSalesOrderChange: (salesOrderId: string) => void;
  disabled?: boolean;
}

export function ReceiptDepositSection({
  idPrefix,
  customerId,
  loadingContext,
  activeOrders,
  salesOrderId,
  onSalesOrderChange,
  disabled = false,
}: ReceiptDepositSectionProps) {
  return (
    <ErpSplitFormSection
      title="Customer Deposit / Advance Allocation (2115)"
      description="Funds enter Customer Credit Liability (2115) immediately and can be applied onto invoices later via Apply Credit."
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <ErpFormField
          htmlFor={`${idPrefix}-sales-order`}
          label="Link to Sales Order (Optional)"
          hint="Tagging a Sales Order makes the deposit easy to trace on the Customer Credit Ledger."
          className="sm:col-span-2"
        >
          <ErpSelect
            id={`${idPrefix}-sales-order`}
            value={salesOrderId}
            onChange={(e) => onSalesOrderChange(e.target.value)}
            disabled={disabled || !customerId || loadingContext}
            noMargin
            className={ERP_SPLIT_INPUT_CLASS}
          >
            <option value="">
              Unlinked Customer Advance (General 2115 Credit)
            </option>
            {activeOrders.map((so) => (
              <option key={so.id} value={so.id}>
                {so.so_number} · {so.status} · {formatIdr(so.total_amount)}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>
      </div>

      <div className="mt-5 border-t border-line/70 pt-4">
        <ErpGovernanceNote
          icon={Landmark}
          tone="accent"
          title="Liability 2115 Accounting"
        >
          Posting this deposit records{" "}
          <span className="font-mono font-semibold text-ink">DR Cash/Bank</span>{" "}
          and{" "}
          <span className="font-mono font-semibold text-ink">
            CR 2115 Customer Liability
          </span>{" "}
          without touching any invoice AR yet. Once an invoice is issued, apply
          this deposit directly from the Invoice or Customer page.
        </ErpGovernanceNote>
      </div>
    </ErpSplitFormSection>
  );
}
