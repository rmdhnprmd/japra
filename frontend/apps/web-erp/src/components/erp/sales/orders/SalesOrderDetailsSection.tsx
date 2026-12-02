"use client";

import type { CustomerDto } from "@japra/api-contract";
import { SalesDocumentDetailsCard } from "@/components/erp/sales/shared/SalesDocumentDetailsCard";
import { ErpCheckboxField, ErpFormField, ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import type {
  ActiveModuleBranch,
  EffectiveBranchInfo,
} from "@/components/erp/shared/utils/moduleBranchScope";

interface SalesOrderDetailsSectionProps {
  idPrefix: string;
  isAllBranchesScope: boolean;
  branches: ActiveModuleBranch[];
  effectiveBranchId: string;
  effectiveBranch: EffectiveBranchInfo | null;
  onBranchChange: (branchId: string) => void;
  customers: CustomerDto[];
  customerId: string;
  selectedCustomer: CustomerDto | null;
  onCustomerChange: (customerId: string) => void;
  paymentTermsType: "CASH" | "CREDIT";
  onPaymentTermsChange: (terms: "CASH" | "CREDIT") => void;
  hasSpecialDiscount: boolean;
  hasLineDiscount: boolean;
  onSpecialDiscountChange: (checked: boolean) => void;
  notes: string;
  onNotesChange: (value: string) => void;
  grandTotal: number;
}

export function SalesOrderDetailsSection({
  idPrefix,
  isAllBranchesScope,
  branches,
  effectiveBranchId,
  effectiveBranch,
  onBranchChange,
  customers,
  customerId,
  selectedCustomer,
  onCustomerChange,
  paymentTermsType,
  onPaymentTermsChange,
  hasSpecialDiscount,
  hasLineDiscount,
  onSpecialDiscountChange,
  notes,
  onNotesChange,
  grandTotal,
}: SalesOrderDetailsSectionProps) {
  return (
    <SalesDocumentDetailsCard
      idPrefix={idPrefix}
      heading="Customer & Order Terms"
      subheading="Select the fulfilling branch, payment terms, customer, and order instructions."
      isAllBranchesScope={isAllBranchesScope}
      branches={branches}
      effectiveBranchId={effectiveBranchId}
      effectiveBranch={effectiveBranch}
      onBranchChange={onBranchChange}
      customers={customers}
      customerId={customerId}
      selectedCustomer={selectedCustomer}
      onCustomerChange={onCustomerChange}
      creditCheckTotal={paymentTermsType === "CREDIT" ? grandTotal : undefined}
      notesLabel="Notes / Delivery Instructions"
      notesPlaceholder="e.g., Ship partial stock first or include PO reference from customer."
      notes={notes}
      onNotesChange={onNotesChange}
      topRightField={
        <ErpFormField
          htmlFor={`${idPrefix}-payment-terms`}
          label="Payment Terms"
          required
        >
          <ErpSelect
            id={`${idPrefix}-payment-terms`}
            name="payment_terms_type"
            value={paymentTermsType}
            onChange={(e) => onPaymentTermsChange(e.target.value as "CASH" | "CREDIT")}
          >
            <option value="CREDIT">Credit Terms (Approval Required)</option>
            <option value="CASH">Cash / Prepaid (Immediate Confirm)</option>
          </ErpSelect>
        </ErpFormField>
      }
      extraFields={
        <div className="sm:col-span-2">
          <ErpCheckboxField
            id={`${idPrefix}-special-discount`}
            name="has_special_discount"
            checked={hasSpecialDiscount || hasLineDiscount}
            disabled={hasLineDiscount}
            onChange={(e) => onSpecialDiscountChange(e.target.checked)}
            boxed
            alignTop
            labelClassName="cursor-pointer rounded-xl bg-bg/60 px-3.5 py-2.5"
            label={<span className="font-medium">Special Discount / Price Exception</span>}
            description={
              hasLineDiscount
                ? "Automatically enabled because one or more line items include a discount. Submission routes through Approval Inbox."
                : "Flag if this order carries negotiated discount terms requiring approval even on Cash terms."
            }
          />
        </div>
      }
    />
  );
}
