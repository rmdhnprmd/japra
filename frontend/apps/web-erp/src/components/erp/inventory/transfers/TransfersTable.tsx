"use client";

import type { BranchTransferDto } from "@japra/api-contract";
import { useState } from "react";
import { TransferReceiveForm } from "@/components/erp/inventory/transfers/TransferReceiveForm";
import {
  ErpDocumentCard,
  ErpDocumentCardLineRow,
} from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpStatusBadge,
  type ErpStatusBadgeTone,
} from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { formatDateTimeId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface TransfersTableProps {
  transfers: BranchTransferDto[];
  isFiltered?: boolean;
  canMutate: boolean;
  currentUserId: string | null;
  currentBranchId: string | null;
  isTenantAdmin: boolean;
  submitting: boolean;
  onDispatch: (transferId: string) => Promise<void>;
  onReceive: (
    transferId: string,
    payload: {
      shortage_resolution?: "ESCALATE_SHORTAGE" | "LOGISTICS_CLAIM" | "SHRINKAGE_WRITE_OFF";
      over_receive_resolution?: "RETURN_EXCESS" | "ACCEPT_EXCESS";
      lines: Array<{ line_id: string; received_qty: number }>;
    },
  ) => Promise<boolean>;
}

function transferStatusTone(status: string): ErpStatusBadgeTone {
  switch (status) {
    case "IN_TRANSIT":
      return "sky";
    case "RECEIVED":
    case "RESOLVED":
      return "mint";
    case "SHORTAGE_ESCALATED":
    case "OVER_RECEIVED":
      return "danger";
    default:
      return "neutral";
  }
}

export function TransfersTable({
  transfers,
  isFiltered = false,
  canMutate,
  currentUserId,
  currentBranchId,
  isTenantAdmin,
  submitting,
  onDispatch,
  onReceive,
}: TransfersTableProps) {
  const [receivingId, setReceivingId] = useState<string | null>(null);

  if (transfers.length === 0) {
    return (
      <ErpStatusBox
        message={
          isFiltered ? "No branch transfers match the current filter." : "No branch transfers found."
        }
      />
    );
  }

  return (
    <div className="space-y-3">
      {transfers.map((t) => {
        const canDispatchRow =
          canMutate && t.status === "DRAFT" && (isTenantAdmin || currentBranchId === t.origin_branch_id);
        const canReceiveRow =
          canMutate &&
          t.status === "IN_TRANSIT" &&
          (isTenantAdmin || currentBranchId === t.destination_branch_id) &&
          t.dispatched_by_id !== currentUserId;

        return (
          <ErpDocumentCard
            key={t.id}
            documentNumber={`${t.transfer_number} · ${formatEnumLabel(t.transfer_scope)}`}
            subtitle={`${t.origin_branch_name ?? "Origin"} → ${t.destination_branch_name ?? "Destination"}`}
            meta={`Created ${formatDateTimeId(t.created_at)}`}
            headerRight={
              <div className="flex items-center gap-2">
                <ErpStatusBadge tone={transferStatusTone(t.status)} mono={false} className="text-[10.5px]">
                  {formatEnumLabel(t.status)}
                </ErpStatusBadge>
                {canDispatchRow ? (
                  <ErpButton
                    size="sm"
                    disabled={submitting}
                    onClick={() => onDispatch(t.id)}
                  >
                    Dispatch
                  </ErpButton>
                ) : null}
                {canReceiveRow ? (
                  <ErpButton
                    variant="secondary"
                    size="sm"
                    onClick={() => setReceivingId(receivingId === t.id ? null : t.id)}
                    className="font-semibold"
                  >
                    {receivingId === t.id ? "Cancel Receive" : "Receive"}
                  </ErpButton>
                ) : null}
              </div>
            }
            afterFooter={
              canReceiveRow && receivingId === t.id ? (
                <TransferReceiveForm
                  transfer={t}
                  submitting={submitting}
                  onReceive={onReceive}
                  onDone={() => setReceivingId(null)}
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
