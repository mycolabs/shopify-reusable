import { useEffect, useState } from "react";
import { dashboardApi, type PlatformStats } from "../api/dashboard";
import { ErrorBanner } from "../components/ErrorBanner";
import { toast } from "../lib/toast";

export default function Dashboard() {
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = localStorage.getItem("token") || "";
    
    dashboardApi
      .getStats(token)
      .then((data) => {
        setStats(data);
        setError(null);
      })
      .catch((err) => {
        const errorMessage = err instanceof Error ? err.message : "Failed to load dashboard stats";
        setError(errorMessage);
        toast.error("Failed to fetch Dashboard stats");
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  return (
    <div>
      <h1 style={{ marginBottom: "24px" }}>Dashboard</h1>

      <ErrorBanner title="Dashboard API error" message={error ?? ""} />

      {/* Metrics */}
      <div style={metricsGridStyle}>
        {[
          { label: "Total Tenants", value: loading ? "…" : stats?.tenantsCount ?? "—" },
          { label: "Active Users", value: loading ? "…" : stats?.usersCount ?? "—" },
          { label: "Active Plans", value: "—" },
          { label: "Monthly Revenue", value: loading ? "…" : `₹ ${stats?.mrr ?? 0}` },
        ].map((item) => (
          <div key={item.label} style={metricCardStyle}>
            <p style={{ color: "#6b7280" }}>{item.label}</p>
            <h2>{item.value}</h2>
          </div>
        ))}
      </div>

      {/* Analytics */}
      <div style={analyticsGridStyle}>
        <div style={analyticsCardStyle}>
          <h3>Tenant Growth</h3>
          <p style={{ color: "#6b7280" }}>Chart coming soon</p>
        </div>
        <div style={analyticsCardStyle}>
          <h3>User Activity</h3>
          <p style={{ color: "#6b7280" }}>Chart coming soon</p>
        </div>
      </div>
    </div>
  );
}

const metricsGridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
  gap: "16px",
  marginBottom: "32px",
};

const metricCardStyle = {
  background: "#ffffff",
  border: "1px solid #e5e7eb",
  padding: "16px",
  borderRadius: "6px",
};

const analyticsGridStyle = {
  display: "grid",
  gridTemplateColumns: "1fr 1fr",
  gap: "16px",
};

const analyticsCardStyle = {
  background: "#ffffff",
  border: "1px solid #e5e7eb",
  padding: "20px",
  borderRadius: "6px",
};
