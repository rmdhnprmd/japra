import {
  LayoutDashboard,
  ReceiptText,
  ShoppingCart,
  Package,
  Truck,
  Users,
  Settings,
} from "lucide-react";
import { NavItem } from "./types";

export const DEFAULT_NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Finance", href: "/finance", icon: ReceiptText, badge: "4" },
  { label: "POS Terminal", href: "/pos", icon: ShoppingCart },
  { label: "Inventory", href: "/inventory", icon: Package, badge: "3" },
  { label: "Purchasing", href: "/purchasing", icon: Truck },
  { label: "HR & Attendance", href: "/hr", icon: Users },
  { label: "Settings", href: "/settings", icon: Settings },
];

