"use client";

import type { BranchTransferDto } from "@japra/api-contract";
import { ArrowLeftRight, Plus } from "lucide-react";
import { useState } from "react";
import { ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { ErpSortableTableHeader } from "@/components/erp/shared/ui/ErpSortableTableHeader";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpAttachedPagination } from "@/components/erp/shared/ui/ErpTablePagination";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { TransferMobileCards } from "./TransferMobileCards";
import type { TransferReceivePayload } from "./TransferReceiveForm";
import { TransferTableRow } from "./TransferTableRow";
import type {
  TransferPermissionContext,
  TransferSortKey,
} from "./transferUtils";

interface TransfersTableProps {
  transfers: BranchTransferDto[];
  isFiltered?: boolean;
  canMutate: boolean;
  currentUserId: string | null;
  currentBranchId: string | null;
  isTenantAdmin: boolean;
  submitting: boolean;
  downloadingPdf?: boolean;
  tenantTimezone?: string | null;
  sortKey: TransferSortKey | null;
  sortDir: ErpSortDir;
  onToggleSort: (column: TransferSortKey) => void;
  onDispatch: (transferId: string) => Promise<void>;
  onReceive: (
    transferId: string,
    payload: TransferReceivePayload,
  ) => Promise<boolean>;
  onPreviewPrint?: (transfer: BranchTransferDto) => void;
  onDownloadPdf?: (transfer: BranchTransferDto) => void;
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
  downloadingPdf = false,
  tenantTimezone,
  sortKey,
  sortDir,
  onToggleSort,
  onDispatch,
  onReceive,
  onPreviewPrint,
  onDownloadPdf,
}: TransfersTableProps) {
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
              <span>Transfer</span>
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
        downloadingPdf={downloadingPdf}
        tenantTimezone={tenantTimezone}
        receivingId={receivingId}
        onSetReceivingId={setReceivingId}
        onDispatch={onDispatch}
        onReceive={onReceive}
        onPreviewPrint={onPreviewPrint}
        onDownloadPdf={onDownloadPdf}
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
            <th className="w-[92px] whitespace-nowrap px-3 py-3 text-right">
              Actions
            </th>
          </tr>
        }
      >
        {transfers.map((t) => (
          <TransferTableRow
            key={t.id}
            transfer={t}
            permissionCtx={permissionCtx}
            isExpanded={Boolean(expandedRows[t.id])}
            isReceiving={receivingId === t.id}
            submitting={submitting}
            downloadingPdf={downloadingPdf}
            tenantTimezone={tenantTimezone}
            onToggleExpand={toggleRow}
            onToggleReceive={handleToggleReceive}
            onCloseReceive={() => setReceivingId(null)}
            onDispatch={onDispatch}
            onReceive={onReceive}
            onPreviewPrint={onPreviewPrint}
            onDownloadPdf={onDownloadPdf}
          />
        ))}
      </ErpTableShell>
    </div>
  );
}
