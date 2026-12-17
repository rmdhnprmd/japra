"use client";

import type { PosPaymentChannelDto, PosPaymentMethod } from "@japra/api-contract";
import { PosAlert, PosButton } from "@/components/pos/ui";
import { usePosMessages } from "@/components/pos/usePosLocale";
import { formatIdr } from "@japra/shared";
import { ArrowRight, CheckCircle2, CreditCard, Landmark } from "lucide-react";

export interface ManualPaymentDetails {
  pos_payment_channel_id: string | null;
  payment_method: Exclude<PosPaymentMethod, "CASH" | "QRIS" | "SPLIT">;
  card_type: string | null;
  approval_code: string;
  rrn: string;
  last4: string;
}

interface ManualPaymentSectionProps {
  method: Exclude<PosPaymentMethod, "CASH" | "QRIS" | "SPLIT">;
  total: number;
  isOnline: boolean;
  busy: boolean;
  channels: readonly PosPaymentChannelDto[];
  details: ManualPaymentDetails;
  onChangeDetails: (next: ManualPaymentDetails) => void;
  onConfirm: () => void;
}

export function ManualPaymentSection({
  method,
  total,
  isOnline,
  busy,
  channels,
  details,
  onChangeDetails,
  onConfirm,
}: ManualPaymentSectionProps) {
  const m = usePosMessages();
  const isCard = method === "DEBIT_CARD" || method === "CREDIT_CARD";
  const Icon = isCard ? CreditCard : Landmark;

  const matchingChannels = channels.filter((c) =>
    isCard
      ? c.payment_method === "DEBIT_CARD" || c.payment_method === "CREDIT_CARD"
      : c.payment_method === method,
  );
  const selectedChannel =
    matchingChannels.find((c) => c.id === details.pos_payment_channel_id) ?? matchingChannels[0] ?? null;

  const requiresEdc = Boolean(selectedChannel?.requires_edc_details || isCard);
  const missingApproval =
    Boolean(selectedChannel?.requires_edc_details) && details.approval_code.trim() === "";

  const title = isCard ? "Verifikasi Mesin EDC (Debit / Kredit)" : "Verifikasi Transfer Bank / E-Wallet";

  return (
    <div className="space-y-3.5">
      {!isOnline ? (
        <PosAlert tone="warning" title="Pencatatan Offline Aktif">
          Pastikan pembayaran sudah terkonfirmasi. Struk akan disimpan di IndexedDB dan disinkronkan
          saat server kembali online.
        </PosAlert>
      ) : null}

      <div className="space-y-3 rounded-xl border border-line bg-surface-2/60 p-4">
        <div className="flex items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-accent-border bg-accent-soft text-accent">
            <Icon className="size-5" aria-hidden />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink">{title}</p>
            <p className="text-xs text-muted">
              Tagihan:{" "}
              <span className="font-mono font-semibold text-ink tabular-nums">
                {formatIdr(total)}
              </span>
            </p>
          </div>
        </div>

        {matchingChannels.length > 0 ? (
          <div>
            <label htmlFor="manual-channel-select" className="block text-[11px] font-semibold text-muted">
              Kanal / Mesin EDC / Bank Tujuan
            </label>
            <select
              id="manual-channel-select"
              value={selectedChannel?.id ?? ""}
              onChange={(e) => {
                const ch = matchingChannels.find((c) => c.id === e.target.value) ?? null;
                onChangeDetails({
                  ...details,
                  pos_payment_channel_id: ch?.id ?? null,
                  payment_method:
                    (ch?.payment_method as ManualPaymentDetails["payment_method"]) ?? method,
                  card_type: ch?.card_type ?? details.card_type,
                });
              }}
              className="mt-1 h-10 w-full rounded-xl border border-line-strong bg-bg px-3 text-xs text-ink focus:border-accent focus:outline-none"
            >
              {matchingChannels.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.name}
                  {ch.bank_name ? ` (${ch.bank_name})` : ""}
                  {ch.mdr_rate_pct > 0 ? ` — MDR ${ch.mdr_rate_pct}%` : ""}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {requiresEdc ? (
          <div className="grid gap-2.5 sm:grid-cols-3">
            <div>
              <label htmlFor="edc-approval" className="block text-[11px] font-semibold text-muted">
                Approval Code {selectedChannel?.requires_edc_details ? "*" : ""}
              </label>
              <input
                id="edc-approval"
                type="text"
                maxLength={64}
                placeholder="APV123456"
                value={details.approval_code}
                onChange={(e) =>
                  onChangeDetails({ ...details, approval_code: e.target.value.toUpperCase() })
                }
                className="mt-1 h-9 w-full rounded-lg border border-line-strong bg-bg px-2.5 font-mono text-xs text-ink focus:border-accent focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="edc-rrn" className="block text-[11px] font-semibold text-muted">
                RRN
              </label>
              <input
                id="edc-rrn"
                type="text"
                maxLength={64}
                placeholder="000123456789"
                value={details.rrn}
                onChange={(e) => onChangeDetails({ ...details, rrn: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-line-strong bg-bg px-2.5 font-mono text-xs text-ink focus:border-accent focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="edc-last4" className="block text-[11px] font-semibold text-muted">
                4 Digit Kartu
              </label>
              <input
                id="edc-last4"
                type="text"
                maxLength={4}
                placeholder="4321"
                value={details.last4}
                onChange={(e) =>
                  onChangeDetails({
                    ...details,
                    last4: e.target.value.replace(/\D/g, "").slice(0, 4),
                  })
                }
                className="mt-1 h-9 w-full rounded-lg border border-line-strong bg-bg px-2.5 font-mono text-xs text-ink focus:border-accent focus:outline-none"
              />
            </div>
          </div>
        ) : (
          <ul className="space-y-1.5 border-t border-line pt-2.5 text-xs text-muted">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-accent" aria-hidden />
              <span>Pastikan mutasi masuk sesuai nominal sebelum menyimpan transaksi.</span>
            </li>
          </ul>
        )}
      </div>

      <PosButton
        variant="primary"
        size="lg"
        loading={busy}
        disabled={missingApproval}
        rightIcon={<ArrowRight className="size-4" aria-hidden />}
        onClick={onConfirm}
        className="w-full"
      >
        {m.pos.register.confirmCashPayment} ({selectedChannel?.name ?? (isCard ? "EDC" : "Transfer")})
      </PosButton>
    </div>
  );
}
