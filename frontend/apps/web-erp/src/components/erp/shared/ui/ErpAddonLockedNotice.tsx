"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import { Lock } from "lucide-react";
import { ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpPageHeader } from "@/components/erp/shared/navigation/ErpPageHeader";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpPageSheet } from "@/components/erp/shared/ui/ErpPageSheet";
import type { ErpIconKey } from "@/components/erp/shared/ui/ErpSolidIcon";

export interface ErpAddonLockedNoticeProps {
  context: WorkspaceContextDto | null;
  icon: ErpIconKey;
  title: string;
  description: string;
  moduleName: string;
  entitlementName: string;
}

/**
 * Shared add-on plan gate notice for enterprise modules disabled under the active workspace plan.
 */
export function ErpAddonLockedNotice({
  context,
  icon,
  title,
  description,
  moduleName,
  entitlementName,
}: ErpAddonLockedNoticeProps) {
  const isTa = Boolean(context?.user.is_tenant_admin);

  return (
    <div className="space-y-5">
      <ErpPageHeader icon={icon} title={title} description={description} />
      <ErpPageSheet>
        <ErpCallout
          tone="warning"
          size="banner"
          icon={<Lock className="mt-0.5 size-4 shrink-0" aria-hidden />}
          className="rounded-2xl p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="font-semibold text-ink">
                {moduleName} is not active on this workspace plan (`MODULE_NOT_IN_PLAN`)
              </p>
              <p className="text-xs text-muted">
                This add-on is available on Trial, Business, Enterprise, Custom plans, or with an active{" "}
                {entitlementName} entitlement.
              </p>
            </div>
            {isTa ? (
              <ErpLinkButton href="/workspace/billing" variant="cta" size="sm">
                Upgrade Plan
              </ErpLinkButton>
            ) : null}
          </div>
        </ErpCallout>
      </ErpPageSheet>
    </div>
  );
}
