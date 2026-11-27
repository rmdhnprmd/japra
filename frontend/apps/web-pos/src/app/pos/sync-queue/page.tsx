"use client";

import { PosAppShell } from "@/components/pos/PosAppShell";
import { PosSessionGate } from "@/components/pos/shell/PosSessionGate";
import { EmergencyBackupForm } from "@/components/pos/sync/EmergencyBackupForm";
import { PendingSyncOrdersCard } from "@/components/pos/sync/PendingSyncOrdersCard";
import { PosButton, PosPageHeader, PosStatCard } from "@/components/pos/ui";
import { usePosMessages } from "@/components/pos/usePosLocale";
import { usePosSession } from "@/lib/pos/PosSessionContext";
import { notify } from "@japra/ui/toast";
import { Clock, Layers, Receipt, RefreshCw } from "lucide-react";

export default function PosSyncQueuePage() {
  const pos = usePosSession();
  const m = usePosMessages();

  const hoursRounded = Math.round(pos.guard.hoursSinceLastSync);

  async function handleSyncNow() {
    const outcome = await pos.triggerSyncNow();
    if (outcome.offline) {
      notify.error("Server tidak terjangkau. Transaksi tetap aman di penyimpanan lokal.", {
        id: "pos-sync-now",
      });
      return;
    }
    if (outcome.failedReason) {
      notify.error(outcome.failedReason, { id: "pos-sync-now" });
      return;
    }
    if (outcome.stillProcessing) {
      notify.info("Batch sudah diterima server dan sedang diproses. Status diperbarui otomatis.", {
        id: "pos-sync-now",
      });
      return;
    }
    if (outcome.syncedCount > 0) {
      notify.success(`Sinkronisasi selesai (${outcome.syncedCount} item terkonfirmasi server).`, {
        id: "pos-sync-now",
      });
      return;
    }
    notify.info("Tidak ada antrean tertunda untuk disinkronkan.", { id: "pos-sync-now" });
  }

  return (
    <PosAppShell>
      <PosSessionGate>
        <div className="mx-auto max-w-4xl space-y-5">
          <PosPageHeader
            title={m.pos.syncQueue.title}
            description="Pantau antrean transaksi lokal IndexedDB, kirim ke server ERP, atau ekspor cadangan terenkripsi."
            actions={
              <PosButton
                variant="primary"
                size="md"
                loading={pos.isSyncing}
                disabled={!pos.isOnline}
                leftIcon={<RefreshCw className="size-4" aria-hidden />}
                onClick={() => void handleSyncNow()}
              >
                {m.pos.syncQueue.syncNow}
              </PosButton>
            }
          />

          <div className="grid gap-3 sm:grid-cols-3">
            <PosStatCard
              label={m.pos.syncQueue.pendingReceipts}
              value={pos.pendingQueueCount}
              tone={pos.pendingQueueCount > 0 ? "warning" : "positive"}
              sublabel={
                pos.pendingQueueCount === 0
                  ? "Seluruh struk & shift tersinkron"
                  : pos.pendingShifts.length > 0
                    ? `${pos.pendingOrders.length} struk · ${pos.pendingShifts.length} shift menunggu ACK`
                    : "Menunggu ACK server"
              }
              icon={<Receipt className="size-4" aria-hidden />}
            />

            <PosStatCard
              label="Durasi Offline Berjalan"
              value={`${hoursRounded}j / ${pos.guard.maxHours}j`}
              tone={pos.guard.quotaNearExpiry || pos.guard.leaseExpired ? "warning" : "default"}
              sublabel="Batas kuota lease perangkat"
              icon={<Clock className="size-4" aria-hidden />}
            />

            <PosStatCard
              label="Shift Offline Tertutup"
              value={`${pos.guard.shiftsUsed} / ${pos.guard.maxShifts}`}
              sublabel="Direset saat sinkronisasi berhasil"
              icon={<Layers className="size-4" aria-hidden />}
            />
          </div>

          <PendingSyncOrdersCard orders={pos.pendingOrders} />

          <EmergencyBackupForm
            eoekLast4={pos.bootstrap?.device.eoek_last4}
            onExportBackup={pos.exportBackup}
          />
        </div>
      </PosSessionGate>
    </PosAppShell>
  );
}
