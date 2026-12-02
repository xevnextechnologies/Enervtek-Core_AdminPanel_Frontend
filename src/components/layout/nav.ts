import { Building2, Cpu, Gauge, LayoutDashboard, Users, type LucideIcon } from "lucide-react";
import { PERMISSIONS, type Permission } from "@/lib/permissions";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Shown only to accounts holding this permission. */
  permission?: Permission;
  /** Count pending devices next to this item. */
  pendingBadge?: boolean;
}

export const NAV: { title: string; items: NavItem[] }[] = [
  {
    title: "Overview",
    items: [{ href: "/", label: "Dashboard", icon: LayoutDashboard }],
  },
  {
    title: "Customers",
    items: [
      { href: "/organizations", label: "Companies", icon: Building2, permission: PERMISSIONS.organizations },
      { href: "/users", label: "Users", icon: Users, permission: PERMISSIONS.users },
    ],
  },
  {
    title: "Hardware",
    items: [
      { href: "/devices", label: "Devices", icon: Cpu, permission: PERMISSIONS.devices, pendingBadge: true },
      { href: "/meter-models", label: "Meter models", icon: Gauge, permission: PERMISSIONS.meterModels },
    ],
  },
];
