import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import type { Role } from "../auth/storage";

/**
 * Guard component that requires authentication.
 * Redirects to /login if not authenticated.
 * Renders nested routes if authenticated.
 */
export function RequireAuth() {
  const { isAuthenticated } = useAuth();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}

interface RequireRoleProps {
  role: Role;
}

/**
 * Guard component that requires a specific role.
 * Redirects to /unauthorized if user is missing or role doesn't match.
 * Renders nested routes if role matches.
 */
export function RequireRole({ role }: RequireRoleProps) {
  const { user, hasRole } = useAuth();

  if (!user || !hasRole(role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <Outlet />;
}

