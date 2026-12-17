"use client";

import type { BranchTransferDto } from "@japra/api-contract";
import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  ErpDocumentCard,
  ErpDocumentCardLineRow,
} from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateTimeId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { buildTransferRowActions } from "./buildTransferRowActions";
import {
  TransferReceiveForm,
  type TransferReceivePayload,
} from "./TransferReceiveForm";
import {
  canDispatchTransfer,
  canReceiveTransfer,
  resolveTransferStatusTone,
  summarizeTransfer,
  type TransferPermissionContext,
} from "./transferUtils";

interface TransferMobileCardsProps {
  transfers: BranchTransferDto[];
  permissionCtx: TransferPermissionContext;
  submitting: boolean;
  downloadingPdf?: boolean;
  tenantTimezone?: string | null;
  receivingId: string | null;
  onSetReceivingId: (transferId: string | null) => void;
  onDispatch: (transferId: string) => Promise<void>;
  onReceive: (transferId: string, payload: TransferReceivePayload) => Promise<boolean>;
  onPreviewPrint?: (transfer: BranchTransferDto) => void;
  onDownloadPdf?: (transfer: BranchTransferDto) => void;
}

/**
 * Responsive mobile/tablet card view (`< lg`) for Branch Transfers.
 */
export function TransferMobileCards({
  transfers,
  permissionCtx,
  submitting,
  downloadingPdf = false,
  tenantTimezone,
  receivingId,
  onSetReceivingId,
  onDispatch,
  onReceive,
  onPreviewPrint,
  onDownloadPdf,
}: TransferMobileCardsProps) {
  const router = useRouter();

  return (
    <div className="space-y-3 lg:hidden">
      {transfers.map((t) => {
        const summary = summarizeTransfer(t);
        const canDispatch = canDispatchTransfer(t, permissionCtx);
        const canReceive = canReceiveTransfer(t, permissionCtx);
        const isReceiving = receivingId === t.id;
        const singleLineProductId = t.lines.length === 1 ? t.lines[0]?.product_id : undefined;

        const quickActions = buildTransferRowActions({
          transfer: t,
          canDispatch,
          canReceive,
          isReceiving,
          submitting,
          downloadingPdf,
          onDispatch: () => void onDispatch(t.id),
          onToggleReceive: () => onSetReceivingId(isReceiving ? null : t.id),
          onViewDetails: () => router.push(`/inventory/transfers/${t.id}`),
          onPreviewPrint: onPreviewPrint ? () => onPreviewPrint(t) : undefined,
          onDownloadPdf: onDownloadPdf ? () => onDownloadPdf(t) : undefined,
          onViewProduct: singleLineProductId
            ? () => router.push(`/inventory/products/${singleLineProductId}`)
            : undefined,
        });

        return (
          <ErpDocumentCard
            key={t.id}
            documentNumber={`${t.transfer_number} · ${formatEnumLabel(t.transfer_scope)}`}
            badges={
              <ErpStatusBadge
                tone={resolveTransferStatusTone(t.status)}
                mono={false}
                className="text-[10.5px]"
              >
                {formatEnumLabel(t.status)}
              </ErpStatusBadge>
            }
            subtitle={
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <span>{t.origin_branch_name ?? "Origin"}</span>
                <ArrowRight className="size-3 text-muted" aria-hidden />
                <span>{t.destination_branch_name ?? "Destination"}</span>
              </span>
            }
            meta={`Created ${formatDateTimeId(t.created_at, "—", tenantTimezone)}`}
            totalAmount={formatIdr(summary.totalValue)}
            breakdown={`${summary.lineCount} SKU${summary.lineCount === 1 ? "" : "s"}`}
            summarySlot={
              canDispatch ? (
                <ErpButton
                  size="sm"
                  disabled={submitting}
                  onClick={() => void onDispatch(t.id)}
                >
                  Dispatch
                </ErpButton>
              ) : canReceive ? (
                <ErpButton
                  variant="secondary"
                  size="sm"
                  disabled={submitting}
                  onClick={() => onSetReceivingId(isReceiving ? null : t.id)}
                  className="font-semibold"
                >
                  {isReceiving ? "Cancel Receive" : "Receive"}
                </ErpButton>
              ) : (
                <span>
                  Req {summary.requestedTotal} · Sent {summary.dispatchedTotal} · Rcvd{" "}
                  {summary.receivedTotal}
                </span>
              )
            }
            detailHref={`/inventory/transfers/${t.id}`}
            detailLabel="Details"
            quickActions={quickActions}
            quickActionsAriaLabel={`Actions for transfer ${t.transfer_number}`}
            afterFooter={
              canReceive && isReceiving ? (
                <TransferReceiveForm
                  transfer={t}
                  submitting={submitting}
                  onReceive={onReceive}
                  onDone={() => onSetReceivingId(null)}
                  onCancel={() => onSetReceivingId(null)}
                />
              ) : null
            }
          >
            {t.lines.map((l) => (
              <ErpDocumentCardLineRow
                key={l.id}
                sku={l.sku}
                name={l.product_name}
                metrics={`Req: ${l.requested_qty} · Sent: ${l.dispatched_qty} · Rcvd: ${l.received_qty} · Cost: ${formatIdr(l.unit_cost_snapshot)}`}
              />
            ))}
          </ErpDocumentCard>
        );
      })}
    </div>
  );
}
