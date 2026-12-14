"use client";

import type { MemberCredentialSlipDto, RoleSummaryDto } from "@japra/api-contract";
import {
  ErpButton,
  ErpCheckboxField,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { MemberBranchSelect } from "../shared/MemberBranchSelect";
import { MemberRolePicker } from "../shared/MemberRolePicker";
import { MemberCredentialFields } from "./MemberCredentialFields";
import { MemberSodEvaluationBanner } from "./MemberSodEvaluationBanner";
import type { ActiveBranchOption } from "../types";
import { useAddMemberForm } from "./useAddMemberForm";

interface AddMemberFormProps {
  branches: ActiveBranchOption[];
  roles: RoleSummaryDto[];
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onCreated: (slip: MemberCredentialSlipDto | null) => Promise<void> | void;
}

export function AddMemberForm({
  branches,
  roles,
  onBeforeSubmit,
  onError,
  onCreated,
}: AddMemberFormProps) {
  const form = useAddMemberForm({ branches, onBeforeSubmit, onError, onCreated });

  return (
    <form onSubmit={form.handleSubmit}>
      <ErpFormSectionCard
        title="Register Member (5 Steps)"
        headerBorder={false}
        className="space-y-4 border-accent/50"
      >

      {/* Step 1 */}
      <div className="grid gap-3 sm:grid-cols-3">
        <ErpFormField
          htmlFor="add-member-full-name"
          label="1. Full Name"
          size="compact"
          labelTone="muted"
        >
          <ErpInput
            id="add-member-full-name"
            type="text"
            required
            value={form.fullName}
            onChange={(e) => form.setFullName(e.target.value)}
            placeholder="Budi Santoso"
          />
        </ErpFormField>
        <ErpFormField
          htmlFor="add-member-branch"
          label="1. Branch Assignment (1 Account = 1 Branch)"
          size="compact"
          labelTone="muted"
        >
          <MemberBranchSelect
            id="add-member-branch"
            branches={branches}
            value={form.effectiveBranchId}
            onChange={form.setBranchId}
          />
        </ErpFormField>
        <ErpFormField
          htmlFor="add-member-phone"
          label="1. Phone / WhatsApp (Optional)"
          size="compact"
          labelTone="muted"
        >
          <ErpInput
            id="add-member-phone"
            type="tel"
            maxLength={40}
            mono
            value={form.phoneNumber}
            onChange={(e) => form.setPhoneNumber(e.target.value)}
            placeholder="0812-3456-7890"
          />
        </ErpFormField>
      </div>

      {/* Step 2: Role selection */}
      <MemberRolePicker
        roles={roles}
        selectedRoleIds={form.selectedRoleIds}
        onToggle={form.toggleRoleSelection}
        label="2. Select Roles (Built-in / Custom)"
      >
        <ErpCheckboxField
          checked={form.hasExportPerm}
          onChange={(e) => form.setHasExportPerm(e.target.checked)}
          label="Grant Export Permission (branch CSV/PDF reports)"
          labelClassName="mt-2.5 text-muted"
        />
      </MemberRolePicker>

      {/* Step 3: Live SoD evaluation */}
      {form.activeEvaluation ? (
        <MemberSodEvaluationBanner evaluation={form.activeEvaluation} />
      ) : null}

      {/* Step 4: Credential method */}
      <MemberCredentialFields
        credentialMethod={form.credentialMethod}
        directStaffIdEligible={Boolean(form.activeEvaluation?.direct_staff_id_eligible)}
        requiresPosPin={Boolean(form.activeEvaluation?.requires_pos_pin)}
        email={form.email}
        staffId={form.staffId}
        password={form.password}
        posPin={form.posPin}
        onCredentialMethodChange={form.setCredentialMethod}
        onEmailChange={form.setEmail}
        onStaffIdChange={form.setStaffId}
        onPasswordChange={form.setPassword}
        onPosPinChange={form.setPosPin}
      />

      <ErpButton
        type="submit"
        variant="cta"
        size="lg"
        disabled={
          form.isPending ||
          form.selectedRoleIds.length === 0 ||
          Boolean(form.activeEvaluation?.has_blocking_conflict)
        }
        className="min-h-10 px-5"
      >
        <span>{form.isPending ? "Saving..." : "5. Save & Invite Member"}</span>
      </ErpButton>
      </ErpFormSectionCard>
    </form>
  );
}
