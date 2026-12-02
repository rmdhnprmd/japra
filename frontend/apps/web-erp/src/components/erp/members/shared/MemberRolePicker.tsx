"use client";

import type { RoleSummaryDto } from "@japra/api-contract";
import type { ReactNode } from "react";
import { ErpSelectableChip } from "@/components/erp/shared/forms/ErpSelectableChip";

interface MemberRolePickerProps {
  roles: RoleSummaryDto[];
  selectedRoleIds: string[];
  onToggle: (roleId: string) => void;
  label: ReactNode;
  children?: ReactNode;
}

/** Role chips for member forms. Primary Tenant Admin is never assignable here. */
export function MemberRolePicker({
  roles,
  selectedRoleIds,
  onToggle,
  label,
  children,
}: MemberRolePickerProps) {
  return (
    <div>
      <p className="mb-1.5 text-[11px] font-medium text-muted">{label}</p>
      <div className="flex flex-wrap gap-2">
        {roles
          .filter((role) => role.code !== "TENANT_ADMIN")
          .map((role) => (
            <ErpSelectableChip
              key={role.id}
              selected={selectedRoleIds.includes(role.id)}
              onClick={() => onToggle(role.id)}
            >
              {role.name}
            </ErpSelectableChip>
          ))}
      </div>
      {children}
    </div>
  );
}
