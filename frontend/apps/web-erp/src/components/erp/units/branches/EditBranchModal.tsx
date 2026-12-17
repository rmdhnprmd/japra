"use client";

import type { BranchSummaryDto } from "@japra/api-contract";
import { Check } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  ErpSplitFormCanvas,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import {
  ErpLockedCodeBadge,
  ErpModalDirtyStatus,
  ErpSheetModal,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import { isStructuredBlockPayload, updateBranch } from "@/lib/workspace/workspaceClient";
import {
  BranchAddonModulesField,
  BranchAddressField,
  BranchNameField,
  BranchPhoneField,
  BranchTaxSchemeField,
  BranchTimezoneField,
} from "./BranchFormFields";
import { mergeBranchModules, splitBranchModules } from "./branchOptions";

interface EditBranchModalProps {
  branch: BranchSummaryDto;
  allowedAddons?: readonly string[];
  open: boolean;
  onClose: () => void;
  onExited: () => void;
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSaved: (message: string) => Promise<void> | void;
}

export function EditBranchModal({
  branch,
  allowedAddons,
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
  const { coreModules: preservedCoreModules, addonModules: initialAddons } =
    splitBranchModules(branch.active_modules);
  const [name, setName] = useState(branch.name);
  const [address, setAddress] = useState(branch.address ?? "");
  const [phoneNumber, setPhoneNumber] = useState(branch.phone_number ?? "");
  const [timezone, setTimezone] = useState(branch.timezone);
  const [taxScheme, setTaxScheme] = useState(branch.tax_scheme);
  const [selectedAddons, setSelectedAddons] = useState<string[]>(initialAddons);

  const trimmedName = name.trim();
  const trimmedAddress = address.trim();
  const trimmedPhone = phoneNumber.trim();
  const canSubmit = trimmedName.length > 0;
  const sortedInitialAddons = [...initialAddons].sort().join("|");
  const sortedSelectedAddons = [...selectedAddons].sort().join("|");
  const addonsDirty = sortedSelectedAddons !== sortedInitialAddons;
  const isDirty =
    trimmedName !== branch.name.trim() ||
    trimmedAddress !== (branch.address ?? "").trim() ||
    trimmedPhone !== (branch.phone_number ?? "").trim() ||
    timezone !== branch.timezone ||
    taxScheme !== branch.tax_scheme ||
    addonsDirty;

  function handleToggleAddon(code: string) {
    const normalized = code.toUpperCase();
    setSelectedAddons((prev) =>
      prev.includes(normalized)
        ? prev.filter((item) => item !== normalized)
        : [...prev, normalized],
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!trimmedName) {
      setLocalError("Branch name is required.");
      return;
    }
    await runMutation(
      () =>
        updateBranch(branch.id, {
          name: trimmedName,
          address: trimmedAddress || null,
          phone_number: trimmedPhone || null,
          timezone,
          tax_scheme: taxScheme,
          active_modules: mergeBranchModules(preservedCoreModules, selectedAddons),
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
    <ErpSheetModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      title="Edit Branch Details"
      titleId="edit-branch-title"
      titleBadge={
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <ErpLockedCodeBadge
            code={branch.code}
            title="Branch code is assigned upon creation"
          />
          <ErpStatusBadge
            tone={resolveErpStatusTone(branch.status)}
            mono={false}
            className={`px-2 text-[10.5px] font-medium ${
              branch.status !== "ACTIVE" ? "text-muted" : ""
            }`}
          >
            {formatEnumLabel(branch.status)}
          </ErpStatusBadge>
        </span>
      }
      subtitle="Update branch identity, delivery address for purchasing & documents, and regional defaults."
      panelClassName="w-full max-w-2xl"
      errorMessage={localError}
      onSubmit={handleSubmit}
      submitting={isPending}
      submitDisabled={!canSubmit || !isDirty}
      submitLabel={isPending ? "Saving..." : "Save Changes"}
      submitIcon={<Check className="size-3.5" aria-hidden />}
      footerLeading={
        <ErpModalDirtyStatus
          canSubmit={canSubmit}
          isDirty={isDirty}
          incompleteLabel="Branch name is required"
          dirtyLabel="Unsaved branch changes"
          cleanLabel="No unsaved changes"
        />
      }
    >
      <ErpSplitFormCanvas className="px-5 py-6 sm:px-7 sm:py-6 lg:px-7 lg:py-6">
        <ErpSplitFormSection
          title="Branch Identity & Delivery Address"
          description="Displayed on Purchase Orders, Sales documents, and POS receipts for this branch."
          className="py-5 first:pt-0 last:pb-0"
        >
          <div className="space-y-3.5">
            <div className="grid gap-3.5 sm:grid-cols-2">
              <BranchNameField id="edit-branch-name" value={name} onChange={setName} />
              <BranchPhoneField
                id="edit-branch-phone"
                value={phoneNumber}
                onChange={setPhoneNumber}
              />
            </div>

            <BranchAddressField
              id="edit-branch-address"
              value={address}
              onChange={setAddress}
              multiline
            />
          </div>
        </ErpSplitFormSection>

        <ErpSplitFormSection
          title="Regional & Tax Defaults"
          description="Controls local document timestamps and default tax calculation."
          className="py-5 first:pt-0 last:pb-0"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <BranchTimezoneField id="edit-branch-tz" value={timezone} onChange={setTimezone} />
            <BranchTaxSchemeField id="edit-branch-tax" value={taxScheme} onChange={setTaxScheme} />
          </div>
        </ErpSplitFormSection>

        <ErpSplitFormSection
          title="Active Add-on Modules"
          description="Choose which add-on modules appear in the sidebar for this branch. Core operational modules stay enabled automatically."
          className="py-5 first:pt-0 last:pb-0"
        >
          <BranchAddonModulesField
            idPrefix="edit-branch-addon"
            selectedAddons={selectedAddons}
            allowedAddons={allowedAddons}
            onToggle={handleToggleAddon}
            disabled={isPending}
          />
        </ErpSplitFormSection>
      </ErpSplitFormCanvas>
    </ErpSheetModal>
  );
}
