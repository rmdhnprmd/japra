"use client";

import { PenLine } from "lucide-react";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { deleteProfileSignature, updateProfileSignature } from "@/lib/workspace/workspaceClient";
import { ActiveSignaturePreview } from "./ActiveSignaturePreview";
import { SignatureDrawPad } from "./SignatureDrawPad";
import { useSignaturePad } from "./useSignaturePad";

interface DigitalSignatureCardProps {
  currentSignatureUrl: string | null | undefined;
  updatedAt: string | null | undefined;
  roles: string[];
  isDeputy?: boolean;
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSuccess: (message: string) => Promise<void> | void;
}

export function DigitalSignatureCard({
  currentSignatureUrl,
  updatedAt,
  roles,
  isDeputy = false,
  onBeforeSubmit,
  onError,
  onSuccess,
}: DigitalSignatureCardProps) {
  const { submitting: isPending, runMutation } = useErpMutation(undefined, {
    onBefore: onBeforeSubmit,
  });
  const pad = useSignaturePad({
    onBeforeFileSelect: onBeforeSubmit,
    onValidationError: (message) => onError(null, message),
  });

  async function handleSaveSignature() {
    onBeforeSubmit();

    const payloadDataUrl = pad.extractPayloadDataUrl();
    if (!payloadDataUrl) {
      onError(null, "Draw your signature on the canvas or upload an image first.");
      return;
    }

    await runMutation(() => updateProfileSignature(payloadDataUrl), {
      errorFallback: "Failed to save digital signature.",
      onError: (res) => onError(res.data, "Failed to save digital signature."),
      onSuccess: async () => {
        pad.clearDraft();
        await onSuccess(
          "Saved digital signature. It attaches automatically to your documents and approvals.",
        );
      },
    });
  }

  async function handleRemoveSignature() {
    await runMutation(() => deleteProfileSignature(), {
      errorFallback: "Failed to delete digital signature.",
      onError: (res) => onError(res.data, "Failed to delete digital signature."),
      onSuccess: async () => {
        pad.clearDraft();
        await onSuccess("Deleted digital signature from your profile.");
      },
    });
  }

  const roleBadges = isDeputy ? [...roles, "DEPUTY_APPROVER"] : roles;

  return (
    <div id="signature" className="lg:col-span-2">
      <ErpFormSectionCard
        icon={PenLine}
        title="Digital Signature (Document & Approval Authorization)"
        description="For document creators and approvers. Your saved signature attaches automatically to Purchase Orders, Sales Quotations, Sales Orders, and Approvals."
        className="space-y-4"
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            {roleBadges.map((roleCode) => (
              <ErpStatusBadge key={roleCode} tone="neutral" className="font-normal">
                {roleCode}
              </ErpStatusBadge>
            ))}
          </div>
        }
      >
        <div className="grid gap-5 lg:grid-cols-12">
          <SignatureDrawPad
            canvasRef={pad.canvasRef}
            fileInputRef={pad.fileInputRef}
            hasCanvasStrokes={pad.hasCanvasStrokes}
            uploadedDataUrl={pad.uploadedDataUrl}
            hasDraftReady={pad.hasDraftReady}
            hasCurrentSignature={Boolean(currentSignatureUrl)}
            isPending={isPending}
            onPointerDown={pad.handlePointerDown}
            onPointerMove={pad.handlePointerMove}
            onPointerUp={pad.handlePointerUp}
            onFileSelect={pad.handleFileSelect}
            onClear={pad.clearDraft}
            onSave={handleSaveSignature}
            onDelete={handleRemoveSignature}
          />

          <ActiveSignaturePreview
            currentSignatureUrl={currentSignatureUrl}
            updatedAt={updatedAt}
          />
        </div>
      </ErpFormSectionCard>
    </div>
  );
}
