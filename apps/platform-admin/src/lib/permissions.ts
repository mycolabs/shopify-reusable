import type { PlatformUserRole } from "../api/users";

export type Permission =
  | "manage_tenants"
  | "manage_users"
  | "manage_plans"
  | "view_dashboard"
  | "block_users"
  | "unblock_users";

const PERMISSION_MATRIX: Record<PlatformUserRole, Permission[]> = {
  platform_admin: [
    "manage_tenants",
    "manage_users",
    "manage_plans",
    "view_dashboard",
    "block_users",
    "unblock_users",
  ],
  support: ["block_users", "unblock_users"],
  viewer: [],
};

export function can(role: PlatformUserRole | null | undefined, permission: Permission): boolean {
  if (!role) return false;
  return PERMISSION_MATRIX[role].includes(permission);
}

