import type { Me } from "./api/types";

/**
 * Permission codes from enervtek-db (rbac.py). Like the backend, the UI checks permissions,
 * never role names. These checks only decide what to show: enervtek-core enforces every
 * permission and scope on its own.
 */
export const PERMISSIONS = {
  coreAccess: "core.access",
  organizations: "organizations.manage",
  sites: "sites.manage",
  zones: "zones.manage",
  users: "users.manage",
  devices: "devices.manage",
  meters: "meters.manage",
  meterModels: "meter_models.manage",
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export function can(me: Pick<Me, "permissions">, permission: Permission) {
  return me.permissions.includes(permission);
}

/**
 * Whether a permission is held platform-wide (a global role), which creating companies
 * and editing meter models require.
 */
export function isPlatformWide(me: Pick<Me, "roles" | "permissions">, permission: Permission) {
  return can(me, permission) && me.roles.some((r) => r.organization_id === null);
}
