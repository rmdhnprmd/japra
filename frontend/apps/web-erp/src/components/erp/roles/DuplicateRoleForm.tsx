"use client";

import type { RolesIndexResponseDto, RoleSummaryDto } from "@japra/api-contract";
import { useState, useTransition } from "react";
import { duplicateBuiltInRole } from "@/lib/workspace/workspaceClient";
import { BRANCH_BUILT_IN_OPTIONS, markerPillClass } from "./markerStyles";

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
  const [isPending, startTransition] = useTransition();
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

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onBeforeSubmit();

    startTransition(async () => {
      const res = await duplicateBuiltInRole({
        base_role_code: baseRoleCode,
        name: customName,
        permission_codes: selectedPermCodes,
      });

      if (!res.ok) {
        onError(res.data, "Failed to duplicate custom role.");
        return;
      }

      await onCreated(res.data.role?.id ?? null);
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-accent/50 bg-surface p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-base font-semibold text-ink">
          Duplicate Built-in Role to Custom Role
        </h2>
        <button type="button" onClick={onClose} className="text-xs text-muted hover:text-ink">
          Cancel
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted">Source Built-in Role</label>
          <select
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
            className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
          >
            {BRANCH_BUILT_IN_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted">Custom Role Name</label>
          <input
            type="text"
            required
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="e.g., Senior Warehouse Staff"
            className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
          />
        </div>
      </div>

      <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-xl border border-line bg-bg/60 p-3">
        <p className="mb-2 font-mono text-[10.5px] uppercase text-muted">
          Select Branch Permissions (Tenant Admin &amp; Billing permissions excluded)
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {branchAssignablePermissions.map((perm) => (
            <label
              key={perm.code}
              className="flex cursor-pointer items-start gap-2 rounded-lg border border-line/60 bg-surface p-2 text-xs hover:border-line-strong"
            >
              <input
                type="checkbox"
                checked={selectedPermCodes.includes(perm.code)}
                onChange={() => togglePermCode(perm.code)}
                className="mt-0.5"
              />
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-ink">{perm.label}</span>
                <span className="mt-0.5 inline-flex items-center gap-1.5">
                  <span className="font-mono text-[10px] text-muted">{perm.code}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] ${markerPillClass(perm.task_marker)}`}
                  >
                    {perm.task_marker}
                  </span>
                </span>
              </span>
            </label>
          ))}
        </div>
      </div>

      <button
        type="submit"
        disabled={isPending || selectedPermCodes.length === 0}
        className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-ink)] disabled:opacity-50"
      >
        <span>{isPending ? "Saving..." : "Save Custom Role"}</span>
      </button>
    </form>
  );
}
