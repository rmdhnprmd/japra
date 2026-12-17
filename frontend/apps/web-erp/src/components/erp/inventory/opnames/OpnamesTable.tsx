"use client";

import type { StockOpnameDto } from "@japra/api-contract";
import { ClipboardList, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpRowActionMenu } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpSortableTableHeader } from "@/components/erp/shared/ui/ErpSortableTableHeader";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpAttachedPagination } from "@/components/erp/shared/ui/ErpTablePagination";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { ErpUserCell } from "@/components/erp/shared/ui/ErpUserAvatar";
import { cn } from "@/lib/utils";
import {
  formatDateTimeId,
  formatEnumLabel,
  formatGroupedNumber,
  formatIdr,
} from "@/lib/workspace/formatters";
import { buildOpnameRowActions } from "./buildOpnameRowActions";
import { OpnameMobileCards } from "./OpnameMobileCards";
import {
  type OpnameSortKey,
  resolveOpnameStatusTone,
  summarizeOpname,
} from "./opnameUtils";

interface OpnamesTableProps {
  opnames: StockOpnameDto[];
  isFiltered?: boolean;
  canMutate: boolean;
  submitting: boolean;
  downloadingPdf?: boolean;
  tenantTimezone?: string | null;
  sortKey: OpnameSortKey | null;
  sortDir: ErpSortDir;
  onToggleSort: (column: OpnameSortKey) => void;
  onStartNew: () => void;
  onPreviewPrint?: (opname: StockOpnameDto) => void;
  onDownloadPdf?: (opname: StockOpnameDto) => void;
  onRequestSubmit: (opname: StockOpnameDto) => void;
  onRequestCancel: (opname: StockOpnameDto) => void;
}

