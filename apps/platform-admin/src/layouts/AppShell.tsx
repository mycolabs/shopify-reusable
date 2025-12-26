import { NavLink, Outlet } from "react-router-dom";

export default function AppShell() {
  return (
    <div style={{ display: "flex", height: "100vh" }}>
      <aside
        style={{
          width: "220px",
          background: "#0f172a",
          color: "#ffffff",
          padding: "16px",
        }}
      >
        <h2 style={{ marginBottom: "24px" }}>Platform Admin</h2>

        <nav style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <NavLink to="/" style={linkStyle}>Dashboard</NavLink>
          <NavLink to="/tenants" style={linkStyle}>Tenants</NavLink>
          <NavLink to="/users" style={linkStyle}>Users</NavLink>
          <NavLink to="/plans" style={linkStyle}>Plans</NavLink>
          <NavLink to="/audit-logs" style={linkStyle}>Audit Logs</NavLink>
          <NavLink to="/settings" style={linkStyle}>Settings</NavLink>
        </nav>
      </aside>

      <main style={{ flex: 1, padding: "24px", background: "#f8fafc" }}>
        <Outlet />
      </main>
    </div>
  );
}

const linkStyle = ({ isActive }: { isActive: boolean }) => ({
  color: "#ffffff",
  textDecoration: "none",
  fontWeight: isActive ? "bold" : "normal",
});

