"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { CircleAlert, CircleCheck, Info, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useHasMounted } from "@/hooks/use-has-mounted";
import { cn } from "@/lib/utils";

export type ToastVariant = "success" | "error" | "info";

export interface ToastOptions {
  title: string;
  description?: string;
  variant?: ToastVariant;
  /** Durasi tampil dalam milidetik. Default 4500 ms. */
  duration?: number;
}

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
  duration: number;
}

interface ToastContextValue {
  toast: (options: ToastOptions) => void;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const variantStyles: Record<
  ToastVariant,
  { icon: typeof Info; iconClassName: string; accent: string }
> = {
  success: {
    icon: CircleCheck,
    iconClassName: "bg-success/10 text-success",
    accent: "before:bg-success",
  },
  error: {
    icon: CircleAlert,
    iconClassName: "bg-danger/10 text-danger",
    accent: "before:bg-danger",
  },
  info: {
    icon: Info,
    iconClassName: "bg-primary/10 text-primary",
    accent: "before:bg-primary",
  },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const mounted = useHasMounted();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const counterRef = useRef(0);
  const timersRef = useRef(new Map<string, number>());

  const dismiss = useCallback((id: string) => {
    const timer = timersRef.current.get(id);

    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }

    setToasts((current) => current.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (options: ToastOptions) => {
      counterRef.current += 1;

      const item: ToastItem = {
        id: `${Date.now()}-${counterRef.current}`,
        title: options.title,
        description: options.description,
        variant: options.variant ?? "info",
        duration: options.duration ?? 4_500,
      };

      setToasts((current) => [...current.slice(-3), item]);

      const timer = window.setTimeout(() => dismiss(item.id), item.duration);
      timersRef.current.set(item.id, timer);
    },
    [dismiss],
  );

  useEffect(() => {
    const timers = timersRef.current;

    return () => {
      for (const timer of timers.values()) {
        window.clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const value = useMemo(() => ({ toast, dismiss }), [toast, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {mounted && toasts.length > 0
        ? createPortal(
            <div className="pointer-events-none fixed inset-x-4 bottom-4 z-[80] flex flex-col items-end gap-2 sm:left-auto sm:w-full sm:max-w-sm">
              {toasts.map((item) => {
                const style = variantStyles[item.variant];
                const Icon = style.icon;

                return (
                  <div
                    key={item.id}
                    role={item.variant === "error" ? "alert" : "status"}
                    className={cn(
                      "pointer-events-auto relative flex w-full animate-[toast-in_180ms_ease-out] items-start gap-3 overflow-hidden rounded-lg border border-border bg-card p-4 pl-5 shadow-[0_12px_32px_-8px_rgba(41,34,30,0.24)] before:absolute before:inset-y-0 before:left-0 before:w-1",
                      style.accent,
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-8 shrink-0 items-center justify-center rounded-md",
                        style.iconClassName,
                      )}
                    >
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold leading-5">
                        {item.title}
                      </p>
                      {item.description ? (
                        <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                          {item.description}
                        </p>
                      ) : null}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="-mr-1 -mt-1 size-7 shrink-0 text-muted-foreground"
                      onClick={() => dismiss(item.id)}
                      aria-label="Tutup notifikasi"
                    >
                      <X aria-hidden="true" />
                    </Button>
                  </div>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);

  if (!context) {
    throw new Error("useToast harus dipakai di dalam ToastProvider.");
  }

  return context;
}
