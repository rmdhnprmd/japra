import type { OpeningBalanceSubmissionDto } from "@japra/api-contract";
import { ArrowRight, Scale } from "lucide-react";
import Link from "next/link";
import { pluralize } from "@/components/erp/finance/coa/coaUtils";
import { ErpLedgerPanel } from "@/components/erp/shared/ui/ErpLedgerPanel";
import { ErpSectionHeader } from "@/components/erp/shared/ui/ErpSectionHeader";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import {
  formatDateId,
  formatEnumLabel,
  formatIdr,
} from "@/lib/workspace/formatters";

interface OpeningBalanceSubmissionsCardProps {
  submissions: OpeningBalanceSubmissionDto[];
}

/**
 * Hairline-divided ledger queue of recent Opening Balance submissions routed
 * against 3999 Opening Balance Equity into the Approval Inbox.
 */
export function OpeningBalanceSubmissionsCard({
  submissions,
}: OpeningBalanceSubmissionsCardProps) {
  if (submissions.length === 0) return null;

  return (
    <section className="space-y-4" aria-labelledby="coa-opening-balances-heading">
      <ErpSectionHeader
        id="coa-opening-balances-heading"
        title="Opening balance submissions"
        description="Balanced against 3999 Opening Balance Equity and routed to the Approval Inbox."
        meta={pluralize(submissions.length, "submission")}
      />

      <ErpLedgerPanel>
        <ul className="divide-y divide-line">
          {submissions.map((submission) => {
            const metaParts = [
              submission.branch_name,
              submission.maker_name ? `Maker ${submission.maker_name}` : null,
              submission.created_at ? formatDateId(submission.created_at) : null,
            ].filter(Boolean);

            return (
              <li key={submission.id}>
                <Link
                  href={`/approvals/${submission.id}`}
                  className="group grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3.5 transition-colors duration-150 hover:bg-surface-2/40 sm:gap-x-4 sm:px-5 sm:py-4"
                >
                  <span className="grid size-8 place-items-center rounded-[var(--erp-r-squircle)] border border-line bg-surface-2/60 text-muted sm:size-9">
                    <Scale className="size-4" strokeWidth={1.75} aria-hidden />
                  </span>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      {submission.subject_reference ? (
                        <span className="font-mono text-[12.5px] font-semibold text-ink transition-colors group-hover:text-accent">
                          {submission.subject_reference}
                        </span>
                      ) : null}
                      <span className="truncate text-sm font-medium text-ink transition-colors group-hover:text-accent">
                        {submission.subject_summary ?? "Opening balance submission"}
                      </span>
                    </div>
                    {metaParts.length > 0 ? (
                      <p className="mt-0.5 truncate text-xs text-muted">
                        {metaParts.join(" · ")}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-3">
                    <ErpStatusBadge
                      tone={resolveErpStatusTone(submission.status)}
                      mono={false}
                      className="hidden sm:inline-flex"
                    >
                      {formatEnumLabel(submission.status)}
                    </ErpStatusBadge>
                    <span className="text-right font-mono text-sm font-semibold tabular-nums text-ink sm:text-[15px]">
                      {formatIdr(submission.amount)}
                    </span>
                    <ArrowRight
                      className="size-3.5 text-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-accent"
                      aria-hidden
                    />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </ErpLedgerPanel>
    </section>
  );
}
