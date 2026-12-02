import type { ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";
import { cn } from "@/lib/utils";
import { formatEnumLabel } from "@/lib/workspace/formatters";

export interface TenantStatusMeta {
  label: string;
  healthLabel: string;
  badgeTone: ErpStatusBadgeTone;
}

const TENANT_STATUS_META: Record<string, TenantStatusMeta> = {
  ACTIVE: {
    label: "Active",
    healthLabel: "Healthy",
    badgeTone: "mint",
  },
  TRIAL: {
    label: "Trial",
    healthLabel: "Trial Active",
    badgeTone: "sky",
  },
  GRACE_PERIOD: {
    label: "Grace Period",
    healthLabel: "Action Needed",
    badgeTone: "warning",
  },
  SUSPENDED_READ_ONLY: {
    label: "Read-Only",
    healthLabel: "Restricted",
    badgeTone: "warning",
  },
  HARD_SUSPENDED: {
    label: "Hard Suspended",
    healthLabel: "Recovery Required",
    badgeTone: "danger",
  },
};

export function getTenantStatusMeta(status: string): TenantStatusMeta {
  const matched = TENANT_STATUS_META[status.toUpperCase()];
  if (matched) return matched;
  const formatted = formatEnumLabel(status);
  return {
    label: formatted,
    healthLabel: formatted,
    badgeTone: "surface",
  };
}

export function QuotaProgressBar({ used, max }: { used: number; max: number | null }) {
  if (max === null) {
    return (
      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
        <div className="h-full w-1/3 rounded-full bg-accent/55" />
      </div>
    );
  }
  const percent = max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0;
  return (
    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
      <div
        className={cn(
          "h-full rounded-full transition-all",
          percent >= 95 ? "bg-warning" : "bg-accent",
        )}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
