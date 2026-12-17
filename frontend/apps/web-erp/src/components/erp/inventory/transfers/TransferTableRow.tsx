"use client";

import type { BranchTransferDto } from "@japra/api-contract";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ErpProgressBar } from "@/components/erp/shared/ui/ErpProgressBar";
import { ErpRowActionMenu } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpRowExpandButton } from "@/components/erp/shared/ui/ErpRowExpandButton";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { InventoryExtraLinesPill } from "@/components/erp/inventory/shared/InventoryExtraLinesPill";
import {
  formatDateTimeId,
  formatEnumLabel,
  formatIdr,
} from "@/lib/workspace/formatters";
import { buildTransferRowActions } from "./buildTransferRowActions";
import { TransferExpandedRow } from "./TransferExpandedRow";
import type { TransferReceivePayload } from "./TransferReceiveForm";
import {
  canDispatchTransfer,
  canReceiveTransfer,
  resolveTransferStatusTone,
  summarizeTransfer,
  type TransferPermissionContext,
} from "./transferUtils";

interface TransferTableRowProps {
  transfer: BranchTransferDto;
  permissionCtx: TransferPermissionContext;
  isExpanded: boolean;
  isReceiving: boolean;
  submitting: boolean;
  downloadingPdf: boolean;
  tenantTimezone?: string | null;
  onToggleExpand: (transferId: string) => void;
  onToggleReceive: (transferId: string) => void;
  onCloseReceive: () => void;
  onDispatch: (transferId: string) => Promise<void>;
  onReceive: (
    transferId: string,
    payload: TransferReceivePayload,
  ) => Promise<boolean>;
  onPreviewPrint?: (transfer: BranchTransferDto) => void;
  onDownloadPdf?: (transfer: BranchTransferDto) => void;
}

export function TransferTableRow({
  transfer: t,
  permissionCtx,
  isExpanded: isRowExpanded,
  isReceiving,
  submitting,
  downloadingPdf,
  tenantTimezone,
  onToggleExpand,
  onToggleReceive,
  onCloseReceive,
  onDispatch,
  onReceive,
  onPreviewPrint,
  onDownloadPdf,
}: TransferTableRowProps) {
  const router = useRouter();
  const summary = summarizeTransfer(t);
  const canDispatch = canDispatchTransfer(t, permissionCtx);
  const canReceive = canReceiveTransfer(t, permissionCtx);
  const isExpanded = isRowExpanded || isReceiving;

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

  const singleLineProductId =
    t.lines.length === 1 ? t.lines[0]?.product_id : undefined;

  const rowActions = buildTransferRowActions({
    transfer: t,
    canDispatch,
    canReceive,
    isReceiving,
    isExpanded,
    submitting,
    downloadingPdf,
    onDispatch: () => void onDispatch(t.id),
    onToggleReceive: () => onToggleReceive(t.id),
    onToggleExpand: () => onToggleExpand(t.id),
    onViewDetails: () => router.push(`/inventory/transfers/${t.id}`),
    onPreviewPrint: onPreviewPrint ? () => onPreviewPrint(t) : undefined,
    onDownloadPdf: onDownloadPdf ? () => onDownloadPdf(t) : undefined,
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
    <>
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
            <span className="max-w-[140px] truncate">
              {t.origin_branch_name ?? "Origin"}
            </span>
            <ArrowRight className="size-3 shrink-0 text-muted" aria-hidden />
            <span className="max-w-[140px] truncate">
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
                  <InventoryExtraLinesPill
                    extraCount={summary.extraLineCount}
                    expanded={isExpanded}
                    controlsId={`trf-lines-${t.id}`}
                    onToggle={() => onToggleExpand(t.id)}
                  />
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
            <ErpRowExpandButton
              expanded={isExpanded}
              controlsId={`trf-lines-${t.id}`}
              ariaLabel={`${isExpanded ? "Hide" : "Show"} details for ${t.transfer_number}`}
              onToggle={() => onToggleExpand(t.id)}
            />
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
          onCloseReceive={onCloseReceive}
        />
      ) : null}
    </>
  );
}
