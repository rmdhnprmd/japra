"use client";

import { ShieldAlert } from "lucide-react";
import { useState } from "react";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import {
  ErpButton,
  ErpInput,
  ErpPinInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";

interface PosDeviceForceCloseFormProps {
  deviceId: string;
  submitting: boolean;
  onForceCloseShift: (
    deviceId: string,
    payload: {
      actual_closing_cash: number;
      variance_resolution: "EXPENSE_OR_OVERAGE" | "STAFF_RECEIVABLE";
      notes: string;
    },
  ) => Promise<boolean>;
  onDone: () => void;
}

export function PosDeviceForceCloseForm({
  deviceId,
  submitting,
  onForceCloseShift,
  onDone,
}: PosDeviceForceCloseFormProps) {
  const [actualCash, setActualCash] = useState("0");
  const [varianceRes, setVarianceRes] = useState<"EXPENSE_OR_OVERAGE" | "STAFF_RECEIVABLE">(
    "EXPENSE_OR_OVERAGE",
  );
  const [closeNotes, setCloseNotes] = useState("");

  return (
    <div className="mt-4 grid gap-2.5 rounded-xl border border-line bg-bg p-4 md:grid-cols-4">
      <ErpInput
        noMargin
        mono
        type="number"
        min="0"
        aria-label="Counted physical cash (Rp)"
        placeholder="Counted physical cash (Rp)"
        value={actualCash}
        onChange={(e) => setActualCash(e.target.value)}
        className="bg-surface py-1.5"
      />
      <ErpSelect
        noMargin
        aria-label="Variance resolution"
        value={varianceRes}
        onChange={(e) =>
          setVarianceRes(e.target.value as "EXPENSE_OR_OVERAGE" | "STAFF_RECEIVABLE")
        }
        className="bg-surface py-1.5"
      >
        <option value="EXPENSE_OR_OVERAGE">Post Variance to Expense / Overage</option>
        <option value="STAFF_RECEIVABLE">Cashier Receivable (PP 36/2021)</option>
      </ErpSelect>
      <ErpInput
        noMargin
        aria-label="Force-close notes"
        placeholder="Force-close notes"
        value={closeNotes}
        onChange={(e) => setCloseNotes(e.target.value)}
        className="bg-surface py-1.5"
      />
      <ErpButton
        variant="cta"
        size="sm"
        disabled={submitting}
        onClick={async () => {
          const ok = await onForceCloseShift(deviceId, {
            actual_closing_cash: Number(actualCash || 0),
            variance_resolution: varianceRes,
            notes: closeNotes || "Force close via ERP POS Hub",
          });
          if (ok) {
            onDone();
          }
        }}
      >
        Confirm Force Close
      </ErpButton>
    </div>
  );
}

interface PosDeviceDecommissionFormProps {
  deviceId: string;
  submitting: boolean;
  onForceDecommission: (
    deviceId: string,
    payload: { online_pin: string; reason: string; expected_unreconciled_cash: number },
  ) => Promise<boolean>;
  onDone: () => void;
}

export function PosDeviceDecommissionForm({
  deviceId,
  submitting,
  onForceDecommission,
  onDone,
}: PosDeviceDecommissionFormProps) {
  const [decommPin, setDecommPin] = useState("");
  const [decommReason, setDecommReason] = useState("");
  const [decommCash, setDecommCash] = useState("0");

  return (
    <ErpCallout tone="danger" className="mt-4 space-y-2.5 bg-danger-soft/40 p-4">
      <p className="flex items-center gap-1.5 text-[11px] font-medium text-danger-ink">
        <ShieldAlert className="size-3.5" aria-hidden />
        <span>
          High-Risk Tenant Admin Action: Requires active 2FA, no active 24h PIN cooldown, and a verified
          External Auditor email.
        </span>
      </p>
      <div className="grid gap-2 md:grid-cols-4">
        <ErpPinInput
          noMargin
          aria-label="Tenant Admin Online PIN"
          placeholder="Tenant Admin Online PIN"
          value={decommPin}
          onValueChange={setDecommPin}
          className="bg-surface py-1.5"
        />
        <ErpInput
          noMargin
          mono
          type="number"
          min="0"
          aria-label="Estimated lost cash (Rp)"
          placeholder="Estimated lost cash (Rp)"
          value={decommCash}
          onChange={(e) => setDecommCash(e.target.value)}
          className="bg-surface py-1.5"
        />
        <ErpInput
          noMargin
          aria-label="Decommission reason"
          placeholder="Reason (e.g., tablet lost or damaged beyond repair)"
          value={decommReason}
          onChange={(e) => setDecommReason(e.target.value)}
          className="bg-surface py-1.5"
        />
        <ErpButton
          variant="danger"
          size="sm"
          disabled={submitting || decommPin.trim().length < 6 || decommReason.trim().length < 5}
          onClick={async () => {
            const ok = await onForceDecommission(deviceId, {
              online_pin: decommPin.trim(),
              reason: decommReason.trim(),
              expected_unreconciled_cash: Number(decommCash || 0),
            });
            if (ok) {
              onDone();
            }
          }}
        >
          Decommission Permanently
        </ErpButton>
      </div>
    </ErpCallout>
  );
}