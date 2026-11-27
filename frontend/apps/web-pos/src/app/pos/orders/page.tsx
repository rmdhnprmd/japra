"use client";

import { CrossShiftRefundModal } from "@/components/pos/orders/CrossShiftRefundModal";
import { OrderReceiptCard } from "@/components/pos/orders/OrderReceiptCard";
import { SameShiftVoidModal } from "@/components/pos/orders/SameShiftVoidModal";
import { PosAppShell } from "@/components/pos/PosAppShell";
import { PosSessionGate } from "@/components/pos/shell/PosSessionGate";
import { PosAlert, PosEmptyState, PosInput, PosPageHeader, usePosFeedback } from "@/components/pos/ui";
import { usePosMessages } from "@/components/pos/usePosLocale";
import type { OfflineOrderRecord } from "@/lib/pos/indexedDb";
import { getOfflineVoidQuotaStatus } from "@/lib/pos/leaseGuard";
import { fetchPosOrdersOnline } from "@/lib/pos/posApiClient";
import { usePosSession } from "@/lib/pos/PosSessionContext";
import { cn } from "@japra/ui";
import { notify } from "@japra/ui/toast";
import { Receipt, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

export default function PosOrdersPage() {
  const pos = usePosSession();
  const m = usePosMessages();
  const [search, setSearch] = useState("");
  const [scope, setScope] = useState<"active" | "history">(pos.activeShift ? "active" : "history");
  const [historyOrders, setHistoryOrders] = useState<OfflineOrderRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [voidTarget, setVoidTarget] = useState<OfflineOrderRecord | null>(null);
  const [refundTarget, setRefundTarget] = useState<OfflineOrderRecord | null>(null);
  const { notice, setNotice } = usePosFeedback();

  const activeScope = !pos.activeShift && pos.isOnline ? "history" : scope;

  useEffect(() => {
    if (activeScope !== "history" || !pos.isOnline || !pos.credentials.deviceId) return;
    let cancelled = false;
    const run = async () => {
      setHistoryLoading(true);
      try {
        const res = await fetchPosOrdersOnline(
          pos.credentials,
          search.trim() ? { search: search.trim() } : undefined,
        );
        if (cancelled || !res.ok || !Array.isArray(res.data?.data)) return;
        setHistoryOrders(
          res.data.data.map((o) => ({
            ...o,
            pos_shift_id: o.pos_shift_id ?? "",
            sale_synced: true,
            sync_status: "SYNCED_COMMITTED",
            sync_attempts: 0,
          })),
        );
      } finally {
        if (!cancelled) setHistoryLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [activeScope, pos.credentials, pos.isOnline, search]);

  const visibleOrders = useMemo(() => {
    const base = activeScope === "history" && pos.isOnline ? historyOrders : pos.shiftOrders;
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter((o) => o.receipt_number.toLowerCase().includes(q));
  }, [activeScope, historyOrders, pos.isOnline, pos.shiftOrders, search]);

  return (
    <PosAppShell>
      <PosSessionGate>
        <div className="mx-auto max-w-5xl space-y-5">
          <PosPageHeader
            title={m.pos.orders.title}
            description="Cetak ulang struk thermal, batalkan transaksi shift ini (PIN Manajer), atau ajukan retur."
            actions={
              <PosInput
                aria-label={m.pos.orders.searchPlaceholder}
                placeholder={m.pos.orders.searchPlaceholder}
                leftAddon={<Search className="size-4" aria-hidden />}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                wrapperClassName="w-full sm:w-72"
              />
            }
          />

          {notice ? <PosAlert tone="positive">{notice}</PosAlert> : null}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setScope("active")}
              className={cn(
                "min-h-9 rounded-lg border px-3.5 text-xs font-semibold transition",
                activeScope === "active"
                  ? "border-accent bg-accent text-accent-ink"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              Shift Aktif (Void)
            </button>
            <button
              type="button"
              disabled={!pos.isOnline}
              onClick={() => setScope("history")}
              className={cn(
                "min-h-9 rounded-lg border px-3.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50",
                activeScope === "history"
                  ? "border-accent bg-accent text-accent-ink"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              Riwayat Shift & Retur
            </button>
            {historyLoading ? (
              <span className="text-xs text-muted">Memuat riwayat struk...</span>
            ) : null}
          </div>

          {visibleOrders.length === 0 ? (
            <PosEmptyState
              icon={<Receipt className="size-5 text-muted" aria-hidden />}
              title={search ? "Nomor Struk Tidak Ditemukan" : "Belum Ada Struk pada Shift Ini"}
              description={
                search
                  ? `Tidak ada struk yang cocok dengan "${search}".`
                  : "Setiap pembayaran selesai akan langsung tercatat di daftar ini."
              }
            />
          ) : (
            <div className="space-y-3">
              {visibleOrders.map((order) => (
                <OrderReceiptCard
                  key={order.client_generated_uuid}
                  order={order}
                  isOnline={pos.isOnline}
                  onReprint={(o) => {
                    notify.info(`Mencetak ulang struk ${o.receipt_number}...`, {
                      id: `pos-reprint:${o.receipt_number}`,
                    });
                    void pos.reprintOrder(o);
                  }}
                  onOpenVoid={(o) => {
                    setNotice(null);
                    setVoidTarget(o);
                  }}
                  onOpenRefund={(o) => {
                    setNotice(null);
                    setRefundTarget(o);
                  }}
                />
              ))}
            </div>
          )}

          <SameShiftVoidModal
            order={voidTarget}
            isOnline={pos.isOnline}
            voidQuota={getOfflineVoidQuotaStatus(pos.shiftOrders, pos.leaseState)}
            hasManagerVerifier={pos.hasManagerVerifier}
            onClose={() => setVoidTarget(null)}
            onConfirmVoid={pos.voidOrder}
            onSuccess={(receiptNo) => {
              setVoidTarget(null);
              setNotice(`Struk ${receiptNo} berhasil dibatalkan (Void).`);
            }}
          />

          <CrossShiftRefundModal
            key={refundTarget?.id ?? "refund-modal"}
            order={refundTarget}
            credentials={pos.credentials}
            onClose={() => setRefundTarget(null)}
            onSuccess={(refundNo) => {
              setRefundTarget(null);
              setNotice(`Pengajuan retur ${refundNo} terkirim ke kotak persetujuan Tenant Admin.`);
            }}
          />
        </div>
      </PosSessionGate>
    </PosAppShell>
  );
}
