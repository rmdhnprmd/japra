"use client";

import { PosAlert, PosButton } from "@/components/pos/ui";

interface PosUnpairedCashierAlertProps {
  disabled: boolean;
  onOpenManagerLogin: () => void;
}

export function PosUnpairedCashierAlert({ disabled, onOpenManagerLogin }: PosUnpairedCashierAlertProps) {
  return (
    <PosAlert
      tone="warning"
      title="Perangkat Belum Terikat ke Cabang"
      className="mt-4"
      action={
        <PosButton
          type="button"
          size="sm"
          variant="secondary"
          disabled={disabled}
          onClick={onOpenManagerLogin}
        >
          Buka Login Manajer
        </PosButton>
      }
    >
      Kredensial kasir valid, tetapi perangkat/browser ini belum diikat. Minta Manajer Cabang atau
      Admin Tenant masuk melalui tab <span className="font-semibold">Email Manajer / Admin</span>{" "}
      terlebih dahulu untuk mengikat perangkat.
    </PosAlert>
  );
}
