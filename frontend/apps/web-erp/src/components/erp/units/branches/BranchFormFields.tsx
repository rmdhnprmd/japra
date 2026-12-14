"use client";

import {
  ErpFormField,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  BRANCH_ADDON_MODULES,
  BRANCH_TAX_SCHEMES,
  BRANCH_TIMEZONES,
} from "./branchOptions";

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

interface BranchAddonModulesFieldProps {
  idPrefix: string;
  selectedAddons: readonly string[];
  allowedAddons?: readonly string[];
  onToggle: (moduleCode: string) => void;
  disabled?: boolean;
}

export function BranchAddonModulesField({
  idPrefix,
  selectedAddons,
  allowedAddons,
  onToggle,
  disabled = false,
}: BranchAddonModulesFieldProps) {
  const selectedSet = new Set(selectedAddons.map((code) => code.toUpperCase()));
  const allowedSet = allowedAddons
    ? new Set(allowedAddons.map((code) => code.toUpperCase()))
    : null;

  return (
    <fieldset className="space-y-1.5">
      <legend className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
        Active Add-on Modules
      </legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {BRANCH_ADDON_MODULES.map((addon) => {
          const isChecked = selectedSet.has(addon.code);
          const isAllowed = !allowedSet || allowedSet.has(addon.code);
          const isDisabled = disabled || (!isAllowed && !isChecked);
          const inputId = `${idPrefix}-${addon.code.toLowerCase()}`;

          return (
            <label
              key={addon.code}
              htmlFor={inputId}
              className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs transition-colors ${
                isChecked
                  ? "border-accent/40 bg-bg text-ink"
                  : "border-line bg-surface text-muted"
              } ${isDisabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:border-accent/30 hover:text-ink"}`}
            >
              <span className="flex min-w-0 items-center gap-2">
                <input
                  id={inputId}
                  type="checkbox"
                  checked={isChecked}
                  disabled={isDisabled}
                  onChange={() => onToggle(addon.code)}
                  className="size-3.5 shrink-0 rounded border-line accent-accent"
                />
                <span className="truncate font-medium">{addon.label}</span>
              </span>
              {!isAllowed ? (
                <span className="shrink-0 rounded border border-line bg-bg px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted">
                  Business+
                </span>
              ) : null}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
