type ToastType = "error" | "success";

export type ToastEvent = {
  id: string;
  type: ToastType;
  message: string;
};

type Listener = (evt: ToastEvent) => void;

const listeners = new Set<Listener>();

export const toast = {
  error(message: string) {
    const evt: ToastEvent = {
      id: crypto.randomUUID(),
      type: "error",
      message,
    };
    for (const l of listeners) l(evt);
  },
  success(message: string) {
    const evt: ToastEvent = {
      id: crypto.randomUUID(),
      type: "success",
      message,
    };
    for (const l of listeners) l(evt);
  },
  subscribe(listener: Listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

