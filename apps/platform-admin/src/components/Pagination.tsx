import { computePaginationMeta, getOffset } from "../lib/pagination";

type PaginationProps = {
  total: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
};

export function Pagination({ total, page, pageSize, onPageChange }: PaginationProps) {
  const meta = computePaginationMeta(total, page, pageSize);
  const start = getOffset(page, pageSize) + 1;
  const end = Math.min(getOffset(page, pageSize) + pageSize, total);

  if (total === 0) return null;

  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        marginTop: "16px",
      }}
    >
      <div style={{ color: "#6b7280", fontSize: "14px" }}>
        Showing {start} to {end} of {total}
      </div>
      <div style={{ display: "flex", gap: "8px" }}>
        <button
          disabled={page === 1}
          onClick={() => onPageChange(page - 1)}
          style={{
            padding: "8px 12px",
            border: "1px solid #d1d5db",
            background: page === 1 ? "#e5e7eb" : "#ffffff",
            cursor: page === 1 ? "not-allowed" : "pointer",
            opacity: page === 1 ? 0.5 : 1,
            borderRadius: "4px",
          }}
        >
          Previous
        </button>
        <span style={{ padding: "8px 12px", display: "flex", alignItems: "center" }}>
          Page {page} of {meta.totalPages}
        </span>
        <button
          disabled={page >= meta.totalPages}
          onClick={() => onPageChange(page + 1)}
          style={{
            padding: "8px 12px",
            border: "1px solid #d1d5db",
            background: page >= meta.totalPages ? "#e5e7eb" : "#ffffff",
            cursor: page >= meta.totalPages ? "not-allowed" : "pointer",
            opacity: page >= meta.totalPages ? 0.5 : 1,
            borderRadius: "4px",
          }}
        >
          Next
        </button>
      </div>
    </div>
  );
}

