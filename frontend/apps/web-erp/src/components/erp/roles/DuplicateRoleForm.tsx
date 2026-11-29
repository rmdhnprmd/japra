"use client";

import type { RolesIndexResponseDto, RoleSummaryDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import {
  ErpButton,
  ErpCheckboxField,
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ErpStatusBadge";
import { useErpMutation } from "@/components/erp/shared/useErpMutation";
import { duplicateBuiltInRole } from "@/lib/workspace/workspaceClient";
import { BRANCH_BUILT_IN_OPTIONS, markerBadgeTone } from "./markerStyles";

interface DuplicateRoleFormProps {
  initialBaseCode: string;
  roles: RoleSummaryDto[];
  branchAssignablePermissions: RolesIndexResponseDto["permission_catalog"];
  onClose: () => void;
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onCreated: (createdRoleId: string | null) => Promise<void> | void;
}

export function DuplicateRoleForm({
  initialBaseCode,
  roles,
  branchAssignablePermissions,
  onClose,
  onBeforeSubmit,
  onError,
  onCreated,
}: DuplicateRoleFormProps) {
  const { submitting: isPending, runMutation } = useErpMutation(undefined, {
    onBefore: onBeforeSubmit,
  });
  const initialBaseRole = roles.find((r) => r.code === initialBaseCode);
  const [baseRoleCode, setBaseRoleCode] = useState(initialBaseCode);
  const [customName, setCustomName] = useState(
    () => `${initialBaseRole?.name ?? initialBaseCode} Custom`,
  );
  const [selectedPermCodes, setSelectedPermCodes] = useState<string[]>(() =>
    (initialBaseRole?.permissions ?? [])
      .filter((p) => !p.is_tenant_exclusive)
      .map((p) => p.code),
  );

  function togglePermCode(code: string) {
    setSelectedPermCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await runMutation(
      () =>
        duplicateBuiltInRole({
          base_role_code: baseRoleCode,
          name: customName,
          permission_codes: selectedPermCodes,
        }),
      {
        errorFallback: "Failed to duplicate custom role.",
        onError: (res) => {
          onError(res.data, "Failed to duplicate custom role.");
        },
        onSuccess: async (res) => {
          await onCreated(res.data.role?.id ?? null);
        },
      },
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-accent/50 bg-surface p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-base font-semibold text-ink">
          Duplicate Built-in Role to Custom Role
        </h2>
        <ErpButton variant="ghost" size="sm" onClick={onClose}>
          Cancel
        </ErpButton>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <ErpFormField
          htmlFor="duplicate-role-source"
          label="Source Built-in Role"
          size="compact"
          labelTone="muted"
        >
          <ErpSelect
            id="duplicate-role-source"
            value={baseRoleCode}
            onChange={(e) => {
              const code = e.target.value;
              setBaseRoleCode(code);
              const baseRole = roles.find((r) => r.code === code);
              setSelectedPermCodes(
                (baseRole?.permissions ?? [])
                  .filter((p) => !p.is_tenant_exclusive)
                  .map((p) => p.code),
              );
            }}
          >
            {BRANCH_BUILT_IN_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.label}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>
        <ErpFormField
          htmlFor="duplicate-role-name"
          label="Custom Role Name"
          size="compact"
          labelTone="muted"
          required
        >
          <ErpInput
            id="duplicate-role-name"
            type="text"
            required
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="e.g., Senior Warehouse Staff"
          />
        </ErpFormField>
      </div>

      <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-xl border border-line bg-bg/60 p-3">
        <p className="mb-2 font-mono text-[10.5px] uppercase text-muted">
          Select Branch Permissions (Tenant Admin &amp; Billing permissions excluded)
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {branchAssignablePermissions.map((perm) => (
            <ErpCheckboxField
              key={perm.code}
              checked={selectedPermCodes.includes(perm.code)}
              onChange={() => togglePermCode(perm.code)}
              boxed
              alignTop
              labelClassName="cursor-pointer border-line/60 bg-surface p-2 hover:border-line-strong"
              label={<span className="font-medium">{perm.label}</span>}
              description={
                <span className="mt-0.5 inline-flex items-center gap-1.5">
                  <span className="font-mono text-[10px] text-muted">{perm.code}</span>
                  <ErpStatusBadge
                    tone={markerBadgeTone(perm.task_marker)}
                    shape="rounded"
                    className="px-1.5 py-0.5 text-[9.5px] font-normal"
                  >
                    {perm.task_marker}
                  </ErpStatusBadge>
                </span>
              }
            />
          ))}
        </div>
      </div>

      <ErpButton
        type="submit"
        variant="cta"
        disabled={isPending || selectedPermCodes.length === 0}
        className="min-h-9"
      >
        <span>{isPending ? "Saving..." : "Save Custom Role"}</span>
      </ErpButton>
    </form>
  );
}
