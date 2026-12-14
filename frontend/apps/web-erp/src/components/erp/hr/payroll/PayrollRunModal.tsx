"use client";

import { Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  ErpFormField,
  ErpInput,
  ErpSegmentedControl,
  ErpSwitchField,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { pluralize } from "./payrollUtils";

interface PayrollRunModalProps {
  open: boolean;
  activeStaffCount: number;
  branchId?: string;
  isTa: boolean;
  isBmFallback: boolean;
  submitting: boolean;
  onClose: () => void;
  onGenerate: (payload: {
    branch_id?: string;
    period_year_month: string;
    include_owner?: boolean;
    default_pph21_mode: "NET" | "GROSS_UP";
    auto_calculate_bpjs: boolean;
    auto_deduct_shortage_claims: boolean;
    auto_cap_shortage: boolean;
    notes?: string;
  }) => Promise<boolean>;
}

const PPH21_OPTIONS = [
  { value: "NET" as const, label: "NET (Employee)" },
  { value: "GROSS_UP" as const, label: "GROSS UP (Employer)" },
];

export function PayrollRunModal({
  open,
  activeStaffCount,
  branchId,
  isTa,
  isBmFallback,
  submitting,
  onClose,
  onGenerate,
}: PayrollRunModalProps) {
  return (
    <PayrollRunModalContent
      key={open ? "open" : "closed"}
      open={open}
      activeStaffCount={activeStaffCount}
      branchId={branchId}
      isTa={isTa}
      isBmFallback={isBmFallback}
      submitting={submitting}
      onClose={onClose}
      onGenerate={onGenerate}
    />
  );
}

function PayrollRunModalContent({
  open,
  activeStaffCount,
  branchId,
  isTa,
  isBmFallback,
  submitting,
  onClose,
  onGenerate,
}: PayrollRunModalProps) {
  const [periodYm, setPeriodYm] = useState(() => new Date().toISOString().slice(0, 7));
  const [pph21Mode, setPph21Mode] = useState<"NET" | "GROSS_UP">("NET");
  const [autoBpjs, setAutoBpjs] = useState(true);
  const [autoShortage, setAutoShortage] = useState(true);
  const [includeOwner, setIncludeOwner] = useState(!isBmFallback);
  const [notes, setNotes] = useState("");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const ok = await onGenerate({
      ...(branchId ? { branch_id: branchId } : {}),
      period_year_month: periodYm,
      include_owner: isBmFallback ? false : includeOwner,
      default_pph21_mode: pph21Mode,
      auto_calculate_bpjs: autoBpjs,
      auto_deduct_shortage_claims: autoShortage,
      auto_cap_shortage: true,
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    });
    if (ok) {
      setNotes("");
    }
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      titleId="payroll-run-modal-title"
      title="New Payroll Run"
      titleBadge={
        <ErpStatusBadge tone="surface" mono={false}>
          {pluralize(activeStaffCount, "active staff")}
        </ErpStatusBadge>
      }
      subtitle="Generate auto-split monthly payroll sub-batches with PPh 21 & BPJS."
      panelClassName="w-full max-w-2xl"
      onSubmit={handleSubmit}
      submitting={submitting}
      submitDisabled={!periodYm}
      submitVariant="cta"
      submitIcon={<Plus className="size-3.5" aria-hidden />}
      submitLabel={submitting ? "Calculating..." : "Create Payroll Draft"}
      footerLeading={
        <span>
          {isTa
            ? "Tenant Admins view Regular, Executive, and Owner sub-batches."
            : "Non-admin roles view Regular Staff only; Executive and Owner stay private."}
        </span>
      }
    >
      <div className="space-y-6 p-5 sm:p-7">
        {isBmFallback ? (
          <ErpCallout tone="caution" className="p-3.5">
            Branch Manager fallback mode is active (no HR or Accountant in this branch). This draft
            covers regular non-manager staff only; Executive and Owner compensation stays isolated.
          </ErpCallout>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <ErpFormField htmlFor="payroll-period" label="Payroll Period (YYYY-MM)" required>
            <ErpInput
              id="payroll-period"
              type="month"
              required
              mono
              value={periodYm}
              onChange={(e) => setPeriodYm(e.target.value)}
            />
          </ErpFormField>

          <div>
            <p
              id="payroll-pph21-label"
              className="text-xs font-medium text-ink"
            >
              Default PPh 21 Mode
            </p>
            <ErpSegmentedControl
              ariaLabelledBy="payroll-pph21-label"
              options={PPH21_OPTIONS}
              value={pph21Mode}
              onChange={setPph21Mode}
              disabled={submitting}
            />
          </div>
        </div>

        <section className="space-y-4 border-t border-line pt-5">
          <h3 className="text-xs font-semibold text-ink">Calculation &amp; Scope Rules</h3>

          <div className="divide-y divide-line">
            <ErpSwitchField
              id="payroll-auto-bpjs"
              label="Auto-calculate BPJS Kesehatan & Ketenagakerjaan"
              description="Computes employee and employer statutory contributions automatically per employee profile."
              checked={autoBpjs}
              onCheckedChange={setAutoBpjs}
              disabled={submitting}
              className="pb-4"
            />

            <ErpSwitchField
              id="payroll-auto-shortage"
              label="Auto-deduct employee shortage claims"
              description="Applies PP 36/2021 deduction cap (≤ 50% of gross salary) and carries forward remaining balances."
              checked={autoShortage}
              onCheckedChange={setAutoShortage}
              disabled={submitting}
              className="py-4"
            />

            {!isBmFallback ? (
              <ErpSwitchField
                id="payroll-include-owner"
                label="Include Owner / Director sub-batch"
                description="Generates the isolated OWNER_PAYROLL sub-batch alongside Regular and Executive runs."
                checked={includeOwner}
                onCheckedChange={setIncludeOwner}
                disabled={submitting}
                className="pt-4"
              />
            ) : null}
          </div>
        </section>

        <section className="border-t border-line pt-5">
          <ErpFormField htmlFor="payroll-run-notes" label="Run Notes (Optional)">
            <ErpInput
              id="payroll-run-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Regular salary and December overtime"
            />
          </ErpFormField>
        </section>
      </div>
    </ErpSheetModal>
  );
}
