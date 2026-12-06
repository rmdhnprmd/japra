"use client";

import { usePathname } from "next/navigation";
import { ErpLinkTabBar } from "@/components/erp/shared/navigation/ErpTabBar";

interface ProjectsModuleSubNavProps {
  onGuardNavigate?: (href: string) => boolean;
}

export function ProjectsModuleSubNav({ onGuardNavigate }: ProjectsModuleSubNavProps) {
  const pathname = usePathname();
  const isTimesheets = pathname.startsWith("/projects/timesheets");

  function handleClickCapture(e: React.MouseEvent<HTMLDivElement>) {
    if (!onGuardNavigate) return;
    const anchor = (e.target as HTMLElement).closest("a");
    const href = anchor?.getAttribute("href");
    if (href && !onGuardNavigate(href)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  return (
    <div onClickCapture={handleClickCapture}>
      <ErpLinkTabBar
        ariaLabel="Projects module sub-navigation"
        items={[
          { href: "/projects", label: "Projects", active: !isTimesheets },
          { href: "/projects/timesheets", label: "Timesheets", active: isTimesheets },
        ]}
      />
    </div>
  );
}
