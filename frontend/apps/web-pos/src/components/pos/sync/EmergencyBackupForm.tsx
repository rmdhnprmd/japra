"use client";

import { PosAlert, PosButton, PosCard, PosInput, usePosFeedback } from "@/components/pos/ui";
import { usePosMessages } from "@/components/pos/usePosLocale";
import { Download, ShieldAlert } from "lucide-react";
import { useState, type FormEvent } from "react";

interface EmergencyBackupFormProps {
  eoekLast4?: string | null;
  onExportBackup: (eoek: string) => Promise<{ ok: boolean; message?: string }>;
}

export function EmergencyBackupForm({ eoekLast4, onExportBackup }: EmergencyBackupFormProps) {
  const m = usePosMessages();
  const [eoek, setEoek] = useState("");
  const [busy, setBusy] = useState(false);
  const { error, setError, notice: success, setNotice: setSuccess, clearFeedback } = usePosFeedback();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    clearFeedback();

    const res = await onExportBackup(eoek.trim());
    setBusy(false);

    if (!res.ok) {
      setError(res.message ?? "Gagal mengenkripsi berkas cadangan.");
      return;
    }

    setSuccess(
      "Berkas .japra-pos-backup terenkripsi (AES-256-GCM + tanda tangan ECDSA) berhasil diunduh.",
    );
    setEoek("");
  }

  return (
    <PosCard padding="lg" className="space-y-4">
      <div className="flex items-start gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-2 text-ink">
          <ShieldAlert className="size-5" aria-hidden />
        </div>
        <div>
          <h2 className="font-display text-base font-semibold text-ink">
            {m.pos.syncQueue.exportBackupTitle}
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">
            {m.pos.syncQueue.exportBackupDesc}
          </p>
        </div>
      </div>

      {error ? <PosAlert tone="danger">{error}</PosAlert> : null}
      {success ? <PosAlert tone="positive">{success}</PosAlert> : null}

      <form onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <PosInput
          label="Kunci Ekspor Offline Darurat (EOEK)"
          labelRight={
            eoekLast4 ? `Akhiran kunci: ••••${eoekLast4} (${eoek.length}/16)` : `${eoek.length}/16`
          }
          required
          maxLength={16}
          mono
          placeholder={m.pos.syncQueue.eoekInputPlaceholder}
          value={eoek}
          onChange={(e) => setEoek(e.target.value.toUpperCase())}
          className="uppercase"
        />

        <PosButton
          type="submit"
          variant="secondary"
          size="md"
          loading={busy}
          disabled={eoek.trim().length === 0}
          leftIcon={<Download className="size-4" aria-hidden />}
        >
          {m.pos.syncQueue.exportBtn}
        </PosButton>
      </form>
    </PosCard>
  );
}
