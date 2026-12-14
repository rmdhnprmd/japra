"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import { Lock } from "lucide-react";
import { ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpPageHeader } from "@/components/erp/shared/navigation/ErpPageHeader";
import { ErpBanner } from "@/components/erp/shared/ui/ErpBanner";
import { ErpPageSheet } from "@/components/erp/shared/ui/ErpPageSheet";
import type { ErpIconKey } from "@/components/erp/shared/ui/ErpSolidIcon";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";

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
        <ErpBanner
          tone="warning"
          animate={false}
          icon={<Lock className="size-3.5" aria-hidden />}
          title={`${moduleName} is not active on this workspace plan`}
          badge={
            <ErpStatusBadge
              tone="surface"
              shape="rounded"
              className="px-1.5 py-0 text-[10px]"
            >
              MODULE_NOT_IN_PLAN
            </ErpStatusBadge>
          }
          actions={
            isTa ? (
              <ErpLinkButton href="/workspace/billing" variant="cta" size="sm">
                Upgrade Plan
              </ErpLinkButton>
            ) : null
          }
          className="p-4 sm:p-5"
        >
          This add-on is available on Trial, Business, Enterprise, Custom plans, or with an active{" "}
          {entitlementName} entitlement.
        </ErpBanner>
      </ErpPageSheet>
    </div>
  );
}
