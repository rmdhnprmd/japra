"use client";

import { ErpSolidIcon } from "@/components/erp/shared/ui/ErpSolidIcon";
import type { DdnsNavIcon } from "@/lib/workspace/nav/types";

export function SidebarNavIcon({
  name,
  solid = false,
  className = "size-4 shrink-0",
}: {
  name: DdnsNavIcon;
  solid?: boolean;
  className?: string;
}) {
  return <ErpSolidIcon name={name} solid={solid} className={className} />;
}
