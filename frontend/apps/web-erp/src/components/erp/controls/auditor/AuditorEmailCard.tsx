"use client";

import type { ControlsOverviewDto } from "@japra/api-contract";
import { MailCheck } from "lucide-react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpPinInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { AuditorStatusBox } from "./AuditorStatusBox";
import { AuditorVerifyCodeForm } from "./AuditorVerifyCodeForm";
import { useAuditorEmailForm } from "./useAuditorEmailForm";

interface AuditorEmailCardProps {
  tenant: ControlsOverviewDto["tenant"];
  onBeforeAction: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSuccess: (message: string) => Promise<void> | void;
}

function getAuditorStatusTone(status: ControlsOverviewDto["tenant"]["auditor_email_status"]) {
  if (status === "VERIFIED") return "mint";
  if (status === "ROTATION_PENDING") return "peach";
  return "surface";
}

export function AuditorEmailCard({
  tenant,
  onBeforeAction,
  onError,
  onSuccess,
}: AuditorEmailCardProps) {
  const {
    isPending,
    auditorInput,
    setAuditorInput,
    auditorPin,
    setAuditorPin,
    devCodeHint,
    showPinField,
    showVerifyForm,
    handleSubmit,
    handleVerify,
    handleCancelRotation,
  } = useAuditorEmailForm({
    tenant,
    onBeforeAction,
    onError,
    onSuccess,
  });

  return (
    <ErpFormSectionCard
      icon={MailCheck}
      iconClassName="text-accent"
      title="Secondary Oversight / Auditor Email"
      description="Must differ from the Tenant Admin email. Receives high-priority alerts for loosened limits, overrides, and period reopens. Rotating a verified address requires a 72-hour security delay."
      headerBorder={false}
      className="space-y-4"
      actions={
        <ErpStatusBadge
          tone={getAuditorStatusTone(tenant.auditor_email_status)}
          className="px-2.5 py-1 text-[10.5px]"
        >
          {tenant.auditor_email_status}
        </ErpStatusBadge>
      }
    >

      <AuditorStatusBox
        tenant={tenant}
        isPending={isPending}
        onCancelRotation={handleCancelRotation}
      />

      <form onSubmit={handleSubmit} className="space-y-3">
        <ErpFormField
          htmlFor="auditor-email-input"
          label={
            tenant.auditor_email_status === "VERIFIED"
              ? "Rotate Auditor Email (72-Hour Delay)"
              : "Independent Auditor Email"
          }
          size="compact"
        >
          <ErpInput
            id="auditor-email-input"
            type="email"
            required
            value={auditorInput}
            onChange={(e) => setAuditorInput(e.target.value)}
            placeholder="auditor@external-firm.com"
          />
        </ErpFormField>

        {showPinField ? (
          <ErpFormField
            htmlFor="auditor-email-pin"
            label="Tenant Admin Online PIN (6–8 digits, required for rotation)"
            size="compact"
          >
            <ErpPinInput
              id="auditor-email-pin"
              value={auditorPin}
              onValueChange={setAuditorPin}
              placeholder="••••••"
            />
          </ErpFormField>
        ) : null}

        <ErpButton type="submit" disabled={isPending} className="min-h-9 px-3.5">
          {tenant.auditor_email_status === "VERIFIED"
            ? "Request Rotation (72 Hours)"
            : "Register & Send Verification Code"}
        </ErpButton>
      </form>

      {showVerifyForm ? (
        <AuditorVerifyCodeForm
          isPending={isPending}
          devCodeHint={devCodeHint}
          onVerify={handleVerify}
        />
      ) : null}
    </ErpFormSectionCard>
  );
}
