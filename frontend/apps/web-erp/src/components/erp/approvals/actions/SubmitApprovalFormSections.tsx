"use client";

import {
  ERP_SPLIT_INPUT_CLASS,
  ERP_SPLIT_TEXTAREA_CLASS,
  ErpSplitFormCanvas,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpAffixedInput,
  ErpFormField,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import {
  APPROVAL_SUBJECT_GROUPS,
  APPROVAL_SUMMARY_MAX_LENGTH,
  type ApprovalSubjectMeta,
} from "./submitApprovalConfig";

interface SubmitApprovalFormSectionsProps {
  subjectType: string;
  onSubjectTypeChange: (value: string) => void;
  reference: string;
  onReferenceChange: (value: string) => void;
  amount: string;
  onAmountChange: (value: string) => void;
  summary: string;
  onSummaryChange: (value: string) => void;
  subjectMeta: ApprovalSubjectMeta;
  parsedAmount: number;
  isAmountValid: boolean;
  submitting: boolean;
}

export function SubmitApprovalFormSections({
  subjectType,
  onSubjectTypeChange,
  reference,
  onReferenceChange,
  amount,
  onAmountChange,
  summary,
  onSummaryChange,
  subjectMeta,
  parsedAmount,
  isAmountValid,
  submitting,
}: SubmitApprovalFormSectionsProps) {
  return (
    <ErpSplitFormCanvas className="px-5 py-5 sm:px-7 sm:py-6 lg:px-7 lg:py-6">
      <section className="py-5 first:pt-0">
        <div className="grid gap-4 sm:grid-cols-2">
          <ErpFormField htmlFor="submit-approval-type" label="Transaction Type">
            <ErpSelect
              id="submit-approval-type"
              rounded="xl"
              noMargin
              disabled={submitting}
              value={subjectType}
              onChange={(e) => onSubjectTypeChange(e.target.value)}
              className={ERP_SPLIT_INPUT_CLASS}
            >
              {APPROVAL_SUBJECT_GROUPS.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.types.map((st) => (
                    <option key={st} value={st}>
                      {formatEnumLabel(st)}
                    </option>
                  ))}
                </optgroup>
              ))}
            </ErpSelect>
          </ErpFormField>

          <ErpFormField
            htmlFor="submit-approval-ref"
            label="Reference Number"
            labelAction={<span className="text-[11px] font-normal text-muted">Optional</span>}
          >
            <ErpInput
              id="submit-approval-ref"
              type="text"
              mono
              rounded="xl"
              noMargin
              disabled={submitting}
              value={reference}
              onChange={(e) => onReferenceChange(e.target.value)}
              placeholder={subjectMeta.refPlaceholder}
              className={ERP_SPLIT_INPUT_CLASS}
            />
          </ErpFormField>
        </div>
      </section>

      <section className="space-y-4 py-5 last:pb-0">
        <ErpFormField
          htmlFor="submit-approval-amount"
          label="Amount (IDR)"
          required
          labelAction={
            isAmountValid ? (
              <span className="font-mono text-[11.5px] font-medium tabular-nums text-muted">
                {formatIdr(parsedAmount)}
              </span>
            ) : null
          }
        >
          <ErpAffixedInput
            id="submit-approval-amount"
            type="number"
            min={0}
            step="any"
            required
            disabled={submitting}
            value={amount}
            onChange={(e) => onAmountChange(e.target.value)}
            prefix="Rp"
            containerClassName="mt-1.5 h-11 gap-2 rounded-xl border-line-strong/80 bg-surface px-3.5 shadow-2xs"
            inputClassName="text-[15px] font-semibold tabular-nums"
          />
        </ErpFormField>

        <ErpFormField
          htmlFor="submit-approval-summary"
          label="Document Summary"
          required
          labelAction={
            <span className="font-mono text-[11px] tabular-nums text-muted">
              {summary.length}/{APPROVAL_SUMMARY_MAX_LENGTH}
            </span>
          }
        >
          <ErpTextarea
            id="submit-approval-summary"
            rows={3}
            required
            maxLength={APPROVAL_SUMMARY_MAX_LENGTH}
            rounded="xl"
            noMargin
            disabled={submitting}
            value={summary}
            onChange={(e) => onSummaryChange(e.target.value)}
            placeholder={subjectMeta.summaryPlaceholder}
            className={ERP_SPLIT_TEXTAREA_CLASS}
          />
        </ErpFormField>
      </section>
    </ErpSplitFormCanvas>
  );
}
