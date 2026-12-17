import {
  ErpSummaryBreakdown,
  ErpSummaryStrip,
  type ErpSummaryFigure,
} from "@/components/erp/shared/ui/ErpSummaryStrip";
import { formatIdr, pluralize } from "@/lib/workspace/formatters";
import type { SalesInvoicesSummaryDto } from "@/lib/workspace/client/salesInvoicesClient";

const CURRENT_COLOR = "var(--text)";
const OVERDUE_COLOR = "var(--muted)";

interface SalesInvoicesSummaryStripProps {
  summary: SalesInvoicesSummaryDto;
  className?: string;
}

/**
 * Branch-scoped accounts receivable summary: open AR balance split between
 * current and overdue receivables, plus overdue, draft, and collected cues.
 */
export function SalesInvoicesSummaryStrip({
  summary,
  className,
}: SalesInvoicesSummaryStripProps) {
  const canChart =
    summary.open_balance > 0 &&
    summary.current_balance >= 0 &&
    summary.overdue_balance >= 0;

  const figures: ErpSummaryFigure[] = [
    {
      key: "overdue",
      label: "Overdue",
      value: summary.overdue_count,
      tone: summary.overdue_count > 0 ? "danger" : "default",
      hint:
        summary.overdue_count === 0
          ? "No invoices past due"
          : `${formatIdr(summary.overdue_balance)} past due`,
    },
    {
      key: "drafts",
      label: "Drafts",
      value: summary.draft_count,
      tone: "default",
      hint:
        summary.draft_count === 0
          ? "All invoices issued"
          : `${formatIdr(summary.draft_amount)} awaiting issue`,
    },
    {
      key: "collected",
      label: "Collected",
      value: formatIdr(summary.collected_amount),
      tone: summary.collected_amount > 0 ? "positive" : "default",
      hint: `${summary.paid_count} settled · ${summary.partially_paid_count} partial`,
    },
  ];

  return (
    <ErpSummaryStrip
      ariaLabel="Sales invoices and AR summary"
      className={className}
      primary={{
        label: "Open AR balance",
        value: formatIdr(summary.open_balance),
        hint:
          summary.open_count === 0
            ? "All issued invoices settled in this branch scope"
            : `Across ${pluralize(summary.open_count, "open invoice")} in this branch scope`,
        children: canChart ? (
          <ErpSummaryBreakdown
            total={summary.open_balance}
            items={[
              {
                key: "current",
                label: "Current",
                value: summary.current_balance,
                color: CURRENT_COLOR,
              },
              {
                key: "overdue",
                label: "Overdue",
                value: summary.overdue_balance,
                color: OVERDUE_COLOR,
              },
            ]}
          />
        ) : null,
      }}
      figures={figures}
    />
  );
}
