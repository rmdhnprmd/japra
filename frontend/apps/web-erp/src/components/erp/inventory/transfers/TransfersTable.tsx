"use client";

import type { BranchTransferDto } from "@japra/api-contract";
import { ArrowLeftRight, ArrowRight, ChevronDown, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useState } from "react";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpProgressBar } from "@/components/erp/shared/ui/ErpProgressBar";
import { ErpRowActionMenu } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpSortableTableHeader } from "@/components/erp/shared/ui/ErpSortableTableHeader";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpAttachedPagination } from "@/components/erp/shared/ui/ErpTablePagination";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { cn } from "@/lib/utils";
import { formatDateTimeId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { buildTransferRowActions } from "./buildTransferRowActions";
import { TransferExpandedRow } from "./TransferExpandedRow";
import { TransferMobileCards } from "./TransferMobileCards";
import type { TransferReceivePayload } from "./TransferReceiveForm";
import {
  canDispatchTransfer,
  canReceiveTransfer,
  resolveTransferStatusTone,
  summarizeTransfer,
  type TransferPermissionContext,
  type TransferSortKey,
} from "./transferUtils";

interface TransfersTableProps {
  transfers: BranchTransferDto[];
  isFiltered?: boolean;
  canMutate: boolean;
  currentUserId: string | null;
  currentBranchId: string | null;
  isTenantAdmin: boolean;
  submitting: boolean;
  tenantTimezone?: string | null;
  sortKey: TransferSortKey | null;
  sortDir: ErpSortDir;
  onToggleSort: (column: TransferSortKey) => void;
  onDispatch: (transferId: string) => Promise<void>;
  onReceive: (transferId: string, payload: TransferReceivePayload) => Promise<boolean>;
}

/**
 * Branch Transfers workspace list built on ErpTableShell with sortable columns,
 * expandable per-SKU line breakdowns, inline destination receipt, and responsive mobile cards.
 */
export function TransfersTable({
  transfers,
  isFiltered = false,
  canMutate,
  currentUserId,
  currentBranchId,
  isTenantAdmin,
  submitting,
  tenantTimezone,
  sortKey,
  sortDir,
  onToggleSort,
  onDispatch,
  onReceive,
}: TransfersTableProps) {
  const router = useRouter();
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const [receivingId, setReceivingId] = useState<string | null>(null);

  if (transfers.length === 0) {
    if (isFiltered) {
      return <ErpStatusBox message="No branch transfers match the current filter." />;
    }

    return (
      <div className="rounded-2xl border border-dashed border-line-strong/70 bg-bg/35 px-6 py-12 text-center">
        <span className="mx-auto inline-flex size-10 items-center justify-center rounded-xl border border-line bg-surface text-accent">
          <ArrowLeftRight className="size-4" aria-hidden />
        </span>
        <h2 className="mt-3 text-sm font-semibold tracking-tight text-ink">
          No branch transfers yet
        </h2>
        <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted">
          Create an internal unit transfer, inter-unit requisition, or emergency relocation
          to move stock cleanly across branches.
        </p>
        {canMutate ? (
          <div className="mt-5">
            <ErpLinkButton href="/inventory/transfers/create" className="px-4">
              <Plus className="size-3.5" aria-hidden />
              <span>Create Transfer</span>
            </ErpLinkButton>
          </div>
        ) : null}
      </div>
    );
  }

  const permissionCtx: TransferPermissionContext = {
    canMutate,
    currentUserId,
    currentBranchId,
    isTenantAdmin,
  };

  const toggleRow = (transferId: string) => {
    setExpandedRows((prev) => {
      const nextOpen = !prev[transferId];
      if (!nextOpen && receivingId === transferId) {
        setReceivingId(null);
      }
      return {
        ...prev,
        [transferId]: nextOpen,
      };
    });
  };

  const handleToggleReceive = (transferId: string) => {
    if (receivingId === transferId) {
      setReceivingId(null);
      return;
    }
    setReceivingId(transferId);
    setExpandedRows((prev) => ({ ...prev, [transferId]: true }));
  };

  return (
    <div className="space-y-3">
      <TransferMobileCards
        transfers={transfers}
        permissionCtx={permissionCtx}
        submitting={submitting}
        tenantTimezone={tenantTimezone}
        receivingId={receivingId}
        onSetReceivingId={setReceivingId}
        onDispatch={onDispatch}
        onReceive={onReceive}
      />

      <ErpAttachedPagination className="lg:hidden" />

      <ErpTableShell
        className="hidden lg:block"
        minWidthClassName="min-w-[980px] border-collapse"
        head={
          <tr className="tracking-wider">
            <ErpSortableTableHeader
              label="Transfer"
              column="transfer_number"
              activeKey={sortKey}
              activeDir={sortDir}
              onToggle={onToggleSort}
            />
            <ErpSortableTableHeader
              label="Route"
              column="route"
              activeKey={sortKey}
              activeDir={sortDir}
              onToggle={onToggleSort}
            />
            <ErpSortableTableHeader
              label="Items"
              column="items"
              activeKey={sortKey}
              activeDir={sortDir}
              onToggle={onToggleSort}
            />
            <th className="whitespace-nowrap px-3 py-3 text-right">Quantity</th>
            <ErpSortableTableHeader
              label="Valuation"
              column="value"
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
            <th className="w-[92px] whitespace-nowrap px-3 py-3 text-right">Actions</th>
          </tr>
        }
      >
        {transfers.map((t) => {
          const summary = summarizeTransfer(t);
          const canDispatch = canDispatchTransfer(t, permissionCtx);
          const canReceive = canReceiveTransfer(t, permissionCtx);
          const isReceiving = receivingId === t.id;
          const isExpanded = Boolean(expandedRows[t.id]) || isReceiving;

          const progressCurrent =
            summary.dispatchedTotal > 0 ? summary.receivedTotal : summary.dispatchedTotal;
          const progressMax = Math.max(
            summary.dispatchedTotal > 0 ? summary.dispatchedTotal : summary.requestedTotal,
            1,
          );
          const progressTone = summary.hasDiscrepancy
            ? "danger"
            : t.status === "RECEIVED" || t.status === "RESOLVED"
              ? "positive"
              : "accent";

          const singleLineProductId = t.lines.length === 1 ? t.lines[0]?.product_id : undefined;

          const rowActions = buildTransferRowActions({
            transfer: t,
            canDispatch,
            canReceive,
            isReceiving,
            isExpanded,
            submitting,
            onDispatch: () => void onDispatch(t.id),
            onToggleReceive: () => handleToggleReceive(t.id),
            onToggleExpand: () => toggleRow(t.id),
            onViewDetails: () => router.push(`/inventory/transfers/${t.id}`),
            onViewProduct: singleLineProductId
              ? () => router.push(`/inventory/products/${singleLineProductId}`)
              : undefined,
          });

          const routeSubtext = t.dispatched_by_name
            ? `Dispatched by ${t.dispatched_by_name}`
            : t.notes
              ? t.notes
              : null;

          return (
            <Fragment key={t.id}>
              <tr className="transition-colors hover:bg-surface-2/60">
                <td className="px-3 py-3">
                  <Link
                    href={`/inventory/transfers/${t.id}`}
                    className="whitespace-nowrap font-mono font-semibold text-ink hover:text-accent hover:underline"
                  >
                    {t.transfer_number}
                  </Link>
                  <p className="mt-0.5 whitespace-nowrap text-[11px] text-muted">
                    {formatEnumLabel(t.transfer_scope)} ·{" "}
                    <span className="font-mono text-[10.5px]">
                      {formatDateTimeId(t.created_at, "—", tenantTimezone)}
                    </span>
                  </p>
                </td>

                <td className="px-3 py-3">
                  <div className="flex min-w-0 items-center gap-1.5 font-medium text-ink">
                    <span className="truncate max-w-[140px]">
                      {t.origin_branch_name ?? "Origin"}
                    </span>
                    <ArrowRight className="size-3 shrink-0 text-muted" aria-hidden />
                    <span className="truncate max-w-[140px]">
                      {t.destination_branch_name ?? "Destination"}
                    </span>
                  </div>
                  {routeSubtext ? (
                    <p
                      className="mt-0.5 max-w-[260px] truncate text-[11px] text-muted"
                      title={routeSubtext}
                    >
                      {routeSubtext}
                    </p>
                  ) : null}
                </td>

                <td className="px-3 py-3">
                  {summary.primaryLine ? (
                    <>
                      <div className="flex min-w-0 items-center gap-1.5">
                        <Link
                          href={`/inventory/products/${summary.primaryLine.product_id}`}
                          className="font-mono text-[11px] font-semibold text-accent hover:underline"
                        >
                          {summary.primaryLine.sku ?? "—"}
                        </Link>
                        {summary.extraLineCount > 0 ? (
                          <button
                            type="button"
                            onClick={() => toggleRow(t.id)}
                            aria-expanded={isExpanded}
                            aria-controls={`trf-lines-${t.id}`}
                            className="shrink-0 cursor-pointer rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[10px] font-medium text-muted transition-colors hover:border-line-strong hover:text-ink"
                          >
                            +{summary.extraLineCount} more
                          </button>
                        ) : null}
                      </div>
                      <Link
                        href={`/inventory/products/${summary.primaryLine.product_id}`}
                        className="block max-w-[220px] truncate font-medium text-ink transition-colors hover:text-accent hover:underline"
                        title={summary.primaryLine.product_name ?? undefined}
                      >
                        {summary.primaryLine.product_name ?? "Product"}
                      </Link>
                    </>
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </td>

                <td className="whitespace-nowrap px-3 py-3 text-right">
                  <p className="font-mono text-xs tabular-nums">
                    <span className="font-semibold text-ink">{progressCurrent}</span>
                    <span className="text-muted"> / {progressMax}</span>
                    <span className="ml-1 font-sans text-[10.5px] text-muted">
                      {summary.uomLabel}
                    </span>
                  </p>
                  <ErpProgressBar
                    value={progressCurrent}
                    max={progressMax}
                    height="xs"
                    trackTone="line"
                    tone={progressTone}
                    className="ml-auto mt-1.5 w-20"
                  />
                  <p className="mt-1 font-mono text-[10px] tabular-nums text-muted">
                    Req {summary.requestedTotal} · Sent {summary.dispatchedTotal} · Rcvd{" "}
                    {summary.receivedTotal}
                  </p>
                </td>

                <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums">
                  <p className="font-semibold text-ink">{formatIdr(summary.totalValue)}</p>
                  <p className="mt-0.5 font-sans text-[10.5px] text-muted">
                    {summary.lineCount} SKU{summary.lineCount === 1 ? "" : "s"}
                  </p>
                </td>

                <td className="whitespace-nowrap px-3 py-3">
                  <ErpStatusBadge
                    tone={resolveTransferStatusTone(t.status)}
                    mono={false}
                    className="text-[10.5px]"
                  >
                    {formatEnumLabel(t.status)}
                  </ErpStatusBadge>
                </td>

                <td className="whitespace-nowrap px-3 py-3 text-right">
                  <div className="inline-flex items-center justify-end gap-1">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      aria-controls={`trf-lines-${t.id}`}
                      aria-label={`${isExpanded ? "Hide" : "Show"} details for ${t.transfer_number}`}
                      onClick={() => toggleRow(t.id)}
                      className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-ink"
                    >
                      <ChevronDown
                        className={cn(
                          "size-3.5 duration-200 motion-safe:transition-transform",
                          isExpanded && "rotate-180 text-ink",
                        )}
                        aria-hidden
                      />
                    </button>
                    <ErpRowActionMenu
                      ariaLabel={`Actions for transfer ${t.transfer_number}`}
                      menuLabel={`Actions for ${t.transfer_number}`}
                      title="Transfer actions"
                      items={rowActions}
                    />
                  </div>
                </td>
              </tr>

              {isExpanded ? (
                <TransferExpandedRow
                  transfer={t}
                  colSpan={7}
                  tenantTimezone={tenantTimezone}
                  canReceive={canReceive}
                  isReceiving={isReceiving}
                  submitting={submitting}
                  onReceive={onReceive}
                  onCloseReceive={() => setReceivingId(null)}
                />
              ) : null}
            </Fragment>
          );
        })}
      </ErpTableShell>
    </div>
  );
}
