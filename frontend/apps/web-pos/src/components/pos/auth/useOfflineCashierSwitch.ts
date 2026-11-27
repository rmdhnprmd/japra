"use client";

import { usePosSession } from "@/lib/pos/PosSessionContext";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

/** State + submit handler for the local (offline) cashier switch on the login screen. */
export function useOfflineCashierSwitch() {
  const router = useRouter();
  const pos = usePosSession();

  const candidates = pos.offlineSwitchCandidates;
  const actorId = pos.bootstrap?.actor.id;
  const canOfflineSwitch = !pos.isOnline && Boolean(pos.bootstrap) && candidates.length > 0;
  const defaultTargetId =
    candidates.find((c) => c.user_id !== actorId)?.user_id ?? candidates[0]?.user_id ?? "";

  const [targetId, setTargetId] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const effectiveTargetId =
    targetId && candidates.some((c) => c.user_id === targetId) ? targetId : defaultTargetId;

  function selectTarget(id: string) {
    setTargetId(id);
    setError(null);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!effectiveTargetId) return;
    setBusy(true);
    setError(null);
    const res = await pos.switchCashierOffline(effectiveTargetId, pin);
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "PIN POS kasir tidak sesuai.");
      setPin("");
      return;
    }
    router.push("/pos/register");
  }

  return {
    canOfflineSwitch,
    branchName: pos.bootstrap?.branch.name,
    actorId,
    candidates,
    effectiveTargetId,
    pin,
    busy,
    error,
    canSubmit: Boolean(effectiveTargetId) && /^\d{6}$/.test(pin),
    selectTarget,
    setPin,
    submit,
    backToRegister: () => router.push("/pos/register"),
  };
}

export type OfflineCashierSwitchState = ReturnType<typeof useOfflineCashierSwitch>;
