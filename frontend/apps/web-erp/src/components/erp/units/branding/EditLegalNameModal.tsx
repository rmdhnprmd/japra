"use client";

import { AlertTriangle, ShieldCheck } from "lucide-react";
import { ErpFormField, ErpInput, ErpPinInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { useEditLegalNameForm } from "@/components/erp/units/branding/useEditLegalNameForm";

interface EditLegalNameModalProps {
  currentLegalName: string;
  entityType: string;
  open: boolean;
  onClose: () => void;
  onExited: () => void;
  onBeforeSubmit: () => void;
  onSaved: (message: string) => Promise<void> | void;
}

export function EditLegalNameModal({
  currentLegalName,
  entityType,
  open,
  onClose,
  onExited,
  onBeforeSubmit,
  onSaved,
}: EditLegalNameModalProps) {
  const {
    isPending,
    legalName,
    setLegalName,
    reason,
    setReason,
    onlinePin,
    setOnlinePin,
    localError,
    handleSubmit,
  } = useEditLegalNameForm({
    initialLegalName: currentLegalName,
    onBeforeSubmit,
    onSaved,
    onClose,
  });

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      titleId="edit-legal-name-title"
      title={
        <span className="flex items-center gap-2">
          <ShieldCheck className="size-4 text-accent" aria-hidden />
          <span>Edit Legal Entity Name</span>
        </span>
      }
      subtitle={`Registered entity type (${entityType}) remains locked for SoD compliance.`}
      closeDisabled={isPending}
      panelClassName="w-full max-w-md"
      bodyClassName="px-5 py-5 sm:px-7 sm:py-6"
      errorMessage={localError}
      onSubmit={handleSubmit}
      submitting={isPending}
      submitVariant="cta"
      submitLabel={isPending ? "Saving..." : "Confirm Change"}
    >
      <div className="space-y-3 text-xs">
        <ErpCallout
          tone="warningSoft"
          size="sm"
          icon={<AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />}
        >
          <span>
            Updates official legal headers on Sales Invoices and Purchase Orders. Every change is
            recorded in the Activity Log.
          </span>
        </ErpCallout>

        <ErpFormField
          htmlFor="edit-legal-company-name"
          label="Legal Company Name"
          size="compact"
          labelTone="muted"
          required
        >
          <ErpInput
            id="edit-legal-company-name"
            type="text"
            required
            minLength={2}
            maxLength={200}
            value={legalName}
            onChange={(e) => setLegalName(e.target.value)}
            placeholder="PT Kopi Nusantara Sejahtera"
          />
        </ErpFormField>

        <ErpFormField
          htmlFor="edit-legal-reason"
          label="Reason (Optional)"
          size="compact"
          labelTone="muted"
        >
          <ErpInput
            id="edit-legal-reason"
            type="text"
            maxLength={250}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Correction for onboarding typo"
          />
        </ErpFormField>

        <ErpFormField
          htmlFor="edit-legal-online-pin"
          label="Tenant Admin Online PIN (6–8 digits)"
          size="compact"
          labelTone="muted"
          required
        >
          <ErpPinInput
            id="edit-legal-online-pin"
            required
            value={onlinePin}
            onValueChange={setOnlinePin}
            placeholder="Enter Online PIN"
          />
        </ErpFormField>
      </div>
    </ErpSheetModal>
  );
}
