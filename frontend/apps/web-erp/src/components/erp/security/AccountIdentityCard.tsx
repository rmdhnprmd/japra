import type { WorkspaceContextDto } from "@japra/api-contract";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";

interface AccountIdentityCardProps {
  user: WorkspaceContextDto["user"];
}

export function AccountIdentityCard({ user }: AccountIdentityCardProps) {
  return (
    <ErpFormSectionCard
      title="Account Identity"
      headerBorder={false}
      className="space-y-3 lg:col-span-2"
    >
      <p className="text-xs text-muted">
        Review your login identity, active roles, and branch assignment. To update a staff work
        email, contact your Tenant Admin via Workspace &gt; Members.
      </p>
      <dl className="grid gap-2.5 text-xs md:grid-cols-2 md:gap-x-8">
        <div className="flex items-center justify-between gap-4 border-b border-line/70 pb-2">
          <dt className="text-muted">Current Name</dt>
          <dd className="font-semibold text-ink">{user.full_name}</dd>
        </div>
        <div className="flex items-center justify-between gap-4 border-b border-line/70 pb-2">
          <dt className="text-muted">Login Credential</dt>
          <dd className="font-mono text-ink">
            {user.email ?? user.staff_id ?? user.username ?? "-"}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-4 border-b border-line/70 pb-2 md:border-b-0 md:pb-0">
          <dt className="text-muted">Roles</dt>
          <dd className="font-mono text-ink">{user.roles.join(", ") || "-"}</dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-muted">Branch</dt>
          <dd className="text-ink">
            {user.branch
              ? `${user.branch.name} (${user.branch.code})`
              : "All Branches (Tenant-Wide)"}
          </dd>
        </div>
      </dl>
    </ErpFormSectionCard>
  );
}
