"use client";

import { PosBadge, PosCard, PosEmptyState } from "@/components/pos/ui";
import type { OfflineOrderRecord } from "@/lib/pos/indexedDb";
import { formatIdr } from "@japra/shared";
import { CheckCircle2 } from "lucide-react";

interface PendingSyncOrdersCardProps {
  orders: OfflineOrderRecord[];
}

export function PendingSyncOrdersCard({ orders }: PendingSyncOrdersCardProps) {
  if (orders.length === 0) {
    return (
      <PosEmptyState
        compact
        icon={<CheckCircle2 className="size-5 text-positive" aria-hidden />}
        title="Antrean Sinkronisasi Bersih"
        description="Seluruh struk lokal telah dikonfirmasi server dan dibersihkan dengan aman."
      />
    );
  }

  return (
    <PosCard padding="none" className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="font-display text-sm font-semibold text-ink">
          Daftar Struk dalam Antrean Lokal
        </h2>
        <PosBadge tone="warning">{orders.length} antre</PosBadge>
      </div>
      <div className="divide-y divide-line">
        {orders.map((order) => (
          <div
            key={order.client_generated_uuid}
            className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
          >
            <div className="min-w-0">
              <p className="font-mono font-semibold text-ink">{order.receipt_number}</p>
              <p className="mt-0.5 font-mono text-xs text-muted">
                Percobaan #{order.sync_attempts}
                {order.last_error ? ` · ${order.last_error}` : ""}
              </p>
            </div>
            <span className="font-mono text-sm font-semibold text-accent tabular-nums">
              {formatIdr(order.total_amount)}
            </span>
          </div>
        ))}
      </div>
    </PosCard>
  );
}
