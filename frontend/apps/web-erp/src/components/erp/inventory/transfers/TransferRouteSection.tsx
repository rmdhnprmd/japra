"use client";

import { ArrowRight } from "lucide-react";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpBranchScopeField } from "@/components/erp/shared/forms/ErpBranchScopeField";
import {
  ErpFormField,
  ErpInput,
  ErpSegmentedControl,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import type {
  ActiveModuleBranch,
  EffectiveBranchInfo,
} from "@/components/erp/shared/utils/moduleBranchScope";
import {
  TRANSFER_SCOPE_OPTIONS,
  type TransferDestinationOption,
  type TransferScope,
} from "./useCreateTransferForm";

interface TransferRouteSectionProps {
  isAllBranchesScope: boolean;
  activeBranches: ActiveModuleBranch[];
  effectiveOriginBranchId: string;
  originBranch: EffectiveBranchInfo | null;
  onOriginChange: (branchId: string) => void;
  branchOptions: TransferDestinationOption[];
  destBranchId: string;
  selectedDestination: TransferDestinationOption | null;
  onDestinationChange: (branchId: string) => void;
  scope: TransferScope;
  onScopeChange: (scope: TransferScope) => void;
  isCrossUnit: boolean;
  bapKey: string;
  onBapKeyChange: (value: string) => void;
  disabled?: boolean;
}

const SCOPE_DESCRIPTIONS: Record<TransferScope, string> = {
  INTERNAL_UNIT:
    "Starts as Draft inside the same business unit and can be dispatched immediately.",
  INTER_UNIT_REQUISITION:
    "Routes through the Approval Inbox before stock dispatch across business units.",
  EMERGENCY_RELOCATION:
    "Urgent cross-unit or exceptional transfer backed by an attached BAP reference key.",
};

export function TransferRouteSection({
  isAllBranchesScope,
  activeBranches,
  effectiveOriginBranchId,
  originBranch,
  onOriginChange,
  branchOptions,
  destBranchId,
  selectedDestination,
  onDestinationChange,
  scope,
  onScopeChange,
  isCrossUnit,
  bapKey,
  onBapKeyChange,
  disabled = false,
}: TransferRouteSectionProps) {
  return (
    <ErpSplitFormSection
      title="Route & Transfer Scope"
      description="Choose the origin and destination branches, transfer scope, and emergency reference if applicable."
    >
      <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
        <ErpBranchScopeField
          variant="sheet"
          id="create-trf-origin"
          name="origin_branch_id"
          label="Origin Branch"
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
            noMargin
            disabled={disabled}
            value={destBranchId}
            onChange={(e) => onDestinationChange(e.target.value)}
            className={ERP_SPLIT_INPUT_CLASS}
          >
            <option value="">Select destination branch...</option>
            {branchOptions.map((b) => (
              <option key={b.id} value={b.id}>
                {b.unitName} &gt; {b.name} ({b.code})
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        {originBranch && selectedDestination ? (
          <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 border-y border-line/70 bg-bg/35 px-4 py-2.5 text-xs">
            <div className="flex min-w-0 flex-wrap items-center gap-2 text-ink">
              <span className="font-medium truncate">
                {originBranch.name}
                {originBranch.code ? (
                  <span className="ml-1.5 font-mono text-[11px] text-muted">
                    ({originBranch.code})
                  </span>
                ) : null}
              </span>
              <ArrowRight className="size-3.5 shrink-0 text-muted" aria-hidden />
              <span className="font-medium truncate">
                {selectedDestination.name}
                <span className="ml-1.5 font-mono text-[11px] text-muted">
                  ({selectedDestination.code})
                </span>
              </span>
            </div>

            <ErpStatusBadge
              tone={isCrossUnit ? "warning" : "mint"}
              mono={false}
              className="px-2.5 py-0.5 text-[11px] font-medium"
            >
              {isCrossUnit ? "Cross-Unit" : "Same Unit"}
            </ErpStatusBadge>
          </div>
        ) : null}

        <ErpFormField
          htmlFor="create-trf-scope"
          label="Transfer Scope"
          required
          className="sm:col-span-2"
          hint={
            isCrossUnit && scope === "INTERNAL_UNIT" ? (
              <span className="text-warning-ink">
                The destination branch belongs to a different business unit — use Inter-Unit
                or Emergency (+ BAP).
              </span>
            ) : (
              SCOPE_DESCRIPTIONS[scope]
            )
          }
        >
          <ErpSegmentedControl
            id="create-trf-scope"
            ariaLabel="Transfer Scope"
            options={TRANSFER_SCOPE_OPTIONS}
            value={scope}
            onChange={onScopeChange}
            disabled={disabled}
          />
        </ErpFormField>

        {scope === "EMERGENCY_RELOCATION" ? (
          <ErpFormField
            htmlFor="create-trf-bap"
            label="BAP Attachment Key"
            required
            className="sm:col-span-2"
          >
            <ErpInput
              id="create-trf-bap"
              name="bap_attachment_key"
              autoComplete="off"
              required
              noMargin
              mono
              disabled={disabled}
              maxLength={255}
              placeholder="e.g., BAP-2026-001"
              value={bapKey}
              onChange={(e) => onBapKeyChange(e.target.value)}
              className={ERP_SPLIT_INPUT_CLASS}
            />
          </ErpFormField>
        ) : null}
      </div>
    </ErpSplitFormSection>
  );
}
