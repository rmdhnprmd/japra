"use client";

import { ErpAffixedInput } from "@/components/erp/shared/ErpFormPrimitives";
import { formatGroupedDigits } from "./approvalRuleDraftUtils";

const NUMBER_INPUT_NO_SPINNER_CLASS =
  "text-center [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";

interface RuleCellProps {
  ariaLabel: string;
  value: string;
  onChange: (value: string) => void;
}

export function RuleLimitCell({ ariaLabel, value, onChange }: RuleCellProps) {
  return (
    <td className="px-2.5 py-3.5">
      <ErpAffixedInput
        aria-label={ariaLabel}
        prefix="Rp"
        inputMode="numeric"
        value={formatGroupedDigits(value)}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))}
        containerClassName="ml-auto w-[132px] gap-1.5"
        inputClassName="text-right"
      />
    </td>
  );
}

export function RuleSlaCell({ ariaLabel, value, onChange }: RuleCellProps) {
  return (
    <td className="px-2.5 py-3.5">
      <ErpAffixedInput
        aria-label={ariaLabel}
        type="number"
        min={1}
        max={14}
        suffix="bd"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        containerClassName="mx-auto w-[72px] gap-1"
        inputClassName={NUMBER_INPUT_NO_SPINNER_CLASS}
      />
    </td>
  );
}
