import { useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import { cn } from "../lib/utils";

export interface ToastMessage {
  id: number;
  text: string;
  variant?: "success" | "error" | "info";
}

export function Toast({
  toast,
  onDismiss,
}: {
  toast: ToastMessage | null;
  onDismiss: () => void;
}) {
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(onDismiss, 3200);
    return () => clearTimeout(timer);
  }, [toast, onDismiss]);

  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          key={toast.id}
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[60] max-w-sm w-[calc(100%-2rem)]"
        >
          <div
            className={cn(
              "flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-xl border text-sm font-medium bg-surface",
              toast.variant === "error"
                ? "border-error/40 text-error"
                : toast.variant === "success"
                  ? "border-success/40 text-success"
                  : "border-primary/40 text-text-primary",
            )}
          >
            {toast.variant === "error" ? (
              <AlertCircle size={18} className="shrink-0" />
            ) : toast.variant === "success" ? (
              <CheckCircle2 size={18} className="shrink-0" />
            ) : (
              <Info size={18} className="shrink-0 text-primary" />
            )}
            <span className="flex-1 text-text-primary">{toast.text}</span>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss notification"
              className="p-1 text-text-secondary hover:text-text-primary rounded-lg"
            >
              <X size={14} />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
