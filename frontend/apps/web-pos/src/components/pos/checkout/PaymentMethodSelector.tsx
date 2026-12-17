"use client";

import type { PosPaymentMethod } from "@japra/api-contract";
import { usePosMessages } from "@/components/pos/usePosLocale";
import { cn } from "@japra/ui";
import { Banknote, CreditCard, Landmark, Layers, QrCode, type LucideIcon } from "lucide-react";

interface PaymentMethodSelectorProps {
  value: PosPaymentMethod;
  isOnline: boolean;
  locked: boolean;
  onChange: (method: PosPaymentMethod) => void;
}

export function PaymentMethodSelector({
  value,
  isOnline,
  locked,
  onChange,
}: PaymentMethodSelectorProps) {
  const m = usePosMessages();

  const methods: Array<{
    key: PosPaymentMethod;
    label: string;
    hint: string;
    icon: LucideIcon;
    fullSpan?: boolean;
  }> = [
    {
      key: "CASH",
      label: m.pos.register.cashMethod,
      hint: "Laci kas",
      icon: Banknote,
    },
    {
      key: "QRIS",
      label: m.pos.register.qrisMethod,
      hint: isOnline ? "Kode otomatis" : "Perlu online",
      icon: QrCode,
    },
    {
      key: "DEBIT_CARD",
      label: m.pos.register.debitMethod,
      hint: "Mesin EDC (Debit/Kredit)",
      icon: CreditCard,
    },
    {
      key: "TRANSFER",
      label: m.pos.register.transferMethod,
      hint: "Rekening bank",
      icon: Landmark,
    },
    {
      key: "SPLIT",
      label: "Split-Tender (Gabungan)",
      hint: "Tunai + EDC / QRIS / Transfer",
      icon: Layers,
      fullSpan: true,
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Metode pembayaran">
      {methods.map((item) => {
        const active = value === item.key;
        const Icon = item.icon;
        return (
          <button
            key={item.key}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={locked}
            onClick={() => onChange(item.key)}
            className={cn(
              "flex cursor-pointer items-center gap-3 rounded-[var(--r-card)] border px-3.5 py-2.5 text-left transition duration-150 disabled:cursor-not-allowed disabled:opacity-55",
              item.fullSpan ? "col-span-2" : "",
              active
                ? "border-accent-border bg-accent-soft text-accent-text shadow-xs ring-1 ring-accent-border/40"
                : "border-line bg-surface text-ink hover:border-line-strong hover:bg-surface-2",
            )}
          >
            <span
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-xl",
                active ? "bg-accent text-accent-ink" : "bg-surface-2 text-muted",
              )}
            >
              <Icon className="size-4" aria-hidden />
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block truncate font-display text-xs font-bold">{item.label}</span>
              <span className="block truncate text-[11px] text-muted">{item.hint}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
