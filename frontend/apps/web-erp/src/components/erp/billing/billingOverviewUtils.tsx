import { ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpProgressBar } from "@/components/erp/shared/ui/ErpProgressBar";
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
      <ErpProgressBar
        value={100 / 3}
        height="sm"
        trackTone="surface"
        barClassName="bg-accent/55"
        className="mt-2.5"
      />
    );
  }
  const percent = max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0;
  return (
    <ErpProgressBar
      value={percent}
      height="sm"
      trackTone="surface"
      tone={percent >= 95 ? "warning" : "accent"}
      className="mt-2.5"
    />
  );
}
