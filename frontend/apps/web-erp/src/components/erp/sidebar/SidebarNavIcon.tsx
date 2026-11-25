import {
  Activity,
  BarChart3,
  Briefcase,
  Building2,
  CheckSquare,
  CreditCard,
  Factory,
  KeyRound,
  LayoutDashboard,
  type LucideIcon,
  MonitorSmartphone,
  Package,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Store,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
import type { DdnsNavIcon } from "@/lib/workspace/nav/types";

const NAV_ICON_MAP: Record<DdnsNavIcon, LucideIcon> = {
  approvals: CheckSquare,
  dashboard: LayoutDashboard,
  sales: BarChart3,
  purchasing: ShoppingCart,
  inventory: Package,
  finance: Wallet,
  hr: Users,
  pos: MonitorSmartphone,
  manufacturing: Factory,
  projects: Briefcase,
  crm: ShoppingBag,
  assets: Wrench,
  channels: Store,
  units: Building2,
  members: Users,
  roles: KeyRound,
  controls: ShieldCheck,
  billing: CreditCard,
  audit: Activity,
  settings: Settings,
};

export function SidebarNavIcon({ name }: { name: DdnsNavIcon }) {
  const Icon = NAV_ICON_MAP[name] ?? Settings;
  return <Icon className="size-4 shrink-0" aria-hidden />;
}
