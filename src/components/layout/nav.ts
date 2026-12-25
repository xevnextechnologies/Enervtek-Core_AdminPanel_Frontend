import { Activity, Building2, CloudDownload, Cpu, Gauge, LayoutDashboard, Users, type LucideIcon } from "lucide-react";
import { PERMISSIONS, type Permission } from "@/lib/permissions";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Shown only to accounts holding this permission. */
  permission?: Permission;
  /** ...and only when it is held platform-wide (a global role). */
  platformWide?: boolean;
  /** Count pending devices next to this item. */
  pendingBadge?: boolean;
  /** Count gateways with a critical issue next to this item. */
  attentionBadge?: boolean;
}

export const NAV: { title: string; items: NavItem[] }[] = [
  {
    title: "Overview",
    items: [
      { href: "/", label: "Dashboard", icon: LayoutDashboard },
      { href: "/monitoring", label: "Monitoring", icon: Activity, permission: PERMISSIONS.devices, attentionBadge: true },
    ],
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
      { href: "/firmware", label: "Firmware", icon: CloudDownload, permission: PERMISSIONS.devices, platformWide: true },
      { href: "/meter-models", label: "Meter models", icon: Gauge, permission: PERMISSIONS.meterModels },
    ],
  },
];
