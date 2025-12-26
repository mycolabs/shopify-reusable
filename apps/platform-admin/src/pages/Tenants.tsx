import { useEffect, useState, useCallback } from "react";
import { tenantsApi } from "../api/tenants";
import type { Tenant, TenantStatus } from "../api/tenants";
import { ErrorBanner } from "../components/ErrorBanner";
import { ConfirmModal } from "../components/ConfirmModal";
import { Can } from "../components/Can";
import { Pagination } from "../components/Pagination";
import { toast } from "../lib/toast";
import { useAuth } from "../auth/AuthContext";
import { can } from "../lib/permissions";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import { getOffset } from "../lib/pagination";
import type { PlatformUserRole } from "../api/users";

export default function Tenants() {
  const { user } = useAuth();
  const [items, setItems] = useState<Tenant[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | TenantStatus>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [savingTenants, setSavingTenants] = useState<Set<string>>(new Set());
  const [confirmModal, setConfirmModal] = useState<{
    open: boolean;
    tenantId: string | null;
    tenantName: string;
    action: "suspend" | "activate" | null;
  }>({
    open: false,
    tenantId: null,
    tenantName: "",
    action: null,
  });

  // Map Role to PlatformUserRole for permission checks
  const role: PlatformUserRole | null = user?.role
    ? (user.role === "staff" ? "support" : (user.role as PlatformUserRole))
    : null;

  const debouncedSearch = useDebouncedValue(search, 300);

  // Reset page to 1 when filters change
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, statusFilter, pageSize]);

  const loadTenants = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const token = localStorage.getItem("token") || "";
      const offset = getOffset(page, pageSize);
      const res = await tenantsApi.list(token, {
        q: debouncedSearch,
        status: statusFilter,
        limit: pageSize,
        offset,
      });

      setItems(res.items);
      setTotal(res.total);
    } catch (err: any) {
      const errorMessage = err?.message || "Failed to load tenants";
      setError(errorMessage);
      toast.error("Failed to fetch tenants");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, page, pageSize]);

  useEffect(() => {
    let alive = true;

    const load = async () => {
      await loadTenants();
      if (!alive) return;
    };

    load();
    return () => {
      alive = false;
    };
  }, [loadTenants]);

  const handleSuspendClick = (tenant: Tenant) => {
    setConfirmModal({
      open: true,
      tenantId: tenant.id,
      tenantName: tenant.name,
      action: "suspend",
    });
  };

  const handleActivateClick = (tenant: Tenant) => {
    setConfirmModal({
      open: true,
      tenantId: tenant.id,
      tenantName: tenant.name,
      action: "activate",
    });
  };

  const handleConfirm = async () => {
    if (!confirmModal.tenantId || !confirmModal.action) return;

    // Permission guard: check if user has manage_tenants permission
    if (!can(role, "manage_tenants")) {
      toast.error("You do not have permission to manage tenants");
      setConfirmModal({ open: false, tenantId: null, tenantName: "", action: null });
      return;
    }

    const tenantId = confirmModal.tenantId;
    const token = localStorage.getItem("token") || "";
    const newStatus: TenantStatus = confirmModal.action === "suspend" ? "suspended" : "active";

    // Store previous state for rollback
    const previousItems = [...items];
    const previousTenant = items.find((t) => t.id === tenantId);
    if (!previousTenant) return;

    // Optimistic update: immediately update local state
    setItems((prev) =>
      prev.map((t) => (t.id === tenantId ? { ...t, status: newStatus } : t))
    );

    setSavingTenants((prev) => new Set(prev).add(tenantId));
    setConfirmModal({ open: false, tenantId: null, tenantName: "", action: null });

    try {
      if (confirmModal.action === "suspend") {
        await tenantsApi.suspendTenant(token, tenantId);
        toast.success(`Tenant "${confirmModal.tenantName}" has been suspended`);
      } else {
        await tenantsApi.activateTenant(token, tenantId);
        toast.success(`Tenant "${confirmModal.tenantName}" has been activated`);
      }
      // Success: optimistic update is already applied, no need to refetch
    } catch (err: any) {
      // Failure: revert optimistic update
      setItems(previousItems);
      const errorMessage = err?.message || `Failed to ${confirmModal.action} tenant`;
      toast.error(errorMessage);
      // Fallback: refetch to ensure consistency
      await loadTenants();
    } finally {
      setSavingTenants((prev) => {
        const next = new Set(prev);
        next.delete(tenantId);
        return next;
      });
    }
  };

  const handleCancel = () => {
    setConfirmModal({ open: false, tenantId: null, tenantName: "", action: null });
  };

  return (
    <div>
      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "24px",
        }}
      >
        <h1>Tenants</h1>
        <button disabled style={buttonStyle}>
          Create Tenant
        </button>
      </div>

      {/* Filters */}
      <div
        style={{
          display: "flex",
          gap: "12px",
          marginBottom: "16px",
        }}
      >
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search tenants..."
          style={inputStyle}
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as "all" | TenantStatus)}
          style={inputStyle}
        >
          <option value="all">All</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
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

      <ErrorBanner title="Tenants API error" message={error ?? ""} />

      {/* Table */}
      <div style={{ background: "#fff", border: "1px solid #e5e7eb" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead style={{ background: "#f9fafb" }}>
            <tr>
              <th style={thStyle}>Tenant Name</th>
              <th style={thStyle}>Tenant ID</th>
              <th style={thStyle}>Status</th>
              <th style={thStyle}>Created At</th>
              <th style={thStyle}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} style={{ padding: 16, textAlign: "center" }}>
                  Loading tenants…
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ padding: 16, textAlign: "center" }}>
                  No tenants found
                </td>
              </tr>
            ) : (
              items.map((t) => (
                <tr key={t.id}>
                  <td style={tdStyle}>{t.name}</td>
                  <td style={tdStyle}>{t.id}</td>
                  <td style={tdStyle}>{t.status}</td>
                  <td style={tdStyle}>{new Date(t.createdAt).toLocaleDateString()}</td>
                  <td style={tdStyle}>
                    <div style={{ display: "flex", gap: "8px" }}>
                      <Can permission="manage_tenants">
                        {t.status === "active" ? (
                          <button
                            disabled={savingTenants.has(t.id)}
                            onClick={() => handleSuspendClick(t)}
                            style={{
                              ...smallButtonStyle,
                              background: savingTenants.has(t.id) ? "#e5e7eb" : "#ffffff",
                              color: "#dc2626",
                              borderColor: "#dc2626",
                              cursor: savingTenants.has(t.id) ? "not-allowed" : "pointer",
                              opacity: savingTenants.has(t.id) ? 0.5 : 1,
                            }}
                          >
                            {savingTenants.has(t.id) ? "Saving..." : "Suspend"}
                          </button>
                        ) : (
                          <button
                            disabled={savingTenants.has(t.id)}
                            onClick={() => handleActivateClick(t)}
                            style={{
                              ...smallButtonStyle,
                              background: savingTenants.has(t.id) ? "#e5e7eb" : "#ffffff",
                              color: "#059669",
                              borderColor: "#059669",
                              cursor: savingTenants.has(t.id) ? "not-allowed" : "pointer",
                              opacity: savingTenants.has(t.id) ? 0.5 : 1,
                            }}
                          >
                            {savingTenants.has(t.id) ? "Saving..." : "Activate"}
                          </button>
                        )}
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

      {/* Confirm Modal */}
      <ConfirmModal
        open={confirmModal.open}
        title={
          confirmModal.action === "suspend"
            ? `Suspend Tenant "${confirmModal.tenantName}"?`
            : `Activate Tenant "${confirmModal.tenantName}"?`
        }
        description={
          confirmModal.action === "suspend"
            ? `Are you sure you want to suspend "${confirmModal.tenantName}"? This will prevent the tenant from accessing the platform.`
            : `Are you sure you want to activate "${confirmModal.tenantName}"? This will restore access to the platform.`
        }
        confirmText={confirmModal.action === "suspend" ? "Suspend" : "Activate"}
        cancelText="Cancel"
        danger={confirmModal.action === "suspend"}
        loading={confirmModal.tenantId ? savingTenants.has(confirmModal.tenantId) : false}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
    </div>
  );
}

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
