"use client";

import { FileSpreadsheet, Info, Plus } from "lucide-react";
import { formatYearMonth } from "@/components/erp/finance/periods-claims/formatPeriodMonth";
import {
  ErpDocumentSummarySidebar,
  ErpFormAsideNotice,
} from "@/components/erp/shared/documents/ErpDocumentSummary";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { formatIdr } from "@/lib/workspace/formatters";

interface TaxAmendmentSummarySidebarProps {
  branchName: string;
  originalPeriod: string;
  amendedPeriod: string;
  taxTypeLabel: string;
  parsedDpp: number;
  parsedTax: number;
  submitting: boolean;
}

export function TaxAmendmentSummarySidebar({
  branchName,
  originalPeriod,
  amendedPeriod,
  taxTypeLabel,
  parsedDpp,
  parsedTax,
  submitting,
}: TaxAmendmentSummarySidebarProps) {
  return (
    <ErpDocumentSummarySidebar
      icon={FileSpreadsheet}
      title="Amendment Summary"
      rows={[
        {
          label: "Branch",
          value: branchName,
        },
        {
          label: "Original Period",
          value: formatYearMonth(originalPeriod.trim(), "—"),
        },
        {
          label: "Amended Period",
          value: amendedPeriod.trim()
            ? formatYearMonth(amendedPeriod.trim(), "Current Period")
            : "Current Period",
        },
        {
          label: "Tax Type",
          value: taxTypeLabel,
        },
        {
          label: "DPP",
          mono: true,
          value: formatIdr(parsedDpp),
        },
        {
          label: "Tax Amount",
          mono: true,
          value: formatIdr(parsedTax),
        },
      ]}
      cancelHref="/finance/periods?tab=SPT"
      actions={
        <ErpButton
          type="submit"
          size="lg"
          rounded="xl"
          fullWidth
          disabled={submitting}
          className="gap-2"
        >
          <Plus className="size-3.5" aria-hidden />
          <span>
            {submitting ? "Creating Draft..." : "Create Tax Amendment Draft"}
          </span>
        </ErpButton>
      }
      asideNotice={
        <ErpFormAsideNotice icon={Info} title="Filing Workflow">
          Drafted Tax Amendment (SPT Pembetulan) records can be exported to CSV
          for tax reporting and then marked as filed once the BPE receipt number
          is issued.
        </ErpFormAsideNotice>
      }
    />
  );
}
