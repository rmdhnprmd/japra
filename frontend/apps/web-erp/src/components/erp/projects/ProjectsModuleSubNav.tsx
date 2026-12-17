"use client";

import { usePathname } from "next/navigation";
import { ErpModuleSubNav } from "@/components/erp/shared/navigation/ErpModuleSubNav";

interface ProjectsModuleSubNavProps {
  onGuardNavigate?: (href: string) => boolean;
}

export function ProjectsModuleSubNav({ onGuardNavigate }: ProjectsModuleSubNavProps) {
  const pathname = usePathname();
  const isTimesheets = pathname.startsWith("/projects/timesheets");

  return (
    <ErpModuleSubNav
      ariaLabel="Projects module sub-navigation"
      onGuardNavigate={onGuardNavigate}
      tabs={[
        { href: "/projects", label: "Projects", active: !isTimesheets },
        { href: "/projects/timesheets", label: "Timesheets", active: isTimesheets },
      ]}
    />
  );
}
