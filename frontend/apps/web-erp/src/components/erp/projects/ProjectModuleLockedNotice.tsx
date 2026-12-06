"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import { ErpAddonLockedNotice } from "@/components/erp/shared/ui/ErpAddonLockedNotice";

interface ProjectModuleLockedNoticeProps {
  context: WorkspaceContextDto | null;
  title: string;
}

export function ProjectModuleLockedNotice({ context, title }: ProjectModuleLockedNoticeProps) {
  return (
    <ErpAddonLockedNotice
      context={context}
      icon="projects"
      title={title}
      description="Projects & Timesheets add-on module access control."
      moduleName="Projects & Timesheets"
      entitlementName="PROJECTS"
    />
  );
}
