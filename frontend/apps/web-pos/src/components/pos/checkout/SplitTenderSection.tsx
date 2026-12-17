"use client";

import type { PosPaymentChannelDto, PosPaymentMethod } from "@japra/api-contract";
import { PosAlert, PosButton } from "@/components/pos/ui";
import { formatIdr, roundRupiah } from "@japra/shared";
import { ArrowRight, Plus, QrCode, Trash2 } from "lucide-react";

export interface SplitTenderLeg {
  key: string;
  pos_payment_channel_id: string | null;
  payment_method: Exclude<PosPaymentMethod, "SPLIT">;
  card_type: string | null;
  amountStr: string;
  approval_code: string;
  rrn: string;
  last4: string;
}

interface SplitTenderSectionProps {
  total: number;
  isOnline: boolean;
  busy: boolean;
  channels: readonly PosPaymentChannelDto[];
  legs: readonly SplitTenderLeg[];
  onChangeLegs: (next: SplitTenderLeg[]) => void;
  onConfirmSplit: () => void;
  onStartSplitQris: (qrisLeg: SplitTenderLeg) => void;
}

const FALLBACK_METHODS: Array<{
  payment_method: Exclude<PosPaymentMethod, "SPLIT">;
  label: string;
  requiresEdc: boolean;
}> = [
  { payment_method: "CASH", label: "Tunai (Kasir)", requiresEdc: false },
  { payment_method: "DEBIT_CARD", label: "Kartu Debit (EDC)", requiresEdc: true },
  { payment_method: "CREDIT_CARD", label: "Kartu Kredit (EDC)", requiresEdc: true },
  { payment_method: "QRIS", label: "QRIS Dinamis", requiresEdc: false },
  { payment_method: "TRANSFER", label: "Transfer Bank", requiresEdc: false },
];

