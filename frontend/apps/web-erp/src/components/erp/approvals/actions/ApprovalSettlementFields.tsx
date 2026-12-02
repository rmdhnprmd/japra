import { ErpCheckboxField, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";

interface ApprovalSettlementFieldsProps {
  includeSettlement: boolean;
  settlementAccount: string;
  settlementDate: string;
  settlementRef: string;
  onToggle: (checked: boolean) => void;
  onAccountChange: (value: string) => void;
  onDateChange: (value: string) => void;
  onRefChange: (value: string) => void;
}

export function ApprovalSettlementFields({
  includeSettlement,
  settlementAccount,
  settlementDate,
  settlementRef,
  onToggle,
  onAccountChange,
  onDateChange,
  onRefChange,
}: ApprovalSettlementFieldsProps) {
  return (
    <div className="space-y-2 border-t border-line pt-2">
      <ErpCheckboxField
        checked={includeSettlement}
        onChange={(e) => onToggle(e.target.checked)}
        label="Include Cash/Bank Disbursement Form (Executive Emergency Settlement)"
        labelClassName="text-[11.5px] font-medium"
      />
      {includeSettlement ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <ErpInput
            type="text"
            sizeVariant="compact"
            noMargin
            value={settlementAccount}
            onChange={(e) => onAccountChange(e.target.value)}
            placeholder="Branch Cash/Bank Account"
            className="border-line bg-surface-2 text-xs"
          />
          <ErpInput
            type="date"
            sizeVariant="compact"
            noMargin
            value={settlementDate}
            onChange={(e) => onDateChange(e.target.value)}
            className="border-line bg-surface-2 text-xs"
          />
          <ErpInput
            type="text"
            sizeVariant="compact"
            noMargin
            value={settlementRef}
            onChange={(e) => onRefChange(e.target.value)}
            placeholder="Bank Transfer Reference Number"
            className="border-line bg-surface-2 text-xs sm:col-span-2"
          />
        </div>
      ) : null}
    </div>
  );
}
