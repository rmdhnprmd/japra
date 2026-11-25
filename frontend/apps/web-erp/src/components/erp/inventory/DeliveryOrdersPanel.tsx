"use client";

import type { CreditNoteDto, DeliveryOrderDto, SalesOrderDto } from "@japra/api-contract";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { formatDateTimeId } from "@/lib/workspace/formatters";
import { DispatchDeliveryOrderForm } from "./DispatchDeliveryOrderForm";
import { PendingReturnReceiptsCard } from "./PendingReturnReceiptsCard";

interface DeliveryOrdersPanelProps {
  deliveryOrders: DeliveryOrderDto[];
  deliverableSos: SalesOrderDto[];
  pendingReturnNotes: CreditNoteDto[];
  canDispatch: boolean;
  canReceiveReturn: boolean;
  submitting: boolean;
  onDispatch: (payload: {
    sales_order_id: string;
    courier_name?: string;
    tracking_number?: string;
    notes?: string;
    resolution_mode: "NORMAL" | "PARTIAL_DELIVERY" | "HOLD_ORDER";
    lines?: Array<{ sales_order_line_id: string; qty: number }>;
  }) => Promise<boolean>;
  onReceiveReturn: (creditNoteId: string) => Promise<void>;
}

export function DeliveryOrdersPanel({
  deliveryOrders,
  deliverableSos,
  pendingReturnNotes,
  canDispatch,
  canReceiveReturn,
  submitting,
  onDispatch,
  onReceiveReturn,
}: DeliveryOrdersPanelProps) {
  return (
    <div className="space-y-6">
      {canDispatch ? (
        <DispatchDeliveryOrderForm
          deliverableSos={deliverableSos}
          submitting={submitting}
          onDispatch={onDispatch}
        />
      ) : null}

      {canReceiveReturn ? (
        <PendingReturnReceiptsCard
          notes={pendingReturnNotes}
          submitting={submitting}
          onReceiveReturn={onReceiveReturn}
        />
      ) : null}

      {deliveryOrders.length === 0 ? (
        <ErpStatusBox message="No Outbound Delivery Orders recorded yet." />
      ) : (
        <div className="space-y-3">
          {deliveryOrders.map((doItem) => (
            <div key={doItem.id} className="rounded-2xl border border-line bg-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-xs font-semibold text-accent">{doItem.do_number}</p>
                  <p className="text-xs font-medium text-ink">
                    SO: {doItem.so_number ?? "—"} · {doItem.customer_name ?? "Customer"} ·{" "}
                    {doItem.branch_name ?? "Branch"}
                  </p>
                  <p className="text-[11px] text-muted">
                    {formatDateTimeId(doItem.dispatched_at ?? doItem.created_at)}
                    {doItem.dispatched_by_name ? ` by ${doItem.dispatched_by_name}` : ""}
                    {doItem.courier_name ? ` · Courier: ${doItem.courier_name}` : ""}
                    {doItem.tracking_number ? ` (${doItem.tracking_number})` : ""}
                  </p>
                </div>
                <span className="rounded-full border border-line bg-bg px-2.5 py-0.5 font-mono text-[10px] font-semibold text-ink">
                  {doItem.status}
                </span>
              </div>
              <div className="mt-2 space-y-1 text-xs">
                {doItem.lines.map((line) => (
                  <div
                    key={line.id}
                    className="flex flex-wrap justify-between gap-2 rounded-lg bg-bg/50 px-3 py-1.5"
                  >
                    <span>
                      <span className="font-mono text-accent">{line.sku}</span> {line.product_name}
                    </span>
                    <span className="font-mono text-[11px] text-muted">
                      Requested: {line.requested_qty} · Dispatched: {line.dispatched_qty} ·
                      Backorder: {line.backorder_qty}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
