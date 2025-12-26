import { useEffect, useState, useMemo, useCallback } from "react";
import { plansApi } from "../api/plans";
import type { Plan } from "../api/plans";
import { ErrorBanner } from "../components/ErrorBanner";
import { ConfirmModal } from "../components/ConfirmModal";
import { Can } from "../components/Can";
import { Pagination } from "../components/Pagination";
import { toast } from "../lib/toast";
import { useAuth } from "../auth/AuthContext";
import { can } from "../lib/permissions";
import { getOffset } from "../lib/pagination";
import type { PlatformUserRole } from "../api/users";

export default function Plans() {
  const { user } = useAuth();
  const [allItems, setAllItems] = useState<Plan[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "archived">("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);
  const [savingPlans, setSavingPlans] = useState<Set<string>>(new Set());
  const [confirmModal, setConfirmModal] = useState<{
    open: boolean;
    planId: string | null;
    planName: string;
    action: "archive" | "restore" | null;
  }>({
    open: false,
    planId: null,
    planName: "",
    action: null,
  });

  // Map Role to PlatformUserRole for permission checks
  const role: PlatformUserRole | null = user?.role
    ? (user.role === "staff" ? "support" : (user.role as PlatformUserRole))
    : null;

  // Client-side filtering and pagination
  const filteredItems = useMemo(() => {
    return statusFilter === "all"
      ? allItems
      : allItems.filter((p) => p.status === statusFilter);
  }, [allItems, statusFilter]);

  const paginatedItems = useMemo(() => {
    const offset = getOffset(page, pageSize);
    return filteredItems.slice(offset, offset + pageSize);
  }, [filteredItems, page, pageSize]);

  const filteredTotal = filteredItems.length;

  // Reset page to 1 when filter changes
  useEffect(() => {
    setPage(1);
  }, [statusFilter, pageSize]);

  const loadPlans = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const token = localStorage.getItem("token") || "";
      const res = await plansApi.list(token);

      setAllItems(res.items);
      setTotal(res.total);
    } catch (err: any) {
      const errorMessage = err?.message || "Failed to load plans";
      setError(errorMessage);
      toast.error("Failed to fetch plans");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;

    const load = async () => {
      await loadPlans();
      if (!alive) return;
    };

    load();
    return () => {
      alive = false;
    };
  }, [loadPlans]);

  const handleArchiveClick = (plan: Plan) => {
    setConfirmModal({
      open: true,
      planId: plan.id,
      planName: plan.name,
      action: "archive",
    });
  };

  const handleRestoreClick = (plan: Plan) => {
    setConfirmModal({
      open: true,
      planId: plan.id,
      planName: plan.name,
      action: "restore",
    });
  };

  const handleConfirm = async () => {
    if (!confirmModal.planId || !confirmModal.action) return;

    // Permission guard: check if user has manage_plans permission
    if (!can(role, "manage_plans")) {
      toast.error("You do not have permission to manage plans");
      setConfirmModal({ open: false, planId: null, planName: "", action: null });
      return;
    }

    const planId = confirmModal.planId;
    const token = localStorage.getItem("token") || "";

    setSavingPlans((prev) => new Set(prev).add(planId));

    try {
      if (confirmModal.action === "archive") {
        await plansApi.archivePlan(token, planId);
        toast.success(`Plan "${confirmModal.planName}" has been archived`);
      } else {
        await plansApi.restorePlan(token, planId);
        toast.success(`Plan "${confirmModal.planName}" has been restored`);
      }

      setConfirmModal({ open: false, planId: null, planName: "", action: null });
      await loadPlans();
    } catch (err: any) {
      const errorMessage = err?.message || `Failed to ${confirmModal.action} plan`;
      toast.error(errorMessage);
    } finally {
      setSavingPlans((prev) => {
        const next = new Set(prev);
        next.delete(planId);
        return next;
      });
    }
  };

  const handleCancel = () => {
    setConfirmModal({ open: false, planId: null, planName: "", action: null });
  };

  return (
    <div>
      {/* Header */}
      <div style={headerStyle}>
        <h1>Plans</h1>
        <button disabled style={buttonStyle}>
          Create Plan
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
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "archived")}
          style={inputStyle}
        >
          <option value="all">All Status</option>
          <option value="active">Active</option>
          <option value="archived">Archived</option>
        </select>
        <select
          value={pageSize}
          onChange={(e) => setPageSize(Number(e.target.value))}
          style={inputStyle}
        >
          <option value={6}>6 per page</option>
          <option value={12}>12 per page</option>
          <option value={24}>24 per page</option>
        </select>
      </div>

      <ErrorBanner title="Plans API error" message={error ?? ""} />

      {/* Grid */}
      <div style={gridStyle}>
        {loading ? (
          <>
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} style={cardStyle}>
                <div style={{ height: 24, width: "60%", background: "#f3f4f6", borderRadius: 4, marginBottom: 12 }} />
                <div style={{ height: 20, width: "40%", background: "#f3f4f6", borderRadius: 4, marginBottom: 12 }} />
                <div style={{ height: 12, width: "80%", background: "#f3f4f6", borderRadius: 4, marginBottom: 8 }} />
                <div style={{ height: 12, width: "70%", background: "#f3f4f6", borderRadius: 4, marginBottom: 16 }} />
                <div style={{ height: 36, width: "100%", background: "#f3f4f6", borderRadius: 4 }} />
              </div>
            ))}
          </>
        ) : paginatedItems.length === 0 ? (
          <div style={{ padding: "40px", textAlign: "center", color: "#6b7280" }}>
            No plans found
          </div>
        ) : (
          paginatedItems.map((p) => (
            <div key={p.id} style={cardStyle}>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                  <h2 style={{ margin: 0 }}>{p.name}</h2>
                  <span
                    style={{
                      fontSize: 12,
                      padding: "2px 8px",
                      borderRadius: 999,
                      background: p.status === "active" ? "#d1fae5" : "#f3f4f6",
                      color: p.status === "active" ? "#065f46" : "#6b7280",
                      border: "1px solid #e5e7eb",
                    }}
                  >
                    {p.status}
                  </span>
                </div>
                <p style={priceStyle}>₹ {p.priceMonthly} / month</p>
                <p style={{ marginBottom: "12px", color: "#4b5563", fontSize: "12px" }}>
                  Created: {new Date(p.createdAt).toLocaleDateString()}
                </p>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                <Can permission="manage_plans">
                  {p.status === "active" ? (
                    <button
                      disabled={savingPlans.has(p.id)}
                      onClick={() => handleArchiveClick(p)}
                      style={{
                        padding: "8px 12px",
                        border: "1px solid #dc2626",
                        background: savingPlans.has(p.id) ? "#e5e7eb" : "#ffffff",
                        color: "#dc2626",
                        borderRadius: "4px",
                        cursor: savingPlans.has(p.id) ? "not-allowed" : "pointer",
                        opacity: savingPlans.has(p.id) ? 0.5 : 1,
                        fontSize: "14px",
                        fontWeight: "500",
                        width: "100%",
                      }}
                    >
                      {savingPlans.has(p.id) ? "Saving..." : "Archive"}
                    </button>
                  ) : (
                    <button
                      disabled={savingPlans.has(p.id)}
                      onClick={() => handleRestoreClick(p)}
                      style={{
                        padding: "8px 12px",
                        border: "1px solid #059669",
                        background: savingPlans.has(p.id) ? "#e5e7eb" : "#ffffff",
                        color: "#059669",
                        borderRadius: "4px",
                        cursor: savingPlans.has(p.id) ? "not-allowed" : "pointer",
                        opacity: savingPlans.has(p.id) ? 0.5 : 1,
                        fontSize: "14px",
                        fontWeight: "500",
                        width: "100%",
                      }}
                    >
                      {savingPlans.has(p.id) ? "Saving..." : "Restore"}
                    </button>
                  )}
                </Can>
                <button disabled style={{ ...buttonStyle, width: "100%" }}>
                  Edit Plan
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Pagination */}
      {!loading && <Pagination total={filteredTotal} page={page} pageSize={pageSize} onPageChange={setPage} />}

      {/* Confirm Modal */}
      <ConfirmModal
        open={confirmModal.open}
        title={
          confirmModal.action === "archive"
            ? `Archive Plan "${confirmModal.planName}"?`
            : `Restore Plan "${confirmModal.planName}"?`
        }
        description={
          confirmModal.action === "archive"
            ? `Are you sure you want to archive "${confirmModal.planName}"? Archived plans will not be available for new subscriptions.`
            : `Are you sure you want to restore "${confirmModal.planName}"? This will make the plan available for new subscriptions again.`
        }
        confirmText={confirmModal.action === "archive" ? "Archive" : "Restore"}
        cancelText="Cancel"
        danger={confirmModal.action === "archive"}
        loading={confirmModal.planId ? savingPlans.has(confirmModal.planId) : false}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
    </div>
  );
}

const inputStyle = {
  padding: "8px",
  border: "1px solid #d1d5db",
  borderRadius: "4px",
};

const headerStyle = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  marginBottom: "24px",
};

const gridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
  gap: "16px",
};

const cardStyle = {
  background: "#ffffff",
  border: "1px solid #e5e7eb",
  padding: "20px",
  borderRadius: "6px",
  display: "flex",
  flexDirection: "column" as const,
  justifyContent: "space-between",
};

const priceStyle = {
  fontSize: "20px",
  fontWeight: "bold",
  margin: "8px 0",
};

const listStyle = {
  marginBottom: "16px",
  paddingLeft: "16px",
};

const buttonStyle = {
  padding: "8px 12px",
  border: "1px solid #d1d5db",
  background: "#e5e7eb",
  cursor: "not-allowed",
};
