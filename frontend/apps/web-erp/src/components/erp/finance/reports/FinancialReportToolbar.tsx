"use client";

import { FileDown, FileSpreadsheet } from "lucide-react";
import {
  type AsOfDatePreset,
  type DateRangePreset,
  detectActiveAsOfPreset,
  detectActiveRangePreset,
} from "@/components/erp/finance/reports/reportUtils";
import {
  ErpButton,
  ErpInput,
  ErpSegmentedControl,
  type ErpSegmentedOption,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSearchInput } from "@/components/erp/shared/forms/ErpSearchInput";
import { ErpRefreshButton } from "@/components/erp/shared/ui/ErpRefreshButton";

const RANGE_PRESET_OPTIONS: ReadonlyArray<ErpSegmentedOption<DateRangePreset>> = [
  { value: "ALL", label: "All" },
  { value: "THIS_MONTH", label: "This Month" },
  { value: "LAST_MONTH", label: "Last Month" },
  { value: "YTD", label: "YTD" },
];

const AS_OF_PRESET_OPTIONS: ReadonlyArray<ErpSegmentedOption<AsOfDatePreset>> = [
  { value: "ALL", label: "All" },
  { value: "TODAY", label: "Today" },
  { value: "LAST_MONTH_END", label: "Last Month End" },
];

interface FinancialReportToolbarProps {
  mode: "RANGE" | "AS_OF";
  timezone?: string | null;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  dateFrom: string;
  dateTo: string;
  asOfDate: string;
  onDateFromChange: (value: string) => void;
  onDateToChange: (value: string) => void;
  onAsOfDateChange: (value: string) => void;
  onSelectRangePreset: (preset: DateRangePreset) => void;
  onSelectAsOfPreset: (preset: AsOfDatePreset) => void;
  onResetDates: () => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  onExportCsv: () => void;
  canExportCsv: boolean;
  exportingCsv: boolean;
  onExportPdf: () => void;
  canExportPdf: boolean;
  searchPlaceholder?: string;
}

/**
 * Flat, quiet utility toolbar for filtering financial statements by account,
 * date range / cutoff, quick period presets, and manual refresh.
 */
export function FinancialReportToolbar({
  mode,
  timezone,
  searchQuery,
  onSearchQueryChange,
  dateFrom,
  dateTo,
  asOfDate,
  onDateFromChange,
  onDateToChange,
  onAsOfDateChange,
  onSelectRangePreset,
  onSelectAsOfPreset,
  onResetDates,
  onRefresh,
  isRefreshing,
  onExportCsv,
  canExportCsv,
  exportingCsv,
  onExportPdf,
  canExportPdf,
  searchPlaceholder = "Filter by account code or name...",
}: FinancialReportToolbarProps) {
  const hasActiveDateFilter = mode === "AS_OF" ? Boolean(asOfDate) : Boolean(dateFrom || dateTo);
  const activeRangePreset =
    mode === "RANGE" ? detectActiveRangePreset(dateFrom, dateTo, timezone) : null;
  const activeAsOfPreset =
    mode === "AS_OF" ? detectActiveAsOfPreset(asOfDate, timezone) : null;

  return (
    <div className="flex flex-col gap-3.5 border-b border-line pb-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <ErpSearchInput
          id="report-account-search"
          name="report_account_search"
          aria-label="Filter accounts by code or name"
          placeholder={searchPlaceholder}
          value={searchQuery}
          onChange={(e) => onSearchQueryChange(e.target.value)}
          containerClassName="w-full sm:max-w-xs"
        />

        <div className="flex flex-wrap items-center gap-2.5">
          {mode === "AS_OF" ? (
            <label
              htmlFor="report-as-of-date"
              className="flex items-center gap-2 text-xs text-muted"
            >
              <span className="shrink-0">As of</span>
              <ErpInput
                id="report-as-of-date"
                name="as_of_date"
                type="date"
                sizeVariant="compact"
                noMargin
                value={asOfDate}
                onChange={(e) => onAsOfDateChange(e.target.value)}
                className="w-36"
              />
            </label>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="report-date-from"
                className="flex items-center gap-2 text-xs text-muted"
              >
                <span className="shrink-0">From</span>
                <ErpInput
                  id="report-date-from"
                  name="date_from"
                  type="date"
                  sizeVariant="compact"
                  noMargin
                  value={dateFrom}
                  onChange={(e) => onDateFromChange(e.target.value)}
                  className="w-36"
                />
              </label>
              <label
                htmlFor="report-date-to"
                className="flex items-center gap-2 text-xs text-muted"
              >
                <span className="shrink-0">To</span>
                <ErpInput
                  id="report-date-to"
                  name="date_to"
                  type="date"
                  sizeVariant="compact"
                  noMargin
                  value={dateTo}
                  onChange={(e) => onDateToChange(e.target.value)}
                  className="w-36"
                />
              </label>
            </div>
          )}

          {hasActiveDateFilter ? (
            <ErpButton type="button" variant="ghost" size="sm" onClick={onResetDates}>
              Reset
            </ErpButton>
          ) : null}

          <ErpRefreshButton
            refreshing={isRefreshing}
            onClick={onRefresh}
            size="sm"
            ariaLabel="Refresh financial report"
          />

          <ErpButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={onExportCsv}
            disabled={!canExportCsv || exportingCsv}
            aria-label="Export financial report as CSV"
          >
            <FileSpreadsheet className="size-3.5" aria-hidden />
            {exportingCsv ? "Exporting..." : "Export CSV"}
          </ErpButton>

          <ErpButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={onExportPdf}
            disabled={!canExportPdf}
            aria-label="Preview and export financial report as PDF"
          >
            <FileDown className="size-3.5" aria-hidden />
            Export PDF
          </ErpButton>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        {mode === "RANGE" ? (
          <ErpSegmentedControl<DateRangePreset | "">
            id="report-range-presets"
            ariaLabel="Quick date range presets"
            size="sm"
            className="w-full sm:w-auto"
            options={RANGE_PRESET_OPTIONS}
            value={activeRangePreset ?? ""}
            onChange={(next) => {
              if (next) onSelectRangePreset(next);
            }}
          />
        ) : (
          <ErpSegmentedControl<AsOfDatePreset | "">
            id="report-as-of-presets"
            ariaLabel="Quick as-of date presets"
            size="sm"
            className="w-full sm:w-auto"
            options={AS_OF_PRESET_OPTIONS}
            value={activeAsOfPreset ?? ""}
            onChange={(next) => {
              if (next) onSelectAsOfPreset(next);
            }}
          />
        )}
      </div>
    </div>
  );
}
