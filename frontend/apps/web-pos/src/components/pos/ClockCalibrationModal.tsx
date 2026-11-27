"use client";

import { AlertTriangle } from "lucide-react";
import { useState, type FormEvent } from "react";
import { PosAlert, PosButton, PosInput, PosModal, PosModalHeader } from "./ui";
import { usePosMessages } from "./usePosLocale";

interface ClockCalibrationModalProps {
  onCalibrate: (params: {
    managerPin: string;
    eoek: string;
    targetStoreIsoTime: string;
  }) => Promise<{ ok: boolean; message?: string }>;
}

function toLocalDateTimeInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function ClockCalibrationModal({ onCalibrate }: ClockCalibrationModalProps) {
  const m = usePosMessages();
  const [managerPin, setManagerPin] = useState("");
  const [eoek, setEoek] = useState("");
  const [storeDateTime, setStoreDateTime] = useState(() => toLocalDateTimeInputValue(new Date()));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await onCalibrate({
      managerPin: managerPin.trim(),
      eoek: eoek.trim().toUpperCase(),
      targetStoreIsoTime: new Date(storeDateTime).toISOString(),
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.message ?? "Kalibrasi waktu ditolak. Periksa PIN Manajer dan EOEK.");
    }
  }

  return (
    <PosModal
      open
      dismissible={false}
      ariaLabel={m.pos.clockModal.title}
      maxWidthClassName="max-w-md"
      panelClassName="border-danger-border"
    >
      <PosModalHeader
        icon={<AlertTriangle className="size-5" aria-hidden />}
        tone="danger"
        iconBoxSize="lg"
        divided={false}
        title={m.pos.clockModal.title}
        subtitle={m.pos.clockModal.body}
      />

      {error ? (
        <PosAlert tone="danger" className="mt-4">
          {error}
        </PosAlert>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
        <PosInput
          label={m.pos.clockModal.managerPinLabel}
          type="password"
          numericOnly
          maxLength={6}
          required
          mono
          autoComplete="one-time-code"
          placeholder="6 digit PIN Manajer"
          value={managerPin}
          onChange={(e) => setManagerPin(e.target.value)}
        />

        <PosInput
          label={m.pos.clockModal.eoekLabel}
          labelRight={`${eoek.length}/16`}
          type="text"
          maxLength={16}
          required
          mono
          placeholder="XXXX-XXXX-XXXX-XXXX"
          value={eoek}
          onChange={(e) => setEoek(e.target.value.toUpperCase())}
          className="uppercase"
        />

        <PosInput
          label={m.pos.clockModal.manualTimeLabel}
          type="datetime-local"
          required
          mono
          value={storeDateTime}
          onChange={(e) => setStoreDateTime(e.target.value)}
        />

        <PosButton type="submit" variant="danger" size="lg" loading={busy} className="w-full">
          {m.pos.clockModal.calibrateBtn}
        </PosButton>
      </form>
    </PosModal>
  );
}
