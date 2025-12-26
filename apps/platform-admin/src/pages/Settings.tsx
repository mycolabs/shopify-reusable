export default function Settings() {
  return (
    <div>
      <h1 style={{ marginBottom: "24px" }}>Settings</h1>

      <div style={gridStyle}>
        {/* Platform Settings */}
        <div style={cardStyle}>
          <h2>Platform Settings</h2>

          <label style={labelStyle}>Platform Name</label>
          <input disabled style={inputStyle} />

          <label style={labelStyle}>Default Currency</label>
          <input disabled style={inputStyle} />

          <button disabled style={buttonStyle}>Save changes</button>
        </div>

        {/* Security */}
        <div style={cardStyle}>
          <h2>Security</h2>

          <label style={labelStyle}>Enforce 2FA</label>
          <input disabled style={inputStyle} />

          <label style={labelStyle}>Session Timeout</label>
          <input disabled style={inputStyle} />

          <button disabled style={buttonStyle}>Save changes</button>
        </div>

        {/* Billing */}
        <div style={cardStyle}>
          <h2>Billing</h2>

          <label style={labelStyle}>Billing Email</label>
          <input disabled style={inputStyle} />

          <label style={labelStyle}>Tax / GST ID</label>
          <input disabled style={inputStyle} />

          <button disabled style={buttonStyle}>Save changes</button>
        </div>
      </div>
    </div>
  );
}

const gridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
  gap: "16px",
};

const cardStyle = {
  background: "#ffffff",
  border: "1px solid #e5e7eb",
  padding: "20px",
  borderRadius: "6px",
  display: "flex",
  flexDirection: "column" as const,
  gap: "8px",
};

const labelStyle = {
  fontSize: "14px",
  color: "#374151",
};

const inputStyle = {
  padding: "8px",
  border: "1px solid #d1d5db",
  borderRadius: "4px",
};

const buttonStyle = {
  marginTop: "8px",
  padding: "8px 12px",
  border: "1px solid #d1d5db",
  background: "#e5e7eb",
  cursor: "not-allowed",
};
