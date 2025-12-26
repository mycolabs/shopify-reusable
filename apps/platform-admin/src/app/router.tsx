import { createBrowserRouter, Navigate } from "react-router-dom";
import AppShell from "../layouts/AppShell";
import { RequireAuth, RequireRole } from "../routes/guards";

import Login from "../pages/auth/Login";
import Unauthorized from "../pages/Unauthorized";
import Dashboard from "../pages/Dashboard";
import Tenants from "../pages/Tenants";
import Users from "../pages/Users";
import Plans from "../pages/Plans";
import AuditLogs from "../pages/AuditLogs";
import Settings from "../pages/Settings";

export const router = createBrowserRouter([
  // Public routes
  {
    path: "/login",
    element: <Login />,
  },
  {
    path: "/unauthorized",
    element: <Unauthorized />,
  },
  // Protected routes
  {
    path: "/",
    element: <RequireAuth />,
    children: [
      {
        element: <RequireRole role="platform_admin" />,
        children: [
          {
            element: <AppShell />,
            children: [
              {
                index: true,
                element: <Navigate to="/dashboard" replace />,
              },
              { path: "dashboard", element: <Dashboard /> },
              { path: "tenants", element: <Tenants /> },
              { path: "users", element: <Users /> },
              { path: "plans", element: <Plans /> },
              { path: "audit-logs", element: <AuditLogs /> },
              { path: "settings", element: <Settings /> },
            ],
          },
        ],
      },
    ],
  },
]);

