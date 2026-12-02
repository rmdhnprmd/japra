"use client";

import type { MemberSummaryDto } from "@japra/api-contract";
import { Users } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  ErpButton,
  ErpCheckboxField,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpPinInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";

interface AssignDeputyFormProps {
  eligibleDeputies: MemberSummaryDto[];
  isPending: boolean;
  onAssign: (payload: {
    deputy_user_id: string;
    starts_at: string;
    ends_at: string;
    grant_payroll_final: boolean;
    grant_bank_settlement: boolean;
    online_pin: string;
  }) => Promise<boolean>;
}

export function AssignDeputyForm({
  eligibleDeputies,
  isPending,
  onAssign,
}: AssignDeputyFormProps) {
  const [deputyUserId, setDeputyUserId] = useState("");
  const [deputyStartsAt, setDeputyStartsAt] = useState(() =>
    new Date().toISOString().slice(0, 16),
  );
  const [deputyEndsAt, setDeputyEndsAt] = useState(() =>
    new Date(Date.now() + 7 * 86400 * 1000).toISOString().slice(0, 16),
  );
  const [grantPayrollFinal, setGrantPayrollFinal] = useState(false);
  const [grantBankSettlement, setGrantBankSettlement] = useState(false);
  const [deputyPin, setDeputyPin] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const ok = await onAssign({
      deputy_user_id: deputyUserId,
      starts_at: new Date(deputyStartsAt).toISOString(),
      ends_at: new Date(deputyEndsAt).toISOString(),
      grant_payroll_final: grantPayrollFinal,
      grant_bank_settlement: grantBankSettlement,
      online_pin: deputyPin,
    });
    if (ok) {
      setDeputyPin("");
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <ErpFormSectionCard
        icon={Users}
        title="Assign Temporary Deputy Approver"
        headerBorder={false}
        className="space-y-3"
      >
      <ErpFormField
        htmlFor="deputy-officer"
        label="Select Branch Officer"
        size="compact"
        labelTone="muted"
      >
        <ErpSelect
          id="deputy-officer"
          required
          value={deputyUserId}
          onChange={(e) => setDeputyUserId(e.target.value)}
        >
          <option value="">Select member...</option>
          {eligibleDeputies.map((m) => (
            <option key={m.id} value={m.id}>
              {m.full_name} — {m.branch?.name ?? "Branch"} ({m.roles.map((r) => r.name).join(", ")})
            </option>
          ))}
        </ErpSelect>
      </ErpFormField>
      <div className="grid gap-3 sm:grid-cols-2">
        <ErpFormField htmlFor="deputy-starts-at" label="Starts At" size="compact" labelTone="muted">
          <ErpInput
            id="deputy-starts-at"
            type="datetime-local"
            required
            value={deputyStartsAt}
            onChange={(e) => setDeputyStartsAt(e.target.value)}
          />
        </ErpFormField>
        <ErpFormField htmlFor="deputy-ends-at" label="Ends At" size="compact" labelTone="muted">
          <ErpInput
            id="deputy-ends-at"
            type="datetime-local"
            required
            value={deputyEndsAt}
            onChange={(e) => setDeputyEndsAt(e.target.value)}
          />
        </ErpFormField>
      </div>
      <div className="space-y-2 rounded-xl border border-line bg-bg/60 p-3 text-xs">
        <ErpCheckboxField
          alignTop
          checked={grantPayrollFinal}
          onChange={(e) => setGrantPayrollFinal(e.target.checked)}
          labelClassName="cursor-pointer text-muted"
          label={
            <>
              <strong className="text-ink">Grant Payroll Final Approval</strong> (locked by default;
              deputy and executive salaries stay hidden).
            </>
          }
        />
        <ErpCheckboxField
          alignTop
          checked={grantBankSettlement}
          onChange={(e) => setGrantBankSettlement(e.target.checked)}
          labelClassName="cursor-pointer text-muted"
          label={
            <>
              <strong className="text-ink">
                Grant Bank Settlement &amp; Payroll Disbursement Authority
              </strong>
              .
            </>
          }
        />
      </div>
      <ErpFormField
        htmlFor="deputy-online-pin"
        label="Confirm Tenant Admin Online PIN"
        size="compact"
        labelTone="muted"
      >
        <ErpPinInput
          id="deputy-online-pin"
          required
          value={deputyPin}
          onValueChange={setDeputyPin}
          placeholder="6-digit PIN"
        />
      </ErpFormField>
      <ErpButton
        type="submit"
        variant="cta"
        disabled={isPending || !deputyUserId || deputyPin.length < 6}
        className="min-h-9"
      >
        <span>Assign Deputy Approver</span>
      </ErpButton>
      </ErpFormSectionCard>
    </form>
  );
}
