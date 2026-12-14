"use client";

import type { PayrollBatchDto } from "@japra/api-contract";
import { ErpFormField, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { formatIdr } from "@/lib/workspace/formatters";

export type FailedPayoutEdit = {
  bank_code: string;
  bank_account_number: string;
  bank_account_holder: string;
};

export type FailedPayoutItem = NonNullable<PayrollBatchDto["payout_batch"]>["items"][number];

export function buildDefaultPayoutEdit(item: FailedPayoutItem): FailedPayoutEdit {
  return {
    bank_code: item.bank_code,
    bank_account_number: item.account_number,
    bank_account_holder: item.account_holder_name,
  };
}

export function FailedPayoutItemCard({
  item,
  value,
  onChange,
}: {
  item: FailedPayoutItem;
  value: FailedPayoutEdit;
  onChange: (patch: Partial<FailedPayoutEdit>) => void;
}) {
  return (
    <li className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="min-w-0">
          <p className="font-semibold text-ink">{item.account_holder_name}</p>
          {item.failure_code ? (
            <p className="mt-0.5 font-mono text-[10.5px] text-danger">{item.failure_code}</p>
          ) : null}
        </div>
        <span className="font-mono font-semibold tabular-nums text-danger">
          {formatIdr(item.amount)}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <ErpFormField htmlFor={`retry-bank-${item.id}`} label="Bank Code" size="compact">
          <ErpInput
            id={`retry-bank-${item.id}`}
            type="text"
            required
            sizeVariant="compact"
            value={value.bank_code}
            onChange={(e) => onChange({ bank_code: e.target.value })}
            placeholder="BCA / BRI"
          />
        </ErpFormField>
        <ErpFormField htmlFor={`retry-acct-${item.id}`} label="Account Number" size="compact">
          <ErpInput
            id={`retry-acct-${item.id}`}
            type="text"
            required
            mono
            sizeVariant="compact"
            value={value.bank_account_number}
            onChange={(e) => onChange({ bank_account_number: e.target.value })}
            placeholder="Account number"
          />
        </ErpFormField>
        <ErpFormField htmlFor={`retry-holder-${item.id}`} label="Account Holder" size="compact">
          <ErpInput
            id={`retry-holder-${item.id}`}
            type="text"
            required
            sizeVariant="compact"
            value={value.bank_account_holder}
            onChange={(e) => onChange({ bank_account_holder: e.target.value })}
            placeholder="Recipient name"
          />
        </ErpFormField>
      </div>
    </li>
  );
}
