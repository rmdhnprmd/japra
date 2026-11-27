"use client";

import type { CreditNoteDto, DeliveryOrderDto } from "@japra/api-contract";
import { useMemo, useState } from "react";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { formatDateTimeId } from "@/lib/workspace/formatters";
import { PendingReturnReceiptsCard } from "./PendingReturnReceiptsCard";

type DeliveryOrderStatusFilter = "ALL" | "DISPATCHED" | "PARTIAL" | "HOLD";

const DO_STATUS_FILTERS: Array<{ key: DeliveryOrderStatusFilter; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "DISPATCHED", label: "Dispatched" },
  { key: "PARTIAL", label: "Partial" },
  { key: "HOLD", label: "Hold (OOS)" },
];

function matchesDeliveryOrderStatus(status: string, filter: DeliveryOrderStatusFilter): boolean {
  switch (filter) {
    case "ALL":
      return true;
    case "DISPATCHED":
      return status === "DISPATCHED";
    case "PARTIAL":
      return status === "PARTIAL" || status === "PARTIAL_ON_HOLD";
    case "HOLD":
      return status === "HOLD_OOS_CONFLICT";
  }
}

function deliveryOrderStatusPillClass(status: string): string {
  switch (status) {
    case "DISPATCHED":
      return "border-transparent bg-tint-mint text-[var(--tint-ink-mint)]";
    case "PARTIAL":
    case "PARTIAL_ON_HOLD":
      return "border-transparent bg-tint-sky text-[var(--tint-ink-sky)]";
    case "HOLD_OOS_CONFLICT":
    case "CANCELLED":
      return "border-danger-border bg-danger-soft text-danger-ink";
    default:
      return "border-line bg-bg text-ink";
  }
}

interface DeliveryOrdersPanelProps {
  deliveryOrders: DeliveryOrderDto[];
  pendingReturnNotes: CreditNoteDto[];
  search: string;
  canReceiveReturn: boolean;
  submitting: boolean;
  onReceiveReturn: (creditNoteId: string) => Promise<void>;
}

export function DeliveryOrdersPanel({
  deliveryOrders,
  pendingReturnNotes,
  search,
  canReceiveReturn,
  submitting,
  onReceiveReturn,
}: DeliveryOrdersPanelProps) {
  const [statusFilter, setStatusFilter] = useState<DeliveryOrderStatusFilter>("ALL");

  const searchedOrders = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return deliveryOrders;
    return deliveryOrders.filter((doItem) => {
      if (doItem.do_number.toLowerCase().includes(query)) return true;
      if ((doItem.so_number ?? "").toLowerCase().includes(query)) return true;
      if ((doItem.customer_name ?? "").toLowerCase().includes(query)) return true;
      if ((doItem.branch_name ?? "").toLowerCase().includes(query)) return true;
      if ((doItem.courier_name ?? "").toLowerCase().includes(query)) return true;
      if ((doItem.tracking_number ?? "").toLowerCase().includes(query)) return true;
      return doItem.lines.some(
        (line) =>
          (line.sku ?? "").toLowerCase().includes(query) ||
          (line.product_name ?? "").toLowerCase().includes(query),
      );
    });
  }, [deliveryOrders, search]);

  const filterCounts = useMemo(
    () =>
      DO_STATUS_FILTERS.map((tab) => ({
        ...tab,
        count:
          tab.key === "ALL"
            ? searchedOrders.length
            : searchedOrders.filter((item) => matchesDeliveryOrderStatus(item.status, tab.key)).length,
      })),
    [searchedOrders],
  );

  const filteredOrders = useMemo(
    () =>
      statusFilter === "ALL"
        ? searchedOrders
        : searchedOrders.filter((item) => matchesDeliveryOrderStatus(item.status, statusFilter)),
    [searchedOrders, statusFilter],
  );

  const isFiltered = statusFilter !== "ALL" || Boolean(search.trim());

  return (
    <div className="space-y-5">
      {canReceiveReturn ? (
        <PendingReturnReceiptsCard
          notes={pendingReturnNotes}
          submitting={submitting}
          onReceiveReturn={onReceiveReturn}
        />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="Filter Delivery Orders by status" className="flex flex-wrap items-center gap-1.5">
          {filterCounts.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tab.key)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                  active
                    ? "border-accent bg-accent/10 text-ink"
                    : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink"
                }`}
              >
                <span>{tab.label}</span>
                <span className="font-mono text-[10.5px] opacity-80">{tab.count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {filteredOrders.length === 0 ? (
        <ErpStatusBox
          message={
            isFiltered
              ? "No Outbound Delivery Orders match the current filter."
              : "No Outbound Delivery Orders recorded yet."
          }
        />
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((doItem) => (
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
                <span
                  className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${deliveryOrderStatusPillClass(doItem.status)}`}
                >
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
