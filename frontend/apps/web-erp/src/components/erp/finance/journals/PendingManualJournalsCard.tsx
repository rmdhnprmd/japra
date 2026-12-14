import type { PendingManualJournalApprovalDto } from "@japra/api-contract";
import { ArrowRight, FileClock } from "lucide-react";
import Link from "next/link";
import { pluralize } from "@/components/erp/finance/journals/journalUtils";
import { ErpLedgerPanel } from "@/components/erp/shared/ui/ErpLedgerPanel";
import { ErpSectionHeader } from "@/components/erp/shared/ui/ErpSectionHeader";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface PendingManualJournalsCardProps {
  items: PendingManualJournalApprovalDto[];
}

/**
 * Hairline-divided queue of manual journal drafts awaiting review in the
 * Approval Inbox before posting to the general ledger.
 */
export function PendingManualJournalsCard({
  items,
}: PendingManualJournalsCardProps) {
  if (items.length === 0) return null;

  return (
    <section className="space-y-4" aria-labelledby="journals-pending-heading">
      <ErpSectionHeader
        id="journals-pending-heading"
        title="Awaiting approval"
        description="Manual journal drafts routed to the Approval Inbox before posting to the general ledger."
        meta={pluralize(items.length, "draft")}
      />

      <ErpLedgerPanel>
        <ul className="divide-y divide-line">
          {items.map((item) => {
            const metaParts = [
              item.maker_name ? `Maker ${item.maker_name}` : null,
              item.branch_name,
              `Tier ${item.tier_level}`,
            ].filter(Boolean);

            return (
              <li key={item.id}>
                <Link
                  href={`/approvals/${item.id}`}
                  className="group grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3.5 transition-colors duration-150 hover:bg-surface-2/40 sm:gap-x-4 sm:px-5 sm:py-4"
                >
                  <span className="grid size-8 place-items-center rounded-[var(--erp-r-squircle)] border border-line bg-surface-2/60 text-muted sm:size-9">
                    <FileClock className="size-4" strokeWidth={1.75} aria-hidden />
                  </span>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="font-mono text-[12.5px] font-semibold text-ink transition-colors group-hover:text-accent">
                        {item.subject_reference ?? "Draft"}
                      </span>
                      <span className="truncate text-sm font-medium text-ink">
                        {item.subject_summary ?? "Manual journal adjustment"}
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
                      tone="warning"
                      mono={false}
                      className="hidden sm:inline-flex"
                    >
                      {formatEnumLabel(item.status)}
                    </ErpStatusBadge>
                    <span className="text-right font-mono text-sm font-semibold tabular-nums text-ink sm:text-[15px]">
                      {formatIdr(item.amount)}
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