export function OpnamesTable({
  opnames,
  isFiltered = false,
  canMutate,
  submitting,
  downloadingPdf = false,
  tenantTimezone,
  sortKey,
  sortDir,
  onToggleSort,
  onStartNew,
  onPreviewPrint,
  onDownloadPdf,
  onRequestSubmit,
  onRequestCancel,
}: OpnamesTableProps) {
  const router = useRouter();
  if (opnames.length === 0) {
    if (isFiltered) {
      return <ErpStatusBox message="No stock opname sessions match the current filter." />;
    }

    return (
      <div className="rounded-2xl border border-dashed border-line-strong/70 bg-bg/35 px-6 py-12 text-center">
        <span className="mx-auto inline-flex size-10 items-center justify-center rounded-xl border border-line bg-surface text-accent">
          <ClipboardList className="size-4" aria-hidden />
        </span>
        <h2 className="mt-3 text-sm font-semibold tracking-tight text-ink">
          No stock opname sessions yet
        </h2>
        <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted">
          Start a physical count session to record timestamped per-SKU snapshots before
          routing variance adjustments to Approval Inbox.
        </p>
        {canMutate ? (
          <div className="mt-5">
            <ErpButton
              type="button"
              variant="primary"
              rounded="xl"
              onClick={onStartNew}
              className="px-4"
            >
              <Plus className="size-3.5" aria-hidden />
              <span>Start Stock Opname</span>
            </ErpButton>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <OpnameMobileCards
        opnames={opnames}
        canMutate={canMutate}
        submitting={submitting}
        downloadingPdf={downloadingPdf}
        tenantTimezone={tenantTimezone}
        onPreviewPrint={onPreviewPrint}
        onDownloadPdf={onDownloadPdf}
        onRequestSubmit={onRequestSubmit}
        onRequestCancel={onRequestCancel}
      />

      <ErpAttachedPagination className="lg:hidden" />

      <ErpTableShell
        className="hidden lg:block"
        minWidthClassName="min-w-[880px] border-collapse"
        head={
          <tr className="tracking-wider">
            <ErpSortableTableHeader
              label="Session"
              column="opname_number"
              activeKey={sortKey}
              activeDir={sortDir}
              onToggle={onToggleSort}
            />
            <ErpSortableTableHeader
              label="Branch & Started"
              column="started_at"
              activeKey={sortKey}
              activeDir={sortDir}
              onToggle={onToggleSort}
            />
            <ErpSortableTableHeader
              label="Counted SKUs"
              column="sku_count"
              activeKey={sortKey}
              activeDir={sortDir}
              onToggle={onToggleSort}
            />
            <th className="whitespace-nowrap px-3 py-3">Auditor</th>
            <ErpSortableTableHeader
              label="Net Impact"
              column="net_variance"
              activeKey={sortKey}
              activeDir={sortDir}
              align="right"
              onToggle={onToggleSort}
            />
            <ErpSortableTableHeader
              label="Status"
              column="status"
              activeKey={sortKey}
              activeDir={sortDir}
              onToggle={onToggleSort}
            />
            <th className="whitespace-nowrap px-3 py-3 text-right">Actions</th>
          </tr>
        }
      >
        {opnames.map((opname) => {
          const metrics = summarizeOpname(opname);
          const isCancelled = opname.status === "CANCELLED";
          const netClass = isCancelled
            ? "text-muted"
            : metrics.netVarianceValue < 0
              ? "text-danger-ink"
              : metrics.netVarianceValue > 0
                ? "text-[var(--tint-ink-mint)]"
                : "text-muted";

          const rowActions = buildOpnameRowActions({
            opname,
            lineCount: metrics.lineCount,
            canMutate,
            submitting,
            downloadingPdf,
            onViewDetails: () => router.push(`/inventory/opnames/${opname.id}`),
            onPreviewPrint: onPreviewPrint ? () => onPreviewPrint(opname) : undefined,
            onDownloadPdf: onDownloadPdf ? () => onDownloadPdf(opname) : undefined,
            onRequestSubmit,
            onRequestCancel,
          });

          return (
            <tr key={opname.id} className="hover:bg-surface-2/60">
              <td className="px-3 py-3">
                <Link
                  href={`/inventory/opnames/${opname.id}`}
                  className="whitespace-nowrap font-mono font-semibold text-ink transition-colors hover:text-accent hover:underline"
                >
                  {opname.opname_number}
                </Link>
                {opname.notes ? (
                  <p className="mt-0.5 line-clamp-1 max-w-[240px] text-[11px] text-muted">
                    {opname.notes}
                  </p>
                ) : null}
              </td>

              <td className="px-3 py-3">
                <p className="font-medium text-ink">{opname.branch_name ?? "Branch"}</p>
                <p className="mt-0.5 whitespace-nowrap font-mono text-[10.5px] text-muted">
                  {formatDateTimeId(opname.started_at, "—", tenantTimezone)}
                </p>
              </td>

              <td className="px-3 py-3 font-mono tabular-nums">
                <p className="font-semibold text-ink">
                  {formatGroupedNumber(metrics.lineCount)} SKU
                  {metrics.lineCount === 1 ? "" : "s"}
                </p>
                <p className="mt-0.5 text-[10.5px] text-muted">
                  {metrics.lineCount === 0
                    ? isCancelled
                      ? "No SKUs recorded"
                      : "Awaiting first count"
                    : metrics.discrepancyCount > 0
                      ? `${metrics.discrepancyCount} with variance`
                      : "All matched"}
                </p>
              </td>

              <td className="px-3 py-3">
                <ErpUserCell
                  size="sm"
                  name={opname.created_by_name ?? "Staff"}
                  subtitle={
                    opname.approved_by_name
                      ? `Approved by ${opname.approved_by_name}`
                      : undefined
                  }
                  subtitleClassName="text-[10.5px] font-sans"
                  className="max-w-[14rem]"
                />
              </td>

              <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums">
                <p className={cn("font-semibold", netClass)}>
                  {metrics.netVarianceValue > 0
                    ? `+${formatIdr(metrics.netVarianceValue)}`
                    : formatIdr(metrics.netVarianceValue)}
                </p>
                {metrics.absVarianceValue > 0 ? (
                  <p className="mt-0.5 text-[10.5px] text-muted">
                    {isCancelled ? "Not posted" : `Abs ${formatIdr(metrics.absVarianceValue)}`}
                  </p>
                ) : null}
              </td>

              <td className="whitespace-nowrap px-3 py-3">
                <ErpStatusBadge tone={resolveOpnameStatusTone(opname.status)} mono={false}>
                  {formatEnumLabel(opname.status)}
                </ErpStatusBadge>
              </td>

              <td className="whitespace-nowrap px-3 py-3 text-right">
                <ErpRowActionMenu
                  ariaLabel={`Actions for ${opname.opname_number}`}
                  title="Opname actions"
                  items={rowActions}
                />
              </td>
            </tr>
          );
        })}
      </ErpTableShell>
    </div>
  );
}
