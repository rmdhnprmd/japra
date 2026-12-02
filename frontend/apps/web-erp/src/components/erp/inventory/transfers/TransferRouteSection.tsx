"use client";

import { Building2 } from "lucide-react";
import { ErpBranchScopeField } from "@/components/erp/shared/forms/ErpBranchScopeField";
import {
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import type { ActiveModuleBranch, EffectiveBranchInfo } from "@/components/erp/shared/utils/moduleBranchScope";
import type { TransferDestinationOption, TransferScope } from "./useCreateTransferForm";

interface TransferRouteSectionProps {
  isAllBranchesScope: boolean;
  activeBranches: ActiveModuleBranch[];
  effectiveOriginBranchId: string;
  originBranch: EffectiveBranchInfo | null;
  onOriginChange: (branchId: string) => void;
  branchOptions: TransferDestinationOption[];
  destBranchId: string;
  onDestinationChange: (branchId: string) => void;
  scope: TransferScope;
  onScopeChange: (scope: TransferScope) => void;
  isCrossUnit: boolean;
  bapKey: string;
  onBapKeyChange: (value: string) => void;
  notes: string;
  onNotesChange: (value: string) => void;
}

export function TransferRouteSection({
  isAllBranchesScope,
  activeBranches,
  effectiveOriginBranchId,
  originBranch,
  onOriginChange,
  branchOptions,
  destBranchId,
  onDestinationChange,
  scope,
  onScopeChange,
  isCrossUnit,
  bapKey,
  onBapKeyChange,
  notes,
  onNotesChange,
}: TransferRouteSectionProps) {
  return (
    <ErpFormSectionCard
      icon={Building2}
      title="Route & Transfer Scope"
      description="Choose the origin branch, destination branch, transfer scope, and shipping notes."
    >
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <ErpBranchScopeField
          id="create-trf-origin"
          name="origin_branch_id"
          label="Origin Branch *"
          placeholder="Select origin branch..."
          isAllBranchesScope={isAllBranchesScope}
          effectiveBranchId={effectiveOriginBranchId}
          effectiveBranch={originBranch}
          activeBranches={activeBranches}
          onChange={onOriginChange}
          showUnitName
        />

        <ErpFormField
          htmlFor="create-trf-dest"
          label="Destination Branch"
          required
          hint={
            branchOptions.length === 0 ? (
              <span className="text-warning-ink">
                No other active branches are available as transfer destinations.
              </span>
            ) : undefined
          }
        >
          <ErpSelect
            id="create-trf-dest"
            name="destination_branch_id"
            required
            value={destBranchId}
            onChange={(e) => onDestinationChange(e.target.value)}
          >
            <option value="">Select destination branch...</option>
            {branchOptions.map((b) => (
              <option key={b.id} value={b.id}>
                {b.unitName} &gt; {b.name} ({b.code})
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        <ErpFormField
          htmlFor="create-trf-scope"
          label="Transfer Scope"
          required
          hint={
            isCrossUnit && scope === "INTERNAL_UNIT" ? (
              <span className="text-warning-ink">
                The destination branch belongs to a different business unit — use Inter-Unit
                Requisition or Emergency Relocation.
              </span>
            ) : undefined
          }
        >
          <ErpSelect
            id="create-trf-scope"
            name="transfer_scope"
            value={scope}
            onChange={(e) => onScopeChange(e.target.value as TransferScope)}
          >
            <option value="INTERNAL_UNIT">Internal Unit Transfer</option>
            <option value="INTER_UNIT_REQUISITION">Inter-Unit Requisition (Business+)</option>
            <option value="EMERGENCY_RELOCATION">Emergency Relocation (+ BAP)</option>
          </ErpSelect>
        </ErpFormField>

        {scope === "EMERGENCY_RELOCATION" ? (
          <ErpFormField htmlFor="create-trf-bap" label="BAP Attachment Key" required>
            <ErpInput
              id="create-trf-bap"
              name="bap_attachment_key"
              autoComplete="off"
              required
              mono
              maxLength={255}
              placeholder="e.g., BAP-2026-001"
              value={bapKey}
              onChange={(e) => onBapKeyChange(e.target.value)}
            />
          </ErpFormField>
        ) : null}

        <ErpFormField
          htmlFor="create-trf-notes"
          label="Transfer Notes (Optional)"
          className="sm:col-span-2"
        >
          <ErpTextarea
            id="create-trf-notes"
            name="notes"
            autoComplete="off"
            rows={2}
            maxLength={500}
            placeholder="e.g., Weekend stock replenishment for the destination branch."
            value={notes}
            onChange={(e) => onNotesChange(e.target.value)}
          />
        </ErpFormField>
      </div>
    </ErpFormSectionCard>
  );
}
