import { useEffect, useState, useCallback } from "react";
import { usersApi } from "../api/users";
import type { PlatformUser, PlatformUserRole } from "../api/users";
import { ErrorBanner } from "../components/ErrorBanner";
import { ConfirmModal } from "../components/ConfirmModal";
import { Can } from "../components/Can";
import { Pagination } from "../components/Pagination";
import { toast } from "../lib/toast";
import { useAuth } from "../auth/AuthContext";
import { can } from "../lib/permissions";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import { getOffset } from "../lib/pagination";

export default function Users() {
  const { user } = useAuth();
  const [items, setItems] = useState<PlatformUser[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | PlatformUserRole>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "blocked">("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [savingUsers, setSavingUsers] = useState<Set<string>>(new Set());
  const [confirmModal, setConfirmModal] = useState<{
    open: boolean;
    userId: string | null;
    userEmail: string;
    newRole: PlatformUserRole | null;
    currentRole: PlatformUserRole | null;
  }>({
    open: false,
    userId: null,
    userEmail: "",
    newRole: null,
    currentRole: null,
  });

  // Map Role to PlatformUserRole for permission checks
  const role: PlatformUserRole | null = user?.role
    ? (user.role === "staff" ? "support" : (user.role as PlatformUserRole))
    : null;

  const debouncedSearch = useDebouncedValue(search, 300);

  // Reset page to 1 when filters change
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, roleFilter, statusFilter, pageSize]);

  const loadUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const token = localStorage.getItem("token") || "";
      const offset = getOffset(page, pageSize);
      const res = await usersApi.list(token, {
        q: debouncedSearch,
        role: roleFilter,
        status: statusFilter,
        limit: pageSize,
        offset,
      });

      setItems(res.items);
      setTotal(res.total);
    } catch (err: any) {
      const errorMessage = err?.message || "Failed to load users";
      setError(errorMessage);
      toast.error("Failed to fetch users");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, roleFilter, statusFilter, page, pageSize]);

  useEffect(() => {
    let alive = true;

    const load = async () => {
      await loadUsers();
      if (!alive) return;
    };

    load();
    return () => {
      alive = false;
    };
  }, [loadUsers]);

  const handleBlockClick = async (user: PlatformUser) => {
    // Permission guard: check if user has block_users permission
    if (!can(role, "block_users")) {
      toast.error("You do not have permission to block users");
      return;
    }

    const token = localStorage.getItem("token") || "";
    setSavingUsers((prev) => new Set(prev).add(user.id));

    try {
      await usersApi.blockUser(token, user.id);
      toast.success(`User "${user.email}" has been blocked`);
      await loadUsers();
    } catch (err: any) {
      const errorMessage = err?.message || "Failed to block user";
      toast.error(errorMessage);
    } finally {
      setSavingUsers((prev) => {
        const next = new Set(prev);
        next.delete(user.id);
        return next;
      });
    }
  };

  const handleUnblockClick = async (user: PlatformUser) => {
    // Permission guard: check if user has unblock_users permission
    if (!can(role, "unblock_users")) {
      toast.error("You do not have permission to unblock users");
      return;
    }

    const token = localStorage.getItem("token") || "";
    setSavingUsers((prev) => new Set(prev).add(user.id));

    try {
      await usersApi.unblockUser(token, user.id);
      toast.success(`User "${user.email}" has been unblocked`);
      await loadUsers();
    } catch (err: any) {
      const errorMessage = err?.message || "Failed to unblock user";
      toast.error(errorMessage);
    } finally {
      setSavingUsers((prev) => {
        const next = new Set(prev);
        next.delete(user.id);
        return next;
      });
    }
  };

  const handleRoleChangeClick = (user: PlatformUser, newRole: PlatformUserRole) => {
    setConfirmModal({
      open: true,
      userId: user.id,
      userEmail: user.email,
      newRole,
      currentRole: user.role,
    });
  };

  const handleRoleConfirm = async () => {
    if (!confirmModal.userId || !confirmModal.newRole) return;

    // Permission guard: check if user has manage_users permission
    if (!can(role, "manage_users")) {
      toast.error("You do not have permission to manage user roles");
      setConfirmModal({ open: false, userId: null, userEmail: "", newRole: null, currentRole: null });
      return;
    }

    const userId = confirmModal.userId;
    const token = localStorage.getItem("token") || "";

    setSavingUsers((prev) => new Set(prev).add(userId));

    try {
      await usersApi.updateUserRole(token, userId, confirmModal.newRole!);
      toast.success(
        `User "${confirmModal.userEmail}" role changed from ${confirmModal.currentRole} to ${confirmModal.newRole}`
      );
      setConfirmModal({ open: false, userId: null, userEmail: "", newRole: null, currentRole: null });
      await loadUsers();
    } catch (err: any) {
      const errorMessage = err?.message || "Failed to update user role";
      toast.error(errorMessage);
    } finally {
      setSavingUsers((prev) => {
        const next = new Set(prev);
        next.delete(userId);
        return next;
      });
    }
  };

  const handleRoleCancel = () => {
    setConfirmModal({ open: false, userId: null, userEmail: "", newRole: null, currentRole: null });
  };

  return (
    <div>
      {/* Header */}
      <div style={headerStyle}>
        <h1>Users</h1>
        <button disabled style={buttonStyle}>
          Invite User
        </button>
      </div>

      {/* Filters */}
      <div style={filtersStyle}>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search users..."
          style={inputStyle}
        />
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as "all" | PlatformUserRole)}
          style={inputStyle}
        >
          <option value="all">All Roles</option>
          <option value="platform_admin">Platform Admin</option>
          <option value="support">Support</option>
          <option value="viewer">Viewer</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "blocked")}
          style={inputStyle}
        >
          <option value="all">All Status</option>
          <option value="active">Active</option>
          <option value="blocked">Blocked</option>
        </select>
        <select
          value={pageSize}
          onChange={(e) => setPageSize(Number(e.target.value))}
          style={inputStyle}
        >
          <option value={10}>10 per page</option>
          <option value={25}>25 per page</option>
          <option value={50}>50 per page</option>
          <option value={100}>100 per page</option>
        </select>
      </div>

      <ErrorBanner title="Users API error" message={error ?? ""} />

      {/* Table */}
      <div style={tableWrapperStyle}>
        <table style={tableStyle}>
          <thead style={{ background: "#f9fafb" }}>
            <tr>
              <th style={thStyle}>Name</th>
              <th style={thStyle}>Email</th>
              <th style={thStyle}>Role</th>
              <th style={thStyle}>Tenant</th>
              <th style={thStyle}>Status</th>
              <th style={thStyle}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} style={{ padding: 16, textAlign: "center" }}>
                  Loading users…
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ padding: 16, textAlign: "center" }}>
                  No users found
                </td>
              </tr>
            ) : (
              items.map((u) => (
                <tr key={u.id}>
                  <td style={tdStyle}>—</td>
                  <td style={tdStyle}>{u.email}</td>
                  <td style={tdStyle}>{u.role}</td>
                  <td style={tdStyle}>—</td>
                  <td style={tdStyle}>{u.status}</td>
                  <td style={tdStyle}>
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      <Can permission="block_users">
                        {u.status === "active" ? (
                          <button
                            disabled={savingUsers.has(u.id)}
                            onClick={() => handleBlockClick(u)}
                            style={{
                              ...smallButtonStyle,
                              background: savingUsers.has(u.id) ? "#e5e7eb" : "#ffffff",
                              color: "#dc2626",
                              borderColor: "#dc2626",
                              cursor: savingUsers.has(u.id) ? "not-allowed" : "pointer",
                              opacity: savingUsers.has(u.id) ? 0.5 : 1,
                            }}
                          >
                            {savingUsers.has(u.id) ? "Saving..." : "Block"}
                          </button>
                        ) : null}
                      </Can>
                      <Can permission="unblock_users">
                        {u.status === "blocked" ? (
                          <button
                            disabled={savingUsers.has(u.id)}
                            onClick={() => handleUnblockClick(u)}
                            style={{
                              ...smallButtonStyle,
                              background: savingUsers.has(u.id) ? "#e5e7eb" : "#ffffff",
                              color: "#059669",
                              borderColor: "#059669",
                              cursor: savingUsers.has(u.id) ? "not-allowed" : "pointer",
                              opacity: savingUsers.has(u.id) ? 0.5 : 1,
                            }}
                          >
                            {savingUsers.has(u.id) ? "Saving..." : "Unblock"}
                          </button>
                        ) : null}
                      </Can>
                      <Can permission="manage_users">
                        <select
                          disabled={savingUsers.has(u.id)}
                          value={u.role}
                          onChange={(e) => handleRoleChangeClick(u, e.target.value as PlatformUserRole)}
                          style={{
                            ...inputStyle,
                            padding: "4px 8px",
                            fontSize: "12px",
                            cursor: savingUsers.has(u.id) ? "not-allowed" : "pointer",
                            opacity: savingUsers.has(u.id) ? 0.5 : 1,
                          }}
                        >
                          <option value="platform_admin">Platform Admin</option>
                          <option value="support">Support</option>
                          <option value="viewer">Viewer</option>
                        </select>
                      </Can>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {!loading && <Pagination total={total} page={page} pageSize={pageSize} onPageChange={setPage} />}

      {/* Confirm Modal for Role Change */}
      <ConfirmModal
        open={confirmModal.open}
        title={`Change Role for "${confirmModal.userEmail}"?`}
        description={`Are you sure you want to change the role from "${confirmModal.currentRole}" to "${confirmModal.newRole}"?`}
        confirmText="Change Role"
        cancelText="Cancel"
        danger={false}
        loading={confirmModal.userId ? savingUsers.has(confirmModal.userId) : false}
        onConfirm={handleRoleConfirm}
        onCancel={handleRoleCancel}
      />
    </div>
  );
}

const headerStyle = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  marginBottom: "24px",
};

const filtersStyle = {
  display: "flex",
  gap: "12px",
  marginBottom: "16px",
};

const tableWrapperStyle = {
  background: "#fff",
  border: "1px solid #e5e7eb",
};

const tableStyle = {
  width: "100%",
  borderCollapse: "collapse" as const,
};

const thStyle = {
  textAlign: "left" as const,
  padding: "12px",
  borderBottom: "1px solid #e5e7eb",
};

const tdStyle = {
  padding: "12px",
  borderBottom: "1px solid #e5e7eb",
};

const inputStyle = {
  padding: "8px",
  border: "1px solid #d1d5db",
  borderRadius: "4px",
};

const buttonStyle = {
  padding: "8px 12px",
  border: "1px solid #d1d5db",
  background: "#e5e7eb",
  cursor: "not-allowed",
};

const smallButtonStyle = {
  padding: "4px 8px",
  border: "1px solid #d1d5db",
  background: "#e5e7eb",
  cursor: "not-allowed",
};
