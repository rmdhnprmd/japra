"use client";

import { Check, Copy, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { PosButton, PosCard } from "./ui";

interface PairedEoekCardProps {
  eoek: string;
  busy: boolean;
  onContinue: () => void;
}

export function PairedEoekCard({ eoek, busy, onContinue }: PairedEoekCardProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopyEoek() {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    await navigator.clipboard.writeText(eoek).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <PosCard padding="lg" className="mx-auto w-full max-w-md shadow-[var(--shadow-elevated)]">
      <div className="flex items-start gap-3">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-accent-border bg-accent-soft text-accent">
          <ShieldCheck className="size-5" aria-hidden />
        </div>
        <div>
          <p className="font-mono text-xs font-medium uppercase tracking-wider text-accent">
            Perangkat Berhasil Diikat
          </p>
          <h2 className="mt-0.5 font-display text-lg font-semibold text-ink">
            Catat Emergency Offline Override Key (EOEK)
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            EOEK 16-karakter ini digunakan untuk kalibrasi jam & ekspor cadangan darurat saat offline. Kunci hanya ditampilkan satu kali.
          </p>
        </div>
      </div>

      <div className="mt-5 rounded-xl border border-accent-border bg-accent-soft/60 p-4 text-center">
        <p className="font-mono text-xl font-bold tracking-[0.18em] text-ink select-all">
          {eoek}
        </p>
        <PosButton
          type="button"
          variant="secondary"
          size="sm"
          leftIcon={copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
          onClick={() => void handleCopyEoek()}
          className="mt-3"
        >
          {copied ? "EOEK Disalin" : "Salin EOEK 16-Karakter"}
        </PosButton>
      </div>

      <PosButton
        type="button"
        variant="primary"
        size="lg"
        loading={busy}
        onClick={onContinue}
        className="mt-5 w-full"
      >
        Saya Sudah Mencatat EOEK · Lanjut ke Kasir
      </PosButton>
    </PosCard>
  );
}
