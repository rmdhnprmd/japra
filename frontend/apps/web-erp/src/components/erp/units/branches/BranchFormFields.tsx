"use client";

import {
  ErpFormField,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { BRANCH_TAX_SCHEMES, BRANCH_TIMEZONES } from "./branchOptions";

interface BaseFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
}

export function BranchNameField({
  id,
  value,
  onChange,
  placeholder,
  maxLength = 120,
}: BaseFieldProps & { placeholder?: string; maxLength?: number }) {
  return (
    <ErpFormField htmlFor={id} label="Branch Name" size="compact" labelTone="muted" required>
      <ErpInput
        id={id}
        type="text"
        required
        maxLength={maxLength}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
    </ErpFormField>
  );
}

export function BranchAddressField({
  id,
  value,
  onChange,
  label = "Branch Address",
  multiline = false,
  placeholder = "Jl. Kemang Raya No. 10, Jakarta Selatan",
}: BaseFieldProps & { label?: string; multiline?: boolean; placeholder?: string }) {
  return (
    <ErpFormField htmlFor={id} label={label} size="compact" labelTone="muted">
      {multiline ? (
        <ErpTextarea
          id={id}
          rows={2}
          maxLength={500}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
        />
      ) : (
        <ErpInput
          id={id}
          type="text"
          maxLength={500}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
        />
      )}
    </ErpFormField>
  );
}

export function BranchPhoneField({
  id,
  value,
  onChange,
  label = "Phone Number",
}: BaseFieldProps & { label?: string }) {
  return (
    <ErpFormField htmlFor={id} label={label} size="compact" labelTone="muted">
      <ErpInput
        id={id}
        type="text"
        maxLength={40}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="+62 21 555-0199"
      />
    </ErpFormField>
  );
}

export function BranchTimezoneField({ id, value, onChange }: BaseFieldProps) {
  return (
    <ErpFormField htmlFor={id} label="Timezone" size="compact" labelTone="muted">
      <ErpSelect id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {BRANCH_TIMEZONES.map((tz) => (
          <option key={tz.value} value={tz.value}>
            {tz.label}
          </option>
        ))}
      </ErpSelect>
    </ErpFormField>
  );
}

export function BranchTaxSchemeField({
  id,
  value,
  onChange,
  labelMode = "default",
}: BaseFieldProps & { labelMode?: "create" | "default" }) {
  return (
    <ErpFormField htmlFor={id} label="Tax Scheme" size="compact" labelTone="muted">
      <ErpSelect id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {BRANCH_TAX_SCHEMES.map((scheme) => (
          <option key={scheme.value} value={scheme.value}>
            {labelMode === "create" ? scheme.createLabel : scheme.label}
          </option>
        ))}
      </ErpSelect>
    </ErpFormField>
  );
}
