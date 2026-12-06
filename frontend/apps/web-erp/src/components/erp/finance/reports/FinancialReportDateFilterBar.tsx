"use client";

import {
  ErpButton,
  ErpFormField,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";

interface FinancialReportDateFilterBarProps {
  mode: "RANGE" | "AS_OF";
  dateFrom: string;
  dateTo: string;
  asOfDate: string;
  onDateFromChange: (value: string) => void;
  onDateToChange: (value: string) => void;
  onAsOfDateChange: (value: string) => void;
  onReset: () => void;
}

export function FinancialReportDateFilterBar({
  mode,
  dateFrom,
  dateTo,
  asOfDate,
  onDateFromChange,
  onDateToChange,
  onAsOfDateChange,
  onReset,
}: FinancialReportDateFilterBarProps) {
  const hasActiveFilter = mode === "AS_OF" ? Boolean(asOfDate) : Boolean(dateFrom || dateTo);

  return (
    <div className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface p-3.5">
      {mode === "AS_OF" ? (
        <ErpFormField htmlFor="report-as-of-date" label="As of Date">
          <ErpInput
            id="report-as-of-date"
            name="as_of_date"
            type="date"
            sizeVariant="compact"
            value={asOfDate}
            onChange={(e) => onAsOfDateChange(e.target.value)}
          />
        </ErpFormField>
      ) : (
        <>
          <ErpFormField htmlFor="report-date-from" label="Date From">
            <ErpInput
              id="report-date-from"
              name="date_from"
              type="date"
              sizeVariant="compact"
              value={dateFrom}
              onChange={(e) => onDateFromChange(e.target.value)}
            />
          </ErpFormField>
          <ErpFormField htmlFor="report-date-to" label="Date To">
            <ErpInput
              id="report-date-to"
              name="date_to"
              type="date"
              sizeVariant="compact"
              value={dateTo}
              onChange={(e) => onDateToChange(e.target.value)}
            />
          </ErpFormField>
        </>
      )}
      {hasActiveFilter ? (
        <ErpButton type="button" variant="secondary" size="sm" onClick={onReset}>
          Reset Dates
        </ErpButton>
      ) : null}
    </div>
  );
}
