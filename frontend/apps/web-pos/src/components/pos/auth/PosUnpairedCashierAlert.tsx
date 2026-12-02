"use client";

import { PosAlert, PosButton } from "@/components/pos/ui";
import { ArrowRight } from "lucide-react";

interface PosUnpairedCashierAlertProps {
  disabled: boolean;
  onOpenManagerLogin: () => void;
}

export function PosUnpairedCashierAlert({ disabled, onOpenManagerLogin }: PosUnpairedCashierAlertProps) {
  return (
    <PosAlert
      tone="warning"
      title="Perangkat Belum Terikat ke Cabang"
      actionLayout="stacked"
      className="mt-4"
      action={
        <PosButton
          type="button"
          size="sm"
          variant="secondary"
          disabled={disabled}
          onClick={onOpenManagerLogin}
          rightIcon={<ArrowRight className="size-3.5" aria-hidden />}
          className="border-transparent bg-[var(--tint-ink-peach)] text-[var(--tint-peach)] shadow-xs hover:bg-[var(--tint-ink-peach)] hover:opacity-90"
        >
          Buka Login Manajer
        </PosButton>
      }
    >
      Kredensial kasir valid, tetapi perangkat/browser ini belum diikat. Minta Manajer Cabang atau
      Admin Tenant masuk melalui tab{" "}
      <span className="font-semibold whitespace-nowrap">Email Manajer / Admin</span> terlebih dahulu
      untuk mengikat perangkat.
    </PosAlert>
  );
}
