"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import { usePathname } from "next/navigation";
import { useMemo } from "react";
import { buildDdnsNavigation } from "@/lib/workspace/ddnsNav";
import { findActiveQuickSlotKey, resolveQuickSlotRoutes } from "@/lib/workspace/nav/quickSlots";
import type { SelectedScope } from "../WorkspaceContextProvider";
import { LiquidGlassTabBar, type LiquidTabItem } from "../shared/navigation/LiquidGlassTabBar";
import { ErpSolidIcon, type ErpIconKey } from "../shared/ui/ErpSolidIcon";

const QUICK_SLOT_LIMIT = 4;
const MENU_KEY = "__menu";

interface ErpMobileBottomNavProps {
  context: WorkspaceContextDto;
  selectedScope: SelectedScope;
  mobileMenuOpen: boolean;
  onOpenMobileMenu: () => void;
}

function tabIcon(name: ErpIconKey) {
  return function TabIcon(active: boolean) {
    return <ErpSolidIcon name={name} solid={active} className="size-[22px]" />;
  };
}

export function ErpMobileBottomNav({
  context,
  selectedScope,
  mobileMenuOpen,
  onOpenMobileMenu,
}: ErpMobileBottomNavProps) {
  const pathname = usePathname();

  const slots = useMemo(
    () =>
      resolveQuickSlotRoutes(
        buildDdnsNavigation(context, selectedScope),
        QUICK_SLOT_LIMIT,
        context.user.quick_nav_slots,
      ),
    [context, selectedScope],
  );

  const items = useMemo<LiquidTabItem[]>(
    () => [
      ...slots.map((slot) => ({
        key: slot.key,
        label: slot.label,
        href: slot.href,
        icon: tabIcon(slot.icon),
      })),
      {
        key: MENU_KEY,
        label: "Menu",
        icon: tabIcon("menu"),
        onSelect: onOpenMobileMenu,
        expanded: mobileMenuOpen,
      },
    ],
    [slots, onOpenMobileMenu, mobileMenuOpen],
  );

  const activeKey = mobileMenuOpen
    ? MENU_KEY
    : findActiveQuickSlotKey(slots, pathname);

  return (
    <LiquidGlassTabBar
      ariaLabel="Mobile quick navigation"
      items={items}
      activeKey={activeKey}
      className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-md lg:hidden"
    />
  );
}
