export default function AuditLogs() {
  return (
    <div>
      {/* Header */}
      <div style={{ marginBottom: "24px" }}>
        <h1>Audit Logs</h1>
      </div>

      {/* Filters */}
      <div style={filtersStyle}>
        <input
          disabled
          placeholder="Search logs..."
          style={inputStyle}
        />
        <select disabled style={inputStyle}>
          <option>All Actions</option>
          <option>Create</option>
          <option>Update</option>
          <option>Delete</option>
          <option>Login</option>
        </select>
        <input
          disabled
          placeholder="Date range"
          style={inputStyle}
        />
      </div>

      {/* Table */}
      <div style={tableWrapperStyle}>
        <table style={tableStyle}>
          <thead style={{ background: "#f9fafb" }}>
            <tr>
              <th style={thStyle}>Timestamp</th>
              <th style={thStyle}>Actor</th>
              <th style={thStyle}>Action</th>
              <th style={thStyle}>Resource</th>
              <th style={thStyle}>IP Address</th>
            </tr>
          </thead>
          <tbody>
            {[...Array(5)].map((_, i) => (
              <tr key={i}>
                <td style={tdStyle}>—</td>
                <td style={tdStyle}>—</td>
                <td style={tdStyle}>—</td>
                <td style={tdStyle}>—</td>
                <td style={tdStyle}>—</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const filtersStyle = {
  display: "flex",
  gap: "12px",
  marginBottom: "16px",
};

const tableWrapperStyle = {
  background: "#ffffff",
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
