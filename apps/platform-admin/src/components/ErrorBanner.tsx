type Props = {
  title?: string;
  message: string;
  hint?: string;
};

export function ErrorBanner({ title = "API error", message, hint }: Props) {
  if (!message) return null;

  return (
    <div
      style={{
        marginBottom: 16,
        padding: "10px 14px",
        borderRadius: 8,
        background: "#f8d7da",
        color: "#842029",
        border: "1px solid #f5c2c7",
        maxWidth: 900,
      }}
      role="alert"
    >
      <strong>{title}:</strong> {message}
      {hint ? (
        <div style={{ fontSize: 12, marginTop: 4, opacity: 0.9 }}>{hint}</div>
      ) : null}
    </div>
  );
}