export function SplitTenderSection({
  total,
  isOnline,
  busy,
  channels,
  legs,
  onChangeLegs,
  onConfirmSplit,
  onStartSplitQris,
}: SplitTenderSectionProps) {
  const sumEntered = legs.reduce((s, l) => s + Math.max(0, Number(l.amountStr) || 0), 0);
  const remaining = roundRupiah(total - sumEntered);
  const qrisLeg = legs.find((l) => l.payment_method === "QRIS" && (Number(l.amountStr) || 0) > 0);
  const hasOfflineQris = Boolean(qrisLeg && !isOnline);

  const missingEdcApproval = legs.some((leg) => {
    const ch = leg.pos_payment_channel_id
      ? channels.find((c) => c.id === leg.pos_payment_channel_id)
      : null;
    return Boolean(ch?.requires_edc_details) && leg.approval_code.trim() === "";
  });

  const validAmounts = legs.length >= 2 && legs.every((l) => (Number(l.amountStr) || 0) > 0);
  const balanced = Math.abs(remaining) <= 1;
  const canSubmit = validAmounts && balanced && !missingEdcApproval && !hasOfflineQris;

  function addLeg() {
    const nextIdx = legs.length + 1;
    const defaultCh = channels.find((c) => c.payment_method !== "CASH") ?? channels[0] ?? null;
    const nextMethod = defaultCh?.payment_method ?? "DEBIT_CARD";
    onChangeLegs([
      ...legs,
      {
        key: `leg-${Date.now()}-${nextIdx}`,
        pos_payment_channel_id: defaultCh?.id ?? null,
        payment_method: nextMethod,
        card_type: defaultCh?.card_type ?? null,
        amountStr: remaining > 0 ? String(remaining) : "",
        approval_code: "",
        rrn: "",
        last4: "",
      },
    ]);
  }

  function updateLeg(key: string, patch: Partial<SplitTenderLeg>) {
    onChangeLegs(legs.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }

  function removeLeg(key: string) {
    if (legs.length <= 2) return;
    onChangeLegs(legs.filter((l) => l.key !== key));
  }

  return (
    <div className="space-y-3.5">
      {hasOfflineQris ? (
        <PosAlert tone="warning" title="QRIS butuh koneksi online">
          Ganti metode QRIS atau tunggu koneksi kembali online untuk memproses QRIS split.
        </PosAlert>
      ) : null}

      <div className="space-y-2.5">
        {legs.map((leg, index) => {
          const ch = leg.pos_payment_channel_id
            ? channels.find((c) => c.id === leg.pos_payment_channel_id)
            : null;
          const isEdc =
            Boolean(ch?.requires_edc_details) ||
            leg.payment_method === "DEBIT_CARD" ||
            leg.payment_method === "CREDIT_CARD";
          const legAmt = Math.max(0, Number(leg.amountStr) || 0);
          const otherSum = sumEntered - legAmt;
          const fillRemaining = Math.max(0, roundRupiah(total - otherSum));

          return (
            <div
              key={leg.key}
              className="space-y-2.5 rounded-xl border border-line bg-surface-2/50 p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-xs font-bold text-ink">
                  Pembayaran #{index + 1}
                </span>
                {legs.length > 2 ? (
                  <button
                    type="button"
                    onClick={() => removeLeg(leg.key)}
                    aria-label={`Hapus pembayaran ${index + 1}`}
                    className="inline-flex size-7 items-center justify-center rounded-lg text-muted transition hover:bg-surface hover:text-danger"
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                  </button>
                ) : null}
              </div>

              <div className="grid gap-2 sm:grid-cols-[1.2fr_1fr]">
                <div>
                  <select
                    aria-label={`Kanal pembayaran ${index + 1}`}
                    value={
                      leg.pos_payment_channel_id
                        ? `ch:${leg.pos_payment_channel_id}`
                        : `m:${leg.payment_method}`
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val.startsWith("ch:")) {
                        const cid = val.slice(3);
                        const found = channels.find((c) => c.id === cid);
                        if (found) {
                          updateLeg(leg.key, {
                            pos_payment_channel_id: found.id,
                            payment_method: found.payment_method,
                            card_type: found.card_type,
                          });
                        }
                      } else if (val.startsWith("m:")) {
                        const pm = val.slice(2) as Exclude<PosPaymentMethod, "SPLIT">;
                        updateLeg(leg.key, {
                          pos_payment_channel_id: null,
                          payment_method: pm,
                          card_type: null,
                        });
                      }
                    }}
                    className="h-9 w-full rounded-lg border border-line-strong bg-bg px-2.5 text-xs text-ink focus:border-accent focus:outline-none"
                  >
                    {channels.length > 0 ? (
                      <optgroup label="Kanal Terkonfigurasi">
                        {channels.map((c) => (
                          <option key={c.id} value={`ch:${c.id}`}>
                            {c.name}
                            {c.bank_name ? ` (${c.bank_name})` : ""}
                          </option>
                        ))}
                      </optgroup>
                    ) : null}
                    <optgroup label="Metode Standar">
                      {FALLBACK_METHODS.map((fm) => (
                        <option key={fm.payment_method} value={`m:${fm.payment_method}`}>
                          {fm.label}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>

                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min="0"
                    step="100"
                    aria-label={`Nominal pembayaran ${index + 1}`}
                    placeholder="Nominal (Rp)"
                    value={leg.amountStr}
                    onChange={(e) => updateLeg(leg.key, { amountStr: e.target.value })}
                    className="h-9 w-full rounded-lg border border-line-strong bg-bg px-2.5 font-mono text-xs text-ink tabular-nums focus:border-accent focus:outline-none"
                  />
                  {fillRemaining > 0 && legAmt !== fillRemaining ? (
                    <button
                      type="button"
                      onClick={() => updateLeg(leg.key, { amountStr: String(fillRemaining) })}
                      className="shrink-0 rounded-lg border border-line-strong bg-surface px-2 text-[11px] font-semibold text-accent-text hover:bg-surface-2"
                    >
                      Sisa
                    </button>
                  ) : null}
                </div>
              </div>

              {isEdc ? (
                <div className="grid gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    maxLength={64}
                    placeholder={
                      ch?.requires_edc_details ? "Approval Code *" : "Approval Code"
                    }
                    value={leg.approval_code}
                    onChange={(e) =>
                      updateLeg(leg.key, { approval_code: e.target.value.toUpperCase() })
                    }
                    className="h-8 rounded-lg border border-line-strong bg-bg px-2 font-mono text-[11px] text-ink focus:border-accent focus:outline-none"
                  />
                  <input
                    type="text"
                    maxLength={64}
                    placeholder="RRN (opsional)"
                    value={leg.rrn}
                    onChange={(e) => updateLeg(leg.key, { rrn: e.target.value })}
                    className="h-8 rounded-lg border border-line-strong bg-bg px-2 font-mono text-[11px] text-ink focus:border-accent focus:outline-none"
                  />
                  <input
                    type="text"
                    maxLength={4}
                    placeholder="Last 4"
                    value={leg.last4}
                    onChange={(e) =>
                      updateLeg(leg.key, {
                        last4: e.target.value.replace(/\D/g, "").slice(0, 4),
                      })
                    }
                    className="h-8 rounded-lg border border-line-strong bg-bg px-2 font-mono text-[11px] text-ink focus:border-accent focus:outline-none"
                  />
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-2 text-xs">
        <button
          type="button"
          onClick={addLeg}
          className="inline-flex cursor-pointer items-center gap-1 font-semibold text-accent-text hover:underline"
        >
          <Plus className="size-3.5" aria-hidden />
          Tambah Metode Lain
        </button>

        <span
          className={
            Math.abs(remaining) <= 1
              ? "font-mono font-bold text-positive tabular-nums"
              : "font-mono font-bold text-danger tabular-nums"
          }
        >
          {Math.abs(remaining) <= 1
            ? "Pas (Lunas)"
            : remaining > 0
              ? `Kurang ${formatIdr(remaining)}`
              : `Lebih ${formatIdr(Math.abs(remaining))}`}
        </span>
      </div>

      {qrisLeg ? (
        <PosButton
          variant="primary"
          size="lg"
          loading={busy}
          disabled={!canSubmit}
          leftIcon={<QrCode className="size-4" aria-hidden />}
          onClick={() => onStartSplitQris(qrisLeg)}
          className="w-full"
        >
          Generate QRIS Split ({formatIdr(Number(qrisLeg.amountStr) || 0)})
        </PosButton>
      ) : (
        <PosButton
          variant="primary"
          size="lg"
          loading={busy}
          disabled={!canSubmit}
          rightIcon={<ArrowRight className="size-4" aria-hidden />}
          onClick={onConfirmSplit}
          className="w-full"
        >
          Selesaikan Split-Tender ({formatIdr(total)})
        </PosButton>
      )}
    </div>
  );
}
