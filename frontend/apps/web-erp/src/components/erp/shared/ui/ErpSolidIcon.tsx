"use client";

import type { Icon } from "@phosphor-icons/react";
import {
  ArrowRight,
  ArrowsClockwise,
  Bell,
  Briefcase,
  Buildings,
  CashRegister,
  ChartBar,
  CheckCircle,
  Clock,
  CreditCard,
  DotsThreeVertical,
  Factory,
  GearSix,
  Handshake,
  House,
  Key,
  List,
  MagnifyingGlass,
  Moon,
  Package,
  Plus,
  Pulse,
  SealCheck,
  ShieldCheck,
  ShieldWarning,
  ShoppingCartSimple,
  SidebarSimple,
  SignOut,
  Sparkle,
  SquaresFour,
  Storefront,
  Sun,
  TerminalWindow,
  Trash,
  TrendUp,
  UserList,
  UsersThree,
  Wallet,
  WarningCircle,
  Wrench,
} from "@phosphor-icons/react";
import type { DdnsNavIcon } from "@/lib/workspace/nav/types";

export type ErpIconKey =
  | DdnsNavIcon
  | "trend"
  | "clock"
  | "alert"
  | "check"
  | "sparkles"
  | "menu"
  | "search"
  | "sun"
  | "moon"
  | "bell"
  | "arrowRight"
  | "home"
  | "sidebarToggle"
  | "dotsVertical"
  | "sync"
  | "shieldWarning"
  | "terminal"
  | "signOut"
  | "trash"
  | "plus";

const ICON_MAP: Record<ErpIconKey, Icon> = {
  dashboard: SquaresFour,
  approvals: SealCheck,
  sales: ChartBar,
  purchasing: ShoppingCartSimple,
  inventory: Package,
  finance: Wallet,
  hr: UsersThree,
  pos: CashRegister,
  manufacturing: Factory,
  projects: Briefcase,
  crm: Handshake,
  assets: Wrench,
  channels: Storefront,
  units: Buildings,
  members: UserList,
  roles: Key,
  controls: ShieldCheck,
  billing: CreditCard,
  audit: Pulse,
  settings: GearSix,
  trend: TrendUp,
  clock: Clock,
  alert: WarningCircle,
  check: CheckCircle,
  sparkles: Sparkle,
  menu: List,
  search: MagnifyingGlass,
  sun: Sun,
  moon: Moon,
  bell: Bell,
  arrowRight: ArrowRight,
  home: House,
  sidebarToggle: SidebarSimple,
  dotsVertical: DotsThreeVertical,
  sync: ArrowsClockwise,
  shieldWarning: ShieldWarning,
  terminal: TerminalWindow,
  signOut: SignOut,
  trash: Trash,
  plus: Plus,
};

interface ErpSolidIconProps {
  name: ErpIconKey;
  solid?: boolean;
  className?: string;
}

/**
 * Client-side Phosphor icon wrapper supporting solid ("fill") and crisp ("regular") hierarchy.
 */
export function ErpSolidIcon({ name, solid = true, className = "size-4 shrink-0" }: ErpSolidIconProps) {
  const Component = ICON_MAP[name] ?? GearSix;
  return <Component weight={solid ? "fill" : "regular"} className={className} aria-hidden />;
}
