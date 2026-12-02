"use client";

import type { BusinessUnitSummaryDto } from "@japra/api-contract";
import { Building } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ErpFormField, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpModalError,
  ErpModalFooter,
  ErpModalFrame,
} from "@/components/erp/shared/overlays/ErpModalFrame";
import { ErpModal } from "@/components/erp/shared/overlays/ErpOverlay";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { BrandLogoField } from "@/components/erp/units/BrandLogoField";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import { isStructuredBlockPayload, updateBusinessUnit } from "@/lib/workspace/workspaceClient";

interface EditBusinessUnitModalProps {
  unit: BusinessUnitSummaryDto;
  open: boolean;
  onClose: () => void;
  onExited: () => void;
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSaved: (message: string) => Promise<void> | void;
}

export function EditBusinessUnitModal({
  unit,
  open,
  onClose,
  onExited,
  onBeforeSubmit,
  onError,
  onSaved,
}: EditBusinessUnitModalProps) {
  const {
    submitting: isPending,
    errorMessage: localError,
    setErrorMessage: setLocalError,
    runMutation,
  } = useErpMutation(undefined, { errorTarget: "local", onBefore: onBeforeSubmit });
  const [name, setName] = useState(unit.name);
  const [brandName, setBrandName] = useState(unit.brand_name ?? "");
  const [draftLogo, setDraftLogo] = useState<string | null | undefined>(undefined);

  const previewLogo = draftLogo !== undefined ? draftLogo : (unit.logo_data_url ?? null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setLocalError("Business unit name is required.");
      return;
    }
    await runMutation(
      () =>
        updateBusinessUnit(unit.id, {
          name: trimmedName,
          brand_name: brandName.trim() || null,
          ...(draftLogo !== undefined ? { logo_data_url: draftLogo } : {}),
        }),
      {
        errorFallback: "Failed to update business unit.",
        onError: (res) => {
          if (isStructuredBlockPayload(res.data)) {
            onError(res.data, "Failed to update business unit.");
            onClose();
          }
        },
        onSuccess: async () => {
          await onSaved(`Updated business unit ${trimmedName}.`);
          onClose();
        },
      },
    );
  }

  return (
    <ErpModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      ariaLabelledBy="edit-business-unit-title"
      panelClassName="w-full max-w-lg"
    >
      <ErpModalFrame
        titleId="edit-business-unit-title"
        title={
          <span className="flex items-center gap-2">
            <Building className="size-4 text-accent" aria-hidden />
            <span>Edit Business Unit &amp; Brand</span>
          </span>
        }
        subtitle={`${formatEnumLabel(unit.unit_type)} · ${formatEnumLabel(unit.status)}`}
        onClose={onClose}
        closeDisabled={isPending}
        closeIconOnly
      >
        <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
          <ErpFormField htmlFor="edit-bu-name" label="Unit Name" size="compact" labelTone="muted" required>
            <ErpInput
              id="edit-bu-name"
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </ErpFormField>

          <ErpFormField
            htmlFor="edit-bu-brand-name"
            label="Brand Display Name (Optional Override)"
            size="compact"
            labelTone="muted"
          >
            <ErpInput
              id="edit-bu-brand-name"
              type="text"
              maxLength={120}
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              placeholder="Defaults to company display name"
            />
          </ErpFormField>

          <div className="space-y-2 rounded-xl border border-line bg-bg/60 p-3">
            <p className="text-[11px] font-medium text-muted">Unit Brand Logo Override</p>
            <BrandLogoField
              inputId="unit-logo-upload"
              previewLogo={previewLogo}
              alt={`${brandName || name} logo`}
              emptyLabel="Uses company logo"
              removeLabel="Reset to Default"
              disabled={isPending}
              onSelectLogo={(url) => {
                setLocalError(null);
                setDraftLogo(url);
              }}
              onRemoveLogo={() => setDraftLogo(null)}
              onError={setLocalError}
            />
          </div>

          <ErpModalError message={localError} />

          <ErpModalFooter
            onCancel={onClose}
            submitting={isPending}
            submitTone="cta"
            submitLabel={isPending ? "Saving..." : "Save Unit"}
          />
        </form>
      </ErpModalFrame>
    </ErpModal>
  );
}
