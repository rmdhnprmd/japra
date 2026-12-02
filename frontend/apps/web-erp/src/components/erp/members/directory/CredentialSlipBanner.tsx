"use client";

import type { MemberCredentialSlipDto } from "@japra/api-contract";
import { Printer } from "lucide-react";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";

interface CredentialSlipBannerProps {
  slip: MemberCredentialSlipDto;
  onDismiss: () => void;
}

export function CredentialSlipBanner({ slip, onDismiss }: CredentialSlipBannerProps) {
  return (
    <ErpCallout
      tone="success"
      className="space-y-3 rounded-2xl border-positive/40 bg-tint-mint/50 p-5 text-xs text-ink"
    >
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
          <Printer className="size-4 text-positive" aria-hidden />
          <span>Credential Slip (Shown Once — Print or Save Now)</span>
        </h2>
        <ErpButton variant="ghost" size="sm" onClick={onDismiss} className="text-muted hover:text-ink">
          Close
        </ErpButton>
      </div>
      <dl className="grid gap-2 rounded-xl border border-line bg-bg/80 p-3.5 font-mono text-[11.5px] sm:grid-cols-2">
        <div>
          <dt className="text-muted">Workspace Slug</dt>
          <dd className="font-semibold text-ink">{slip.tenant_slug}</dd>
        </div>
        <div>
          <dt className="text-muted">Branch</dt>
          <dd className="text-ink">{slip.branch_name ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-muted">Staff ID / Username</dt>
          <dd className="font-semibold text-accent">{slip.staff_id}</dd>
        </div>
        <div>
          <dt className="text-muted">Initial Password</dt>
          <dd className="font-semibold text-ink">{slip.initial_password}</dd>
        </div>
        {slip.initial_pos_pin ? (
          <div>
            <dt className="text-muted">6-Digit POS PIN</dt>
            <dd className="font-semibold text-positive">{slip.initial_pos_pin}</dd>
          </div>
        ) : null}
      </dl>
    </ErpCallout>
  );
}
