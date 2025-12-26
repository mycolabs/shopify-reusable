import { useEffect, useState } from "react";
import { toast, type ToastEvent } from "../lib/toast";

export function ToastHost() {
  const [items, setItems] = useState<ToastEvent[]>([]);

  useEffect(() => {
    return toast.subscribe((evt) => {
      setItems((prev) => [...prev, evt]);
      setTimeout(() => {
        setItems((prev) => prev.filter((x) => x.id !== evt.id));
      }, 3000);
    });
  }, []);

  if (items.length === 0) return null;

  return (
    <div
      style={{
        position: "fixed",
        top: 16,
        right: 16,
        display: "flex",
        flexDirection: "column",
        gap: 10,
        zIndex: 9999,
      }}
    >
      {items.map((t) => (
        <div
          key={t.id}
          style={{
            minWidth: 240,
            padding: "10px 12px",
            borderRadius: 10,
            border: t.type === "success" ? "1px solid #86efac" : "1px solid #f5c2c7",
            background: t.type === "success" ? "#d1fae5" : "#f8d7da",
            color: t.type === "success" ? "#065f46" : "#842029",
            boxShadow: "0 10px 24px rgba(0,0,0,0.12)",
          }}
          role="alert"
        >
          {t.message}
        </div>
      ))}
    </div>
  );
}

