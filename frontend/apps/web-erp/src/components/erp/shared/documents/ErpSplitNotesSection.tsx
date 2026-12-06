"use client";

import type { ReactNode } from "react";
import {
  ERP_SPLIT_TEXTAREA_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";

interface ErpSplitNotesSectionProps {
  id: string;
  title: ReactNode;
  description?: ReactNode;
  label: ReactNode;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  maxLength?: number;
  rows?: number;
  disabled?: boolean;
  className?: string;
}

/**
 * Notes / free-text terms section for `ErpSplitCreateShell` document sheets,
 * with a live character counter instead of a static length hint.
 */
export function ErpSplitNotesSection({
  id,
  title,
  description,
  label,
  placeholder,
  value,
  onChange,
  maxLength = 1000,
  rows = 3,
  disabled = false,
  className,
}: ErpSplitNotesSectionProps) {
  return (
    <ErpSplitFormSection
      title={title}
      description={description}
      className={className}
    >
      <ErpFormField
        htmlFor={id}
        label={label}
        labelAction={
          <span className="font-mono text-[11px] text-muted tabular-nums" aria-live="polite">
            {value.length.toLocaleString("id-ID")} / {maxLength.toLocaleString("id-ID")}
          </span>
        }
      >
        <ErpTextarea
          id={id}
          name="notes"
          rows={rows}
          maxLength={maxLength}
          noMargin
          disabled={disabled}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={ERP_SPLIT_TEXTAREA_CLASS}
        />
      </ErpFormField>
    </ErpSplitFormSection>
  );
}
