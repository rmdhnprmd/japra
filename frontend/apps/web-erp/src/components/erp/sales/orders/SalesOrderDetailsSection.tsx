"use client";

import type { CustomerDto } from "@japra/api-contract";
import { SalesCustomerField } from "@/components/erp/sales/shared/SalesCustomerField";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpBranchScopeField } from "@/components/erp/shared/forms/ErpBranchScopeField";
import {
  ErpFormField,
  ErpSegmentedControl,
  ErpSwitchField,
  type ErpSegmentedOption,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import type {
  ActiveModuleBranch,
  EffectiveBranchInfo,
} from "@/components/erp/shared/utils/moduleBranchScope";

export type SalesOrderPaymentTerms = "CASH" | "CREDIT";

const PAYMENT_TERMS_OPTIONS: ReadonlyArray<ErpSegmentedOption<SalesOrderPaymentTerms>> = [
  { value: "CREDIT", label: "Credit" },
  { value: "CASH", label: "Cash / Prepaid" },
];

const PAYMENT_TERMS_HINT: Record<SalesOrderPaymentTerms, string> = {
  CREDIT: "Routes to the Approval Inbox and checks the customer's available credit.",
  CASH: "Confirms on submit, unless the order carries a special discount.",
};

interface SalesOrderPaymentTermsFieldProps {
  idPrefix: string;
  value: SalesOrderPaymentTerms;
  onChange: (terms: SalesOrderPaymentTerms) => void;
  disabled?: boolean;
}

/**
 * Reusable Payment Terms segmented control + routing hint shared by Create
 * Sales Order and Edit Draft Sales Order.
 */
export function SalesOrderPaymentTermsField({
  idPrefix,
  value,
  onChange,
  disabled = false,
}: SalesOrderPaymentTermsFieldProps) {
  const termsLabelId = `${idPrefix}-payment-terms-label`;

  return (
    <ErpFormField
      label={<span id={termsLabelId}>Payment Terms</span>}
      required
      hint={PAYMENT_TERMS_HINT[value]}
    >
      <ErpSegmentedControl
        id={`${idPrefix}-payment-terms`}
        ariaLabelledBy={termsLabelId}
        options={PAYMENT_TERMS_OPTIONS}
        value={value}
        onChange={onChange}
        disabled={disabled}
      />
    </ErpFormField>
  );
}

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
  paymentTermsType: SalesOrderPaymentTerms;
  onPaymentTermsChange: (terms: SalesOrderPaymentTerms) => void;
  grandTotal: number;
}

/**
 * "Customer & Order Terms" section of the Sales Order create sheet.
 */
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
  grandTotal,
}: SalesOrderDetailsSectionProps) {
  return (
    <ErpSplitFormSection
      title="Customer & Order Terms"
      description="Choose the fulfilling branch, payment terms, and the customer."
    >
      <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
        <ErpBranchScopeField
          id={`${idPrefix}-branch`}
          variant="sheet"
          isAllBranchesScope={isAllBranchesScope}
          effectiveBranchId={effectiveBranchId}
          effectiveBranch={effectiveBranch}
          activeBranches={branches}
          onChange={onBranchChange}
        />

        <SalesOrderPaymentTermsField
          idPrefix={idPrefix}
          value={paymentTermsType}
          onChange={onPaymentTermsChange}
        />

        <SalesCustomerField
          idPrefix={idPrefix}
          variant="sheet"
          customers={customers}
          customerId={customerId}
          selectedCustomer={selectedCustomer}
          onCustomerChange={onCustomerChange}
          creditCheckTotal={paymentTermsType === "CREDIT" ? grandTotal : undefined}
        />
      </div>
    </ErpSplitFormSection>
  );
}

interface SalesOrderPricingSectionProps {
  idPrefix: string;
  hasSpecialDiscount: boolean;
  hasLineDiscount: boolean;
  onSpecialDiscountChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
}

/**
 * Pricing exception flag. Line-level discounts force the flag on, since they
 * always need approval.
 */
export function SalesOrderPricingSection({
  idPrefix,
  hasSpecialDiscount,
  hasLineDiscount,
  onSpecialDiscountChange,
  disabled = false,
  className,
}: SalesOrderPricingSectionProps) {
  return (
    <ErpSplitFormSection
      title="Pricing Approval"
      description="Negotiated prices outside the price list go through approval."
      className={className}
    >
      <ErpSwitchField
        id={`${idPrefix}-special-discount`}
        label="Special discount / price exception"
        badge={
          hasLineDiscount ? (
            <ErpStatusBadge tone="surface" className="px-2 text-[10px] font-medium">
              Set by line discount
            </ErpStatusBadge>
          ) : null
        }
        description={
          hasLineDiscount
            ? "On because one or more items carry a discount. The order will route through the Approval Inbox, even on Cash terms."
            : "Turn on when this order carries negotiated terms. It will route through the Approval Inbox, even on Cash terms."
        }
        checked={hasSpecialDiscount || hasLineDiscount}
        disabled={disabled || hasLineDiscount}
        onCheckedChange={onSpecialDiscountChange}
      />
    </ErpSplitFormSection>
  );
}
