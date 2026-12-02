"use client";

import type { BranchSummaryDto } from "@japra/api-contract";
import { MapPin } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  ErpModalError,
  ErpModalFooter,
  ErpModalFrame,
} from "@/components/erp/shared/overlays/ErpModalFrame";
import { ErpModal } from "@/components/erp/shared/overlays/ErpOverlay";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import { isStructuredBlockPayload, updateBranch } from "@/lib/workspace/workspaceClient";
import {
  BranchAddressField,
  BranchNameField,
  BranchPhoneField,
  BranchTaxSchemeField,
  BranchTimezoneField,
} from "./BranchFormFields";

interface EditBranchModalProps {
  branch: BranchSummaryDto;
  open: boolean;
  onClose: () => void;
  onExited: () => void;
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSaved: (message: string) => Promise<void> | void;
}

export function EditBranchModal({
  branch,
  open,
  onClose,
  onExited,
  onBeforeSubmit,
  onError,
  onSaved,
}: EditBranchModalProps) {
  const {
    submitting: isPending,
    errorMessage: localError,
    setErrorMessage: setLocalError,
    runMutation,
  } = useErpMutation(undefined, { errorTarget: "local", onBefore: onBeforeSubmit });
  const [name, setName] = useState(branch.name);
  const [address, setAddress] = useState(branch.address ?? "");
  const [phoneNumber, setPhoneNumber] = useState(branch.phone_number ?? "");
  const [timezone, setTimezone] = useState(branch.timezone);
  const [taxScheme, setTaxScheme] = useState(branch.tax_scheme);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setLocalError("Branch name is required.");
      return;
    }
    await runMutation(
      () =>
        updateBranch(branch.id, {
          name: trimmedName,
          address: address.trim() || null,
          phone_number: phoneNumber.trim() || null,
          timezone,
          tax_scheme: taxScheme,
        }),
      {
        errorFallback: "Failed to update branch.",
        onError: (res) => {
          if (isStructuredBlockPayload(res.data)) {
            onError(res.data, "Failed to update branch.");
            onClose();
          }
        },
        onSuccess: async () => {
          await onSaved(`Updated branch ${branch.code} (${trimmedName}).`);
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
      ariaLabelledBy="edit-branch-title"
      panelClassName="w-full max-w-lg"
    >
      <ErpModalFrame
        eyebrow={`${branch.code} · ${formatEnumLabel(branch.status)}`}
        titleId="edit-branch-title"
        title={
          <span className="flex items-center gap-2">
            <MapPin className="size-4 text-accent" aria-hidden />
            <span>Edit Branch Details</span>
          </span>
        }
        onClose={onClose}
        closeDisabled={isPending}
        closeIconOnly
      >
        <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
          <BranchNameField id="edit-branch-name" value={name} onChange={setName} />

          <BranchAddressField
            id="edit-branch-address"
            value={address}
            onChange={setAddress}
            multiline
          />

          <div className="grid gap-3 sm:grid-cols-3">
            <BranchPhoneField
              id="edit-branch-phone"
              value={phoneNumber}
              onChange={setPhoneNumber}
            />

            <BranchTimezoneField id="edit-branch-tz" value={timezone} onChange={setTimezone} />

            <BranchTaxSchemeField id="edit-branch-tax" value={taxScheme} onChange={setTaxScheme} />
          </div>

          <ErpModalError message={localError} />

          <ErpModalFooter
            onCancel={onClose}
            submitting={isPending}
            submitTone="cta"
            submitLabel={isPending ? "Saving..." : "Save Branch"}
          />
        </form>
      </ErpModalFrame>
    </ErpModal>
  );
}
