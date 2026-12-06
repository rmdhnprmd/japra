"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import { ErpAddonLockedNotice } from "@/components/erp/shared/ui/ErpAddonLockedNotice";

interface AssetModuleLockedNoticeProps {
  context: WorkspaceContextDto | null;
  title: string;
}

export function AssetModuleLockedNotice({ context, title }: AssetModuleLockedNoticeProps) {
  return (
    <ErpAddonLockedNotice
      context={context}
      icon="assets"
      title={title}
      description="Asset & Maintenance add-on module access control."
      moduleName="Asset & Maintenance"
      entitlementName="ASSET_MAINTENANCE"
    />
  );
}
