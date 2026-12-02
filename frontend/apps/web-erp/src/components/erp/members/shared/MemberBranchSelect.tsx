"use client";

import { ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import type { ActiveBranchOption } from "../types";

interface MemberBranchSelectProps {
  id: string;
  branches: ActiveBranchOption[];
  value: string;
  onChange: (branchId: string) => void;
  placeholder?: string;
  /** Keeps the placeholder visible but not selectable. */
  placeholderDisabled?: boolean;
  excludeBranchId?: string | null;
  required?: boolean;
}

/** Active branch dropdown, labelled "Unit > Branch (CODE)". */
export function MemberBranchSelect({
  id,
  branches,
  value,
  onChange,
  placeholder,
  placeholderDisabled = false,
  excludeBranchId,
  required,
}: MemberBranchSelectProps) {
  return (
    <ErpSelect
      id={id}
      required={required}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {placeholder !== undefined ? (
        <option value="" disabled={placeholderDisabled}>
          {placeholder}
        </option>
      ) : null}
      {branches
        .filter((b) => b.id !== excludeBranchId)
        .map((b) => (
          <option key={b.id} value={b.id}>
            {b.unitName} &gt; {b.name} ({b.code})
          </option>
        ))}
    </ErpSelect>
  );
}
