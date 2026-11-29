"use client";

import { usePosSession } from "@/lib/pos/PosSessionContext";
import { cn } from "@japra/ui";
import { LogOut, Unlock } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { PinKeypadGrid } from "./PinKeypadGrid";
import { formatPosRoleLabel, getActorInitials } from "./shell/posFormatters";
import { PosAlert, PosButton, PosModal } from "./ui";
import { usePosMessages } from "./usePosLocale";

const PIN_SLOTS = [0, 1, 2, 3, 4, 5];

export function IdleLockOverlay() {
  const pos = usePosSession();
  const m = usePosMessages();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);

  const actorName = pos.bootstrap?.actor.full_name ?? "Kasir POS";
  const staffId =
    pos.bootstrap?.actor.staff_id ??
    (pos.bootstrap?.actor.roles.map(formatPosRoleLabel).join(", ") || "-");

  const submitPin = useCallback(
    async (pinValue: string) => {
      if (pinValue.length !== 6 || busy) return;
      setBusy(true);
      setError(null);
      const res = await pos.unlockTerminal(pinValue);
      setBusy(false);
      if (!res.ok) {
        setError(res.error ?? "PIN POS 6-digit tidak valid.");
        setShake(true);
        window.setTimeout(() => {
          setShake(false);
          setPin("");
        }, 360);
      }
    },
    [busy, pos],
  );

  const appendDigit = useCallback(
    (digit: string) => {
      if (busy) return;
      setPin((prev) => {
        if (prev.length >= 6) return prev;
        const next = `${prev}${digit}`;
        if (next.length === 6) {
          void submitPin(next);
        }
        return next;
      });
    },
    [busy, submitPin],
  );

  const handleBackspace = useCallback(() => {
    if (busy) return;
    setError(null);
    setPin((prev) => prev.slice(0, -1));
  }, [busy]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        appendDigit(e.key);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === "Enter" && pin.length === 6) {
        e.preventDefault();
        void submitPin(pin);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [appendDigit, handleBackspace, pin, submitPin]);

  return (
    <PosModal
      open
      dismissible={false}
      ariaLabel={m.pos.lockModal.title}
      maxWidthClassName="max-w-sm"
    >
      <div className="space-y-4 text-center">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-contrast font-display text-base font-extrabold text-contrast-ink shadow-sm">
          {getActorInitials(actorName)}
        </div>

        <div>
          <h2 className="font-display text-lg font-bold text-ink">{m.pos.lockModal.title}</h2>
          <p className="mt-0.5 text-xs font-semibold text-ink">{actorName}</p>
          <p className="font-mono text-[11px] text-muted">{staffId}</p>
        </div>

        {!pos.isOnline && !pos.actorHasPinVerifier ? (
          <PosAlert tone="warning" className="text-left">
            Verifier PIN lokal belum tersimpan. Hubungkan internet untuk membuka kunci terminal.
          </PosAlert>
        ) : null}

        {error ? (
          <PosAlert tone="danger" className="text-left">
            {error}
          </PosAlert>
        ) : null}

        <div
          aria-label={`Masukkan PIN POS, ${pin.length} dari 6 digit terisi`}
          className={cn("flex justify-center gap-2.5 py-2", shake && "pos-pin-shake")}
        >
          {PIN_SLOTS.map((slot) => {
            const filled = slot < pin.length;
            return (
              <span
                key={slot}
                className={cn(
                  "flex size-4 items-center justify-center rounded-full border transition duration-150",
                  filled
                    ? "scale-110 border-accent bg-accent"
                    : "border-line-strong bg-surface-2",
                )}
              />
            );
          })}
        </div>

        <PinKeypadGrid
          disabled={busy || (!pos.isOnline && !pos.actorHasPinVerifier)}
          onDigit={appendDigit}
          onBackspace={handleBackspace}
          onClear={() => {
            setError(null);
            setPin("");
          }}
        />

        <div className="space-y-2 pt-1">
          <PosButton
            variant="contrast"
            size="lg"
            loading={busy}
            disabled={pin.length < 6 || (!pos.isOnline && !pos.actorHasPinVerifier)}
            leftIcon={<Unlock className="size-4" aria-hidden />}
            onClick={() => void submitPin(pin)}
            className="w-full"
          >
            {m.pos.lockModal.unlockBtn}
          </PosButton>

          <PosButton
            variant="ghost"
            size="sm"
            leftIcon={<LogOut className="size-3.5" aria-hidden />}
            onClick={() => void pos.switchCashier()}
            className="w-full"
          >
            {m.pos.lockModal.switchUserBtn}
          </PosButton>
        </div>
      </div>
    </PosModal>
  );
}
