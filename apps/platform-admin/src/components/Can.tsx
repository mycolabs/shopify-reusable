import { useAuth } from "../auth/AuthContext";
import { can } from "../lib/permissions";
import type { Permission } from "../lib/permissions";
import type { PlatformUserRole } from "../api/users";

type CanProps = {
  permission: Permission;
  children: React.ReactNode;
};

export function Can({ permission, children }: CanProps) {
  const { user } = useAuth();
  // Map Role to PlatformUserRole (staff -> support)
  const role: PlatformUserRole | null = user?.role
    ? (user.role === "staff" ? "support" : (user.role as PlatformUserRole))
    : null;

  if (!can(role, permission)) {
    return null;
  }

  return <>{children}</>;
}

