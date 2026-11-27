"use client";

import { HeldBillCard } from "@/components/pos/held-bills/HeldBillCard";
import { PosAppShell } from "@/components/pos/PosAppShell";
import { PosSessionGate } from "@/components/pos/shell/PosSessionGate";
import { PosEmptyState, PosLinkButton, PosPageHeader } from "@/components/pos/ui";
import { usePosMessages } from "@/components/pos/usePosLocale";
import { usePosSession } from "@/lib/pos/PosSessionContext";
import { notify } from "@japra/ui/toast";
import { ArrowLeft, FileText } from "lucide-react";
import { useRouter } from "next/navigation";

export default function PosHeldBillsPage() {
  const pos = usePosSession();
  const m = usePosMessages();
  const router = useRouter();

  async function handleDiscard(id: string) {
    await pos.discardHeldBill(id);
    notify.success("Nota tertahan berhasil dihapus.");
  }

  async function handleResume(id: string) {
    await pos.resumeHeldBill(id);
    notify.info("Nota tertahan dimuat kembali ke keranjang.");
    router.push("/pos/register");
  }

  return (
    <PosAppShell>
      <PosSessionGate>
        <div className="mx-auto max-w-4xl space-y-5">
          <PosPageHeader
            title={m.pos.heldBills.title}
            description="Lanjutkan nota pelanggan yang ditahan atau hapus nota yang batal."
            actions={
              <PosLinkButton
                href="/pos/register"
                variant="secondary"
                leftIcon={<ArrowLeft className="size-3.5" aria-hidden />}
              >
                Kembali ke Kasir
              </PosLinkButton>
            }
          />

          {pos.heldBills.length === 0 ? (
            <PosEmptyState
              icon={<FileText className="size-5 text-muted" aria-hidden />}
              title={m.pos.heldBills.empty}
              description="Tekan F4 di layar Kasir saat pelanggan ingin menahan pembayaran sementara."
              action={
                <PosLinkButton href="/pos/register" variant="primary" className="px-5">
                  Buka Kasir
                </PosLinkButton>
              }
            />
          ) : (
            <div className="space-y-3">
              {pos.heldBills.map((bill) => (
                <HeldBillCard
                  key={bill.id}
                  bill={bill}
                  serviceChargeRate={pos.bootstrap?.branch.service_charge_rate ?? 0}
                  isTaxInclusive={pos.bootstrap?.branch.is_tax_inclusive ?? false}
                  branchTaxRate={pos.bootstrap?.branch.tax_rate ?? 0}
                  onDiscard={handleDiscard}
                  onResume={handleResume}
                />
              ))}
            </div>
          )}
        </div>
      </PosSessionGate>
    </PosAppShell>
  );
}
