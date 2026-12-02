"use client";

import { ErpAffixedInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { formatGroupedDigits } from "./approvalRuleDraftUtils";

const NUMBER_INPUT_NO_SPINNER_CLASS =
  "text-center [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";

interface RuleCellProps {
  ariaLabel: string;
  value: string;
  onChange: (value: string) => void;
  containerClassName?: string;
}

export function RuleLimitInput({
  ariaLabel,
  value,
  onChange,
  containerClassName = "ml-auto w-[132px] gap-1.5",
}: RuleCellProps) {
  return (
    <ErpAffixedInput
      aria-label={ariaLabel}
      prefix="Rp"
      inputMode="numeric"
      value={formatGroupedDigits(value)}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))}
      containerClassName={containerClassName}
      inputClassName="text-right"
    />
  );
}

export function RuleSlaInput({
  ariaLabel,
  value,
  onChange,
  containerClassName = "mx-auto w-[72px] gap-1",
}: RuleCellProps) {
  return (
    <ErpAffixedInput
      aria-label={ariaLabel}
      type="number"
      min={1}
      max={14}
      suffix="bd"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      containerClassName={containerClassName}
      inputClassName={NUMBER_INPUT_NO_SPINNER_CLASS}
    />
  );
}

export function RuleLimitCell(props: RuleCellProps) {
  return (
    <td className="px-2.5 py-3.5">
      <RuleLimitInput {...props} />
    </td>
  );
}

export function RuleSlaCell(props: RuleCellProps) {
  return (
    <td className="px-2.5 py-3.5">
      <RuleSlaInput {...props} />
    </td>
  );
}
