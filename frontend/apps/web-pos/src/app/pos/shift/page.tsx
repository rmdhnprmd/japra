"use client";

import { PosAppShell } from "@/components/pos/PosAppShell";
import { PosSessionGate } from "@/components/pos/shell/PosSessionGate";
import { ActiveShiftOverview } from "@/components/pos/shift/ActiveShiftOverview";
import { CashMovementForm } from "@/components/pos/shift/CashMovementForm";
import { CloseShiftBlindForm } from "@/components/pos/shift/CloseShiftBlindForm";
import { OpenShiftForm } from "@/components/pos/shift/OpenShiftForm";
import { PosAlert, PosPageHeader, usePosFeedback } from "@/components/pos/ui";
import { usePosMessages } from "@/components/pos/usePosLocale";
import { usePosSession } from "@/lib/pos/PosSessionContext";
import { notify } from "@japra/ui/toast";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function PosShiftPage() {
  const pos = usePosSession();
  const m = usePosMessages();
  const router = useRouter();

  const [busy, setBusy] = useState(false);
  const { error, setError, notice, setNotice, clearFeedback } = usePosFeedback();

  const canCoverShift = Boolean(pos.bootstrap?.actor.roles.includes("BRANCH_MANAGER"));

  async function runShiftAction(
    action: () => Promise<{ ok: boolean; message?: string }>,
    fallbackError: string,
    onSuccess: () => void,
  ): Promise<boolean> {
    setBusy(true);
    clearFeedback();
    try {
      const res = await action();
      if (!res.ok) {
        setError(res.message ?? fallbackError);
        return false;
      }
      onSuccess();
      return true;
    } finally {
      setBusy(false);
    }
  }

  return (
    <PosAppShell>
      <PosSessionGate>
        <div className="mx-auto max-w-3xl space-y-5">
          <PosPageHeader
            title={m.pos.shift.title}
            description="Kelola modal awal kasir, mutasi kas masuk/keluar, dan penutupan register dengan hitung buta."
          />

          {error ? <PosAlert tone="danger">{error}</PosAlert> : null}
          {notice ? <PosAlert tone="positive">{notice}</PosAlert> : null}

          {!pos.activeShift ? (
            <OpenShiftForm
              canCoverShift={canCoverShift}
              busy={busy}
              disabled={pos.guard.leaseExpired || pos.guard.hardExportOnlyLock}
              onOpenShift={async (openingFloat, isCoverShift, coverReason) => {
                await runShiftAction(
                  () => pos.openShift(openingFloat, isCoverShift, coverReason),
                  "Gagal membuka shift kasir.",
                  () => {
                    notify.success("Shift kasir berhasil dibuka.");
                    router.push("/pos/register");
                  },
                );
              }}
            />
          ) : (
            <div className="space-y-5">
              <ActiveShiftOverview
                shift={pos.activeShift}
                orderCount={pos.shiftOrders.length}
                shiftOrders={pos.shiftOrders}
                onPrintSummary={pos.printShiftSummary}
              />

              <CashMovementForm
                busy={busy}
                onSubmitMovement={(moveType, amount, notes) =>
                  runShiftAction(
                    () => pos.recordCashMovement(moveType, amount, notes),
                    "Gagal menyimpan mutasi kas.",
                    () =>
                      setNotice(
                        `${moveType === "CASH_IN" ? "Kas Masuk" : "Kas Keluar"} berhasil dicatat ke shift aktif.`,
                      ),
                  )
                }
              />

              <CloseShiftBlindForm
                busy={busy}
                onCloseShift={(actualCash, varianceRes, notes) =>
                  runShiftAction(
                    () => pos.closeShift(actualCash, varianceRes, notes),
                    "Gagal menutup register.",
                    () => setNotice("Register ditutup dan ringkasan Z-Report siap dicetak."),
                  )
                }
              />
            </div>
          )}
        </div>
      </PosSessionGate>
    </PosAppShell>
  );
}
