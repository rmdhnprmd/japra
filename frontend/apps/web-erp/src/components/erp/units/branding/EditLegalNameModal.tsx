"use client";

import { AlertTriangle, ShieldCheck } from "lucide-react";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpFormField, ErpInput, ErpPinInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpModalError,
  ErpModalFooter,
  ErpModalFrame,
} from "@/components/erp/shared/overlays/ErpModalFrame";
import { ErpModal } from "@/components/erp/shared/overlays/ErpOverlay";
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
    <ErpModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      ariaLabelledBy="edit-legal-name-title"
      panelClassName="w-full max-w-md"
    >
      <ErpModalFrame
        titleId="edit-legal-name-title"
        title={
          <span className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-accent" aria-hidden />
            <span>Edit Legal Entity Name</span>
          </span>
        }
        subtitle={`Registered entity type (${entityType}) remains locked for SoD compliance.`}
        onClose={onClose}
        closeDisabled={isPending}
        closeIconOnly
        scrollable={false}
      >
        <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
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

          <ErpModalError message={localError} />

          <ErpModalFooter
            onCancel={onClose}
            submitting={isPending}
            submitTone="cta"
            submitLabel={isPending ? "Saving..." : "Confirm Change"}
          />
        </form>
      </ErpModalFrame>
    </ErpModal>
  );
}
