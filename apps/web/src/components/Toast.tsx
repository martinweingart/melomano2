import { createContext, type ReactNode, useCallback, useContext, useRef, useState } from "react";

interface Toast {
  id: number;
  text: string;
  error?: boolean;
}

type Notify = (text: string, options?: { error?: boolean }) => void;

const ToastContext = createContext<Notify | null>(null);

/** Short messages above the player bar ("Agregada a «Rock»"), hidden after a few seconds. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const notify = useCallback<Notify>((text, options) => {
    const id = nextId.current++;
    setToasts((current) => [...current.slice(-2), { id, text, error: options?.error }]);
    setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), 4000);
  }, []);

  return (
    <ToastContext value={notify}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-24 z-40 flex flex-col items-center gap-2 px-4"
      >
        {toasts.map((toast) => (
          <p
            key={toast.id}
            className={`rounded-full px-4 py-2 text-sm shadow-lg ${
              toast.error ? "bg-red-600 text-white" : "bg-text text-bg"
            }`}
          >
            {toast.text}
          </p>
        ))}
      </div>
    </ToastContext>
  );
}

export function useToast(): Notify {
  const notify = useContext(ToastContext);
  if (!notify) throw new Error("useToast must be used inside ToastProvider");
  return notify;
}
