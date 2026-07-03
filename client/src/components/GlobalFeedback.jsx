import { useEffect, useState } from "react";
import { AnimatePresence, motion as Motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Info, LoaderCircle, X, XCircle } from "lucide-react";
import Button from "./ui/Button";
import { releaseToastKey, subscribeToConfirmations, subscribeToToasts } from "../lib/notify";

const toastTheme = {
  success: { icon: CheckCircle2, iconClass: "text-emerald-600", bar: "bg-emerald-500" },
  error: { icon: XCircle, iconClass: "text-rose-600", bar: "bg-rose-500" },
  warning: { icon: AlertTriangle, iconClass: "text-amber-600", bar: "bg-amber-500" },
  info: { icon: Info, iconClass: "text-blue-600", bar: "bg-blue-500" },
  loading: { icon: LoaderCircle, iconClass: "animate-spin text-blue-600", bar: "bg-blue-500" }
};

export default function GlobalFeedback() {
  const [toasts, setToasts] = useState([]);
  const [confirmation, setConfirmation] = useState(null);

  useEffect(() => subscribeToToasts((event) => {
    if (event.action === "add") setToasts((current) => {
      const next = [...current, event.toast];
      next.slice(0, Math.max(0, next.length - 5)).forEach((toast) => releaseToastKey(toast.key));
      return next.slice(-5);
    });
    if (event.action === "dismiss") setToasts((current) => current.filter((toast) => toast.id !== event.id));
    if (event.action === "update") setToasts((current) => current.map((toast) => toast.id === event.id ? { ...toast, ...event.toast } : toast));
  }), []);

  useEffect(() => subscribeToConfirmations(setConfirmation), []);

  const removeToast = (id) => {
    setToasts((current) => {
      const target = current.find((toast) => toast.id === id);
      if (target) releaseToastKey(target.key);
      return current.filter((toast) => toast.id !== id);
    });
  };

  return (
    <>
      <div className="pointer-events-none fixed right-4 top-4 z-[100] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-3 sm:right-6 sm:top-6">
        <AnimatePresence initial={false}>
          {toasts.map((toast) => <ToastItem key={toast.id} toast={toast} onDismiss={() => removeToast(toast.id)} />)}
        </AnimatePresence>
      </div>
      <AnimatePresence>
        {confirmation && <ConfirmationDialog request={confirmation} onClose={setConfirmation} />}
      </AnimatePresence>
    </>
  );
}

function ToastItem({ toast, onDismiss }) {
  const theme = toastTheme[toast.type] || toastTheme.info;
  const Icon = theme.icon;

  useEffect(() => {
    if (!toast.duration) return undefined;
    const timer = setTimeout(onDismiss, toast.duration);
    return () => clearTimeout(timer);
  }, [onDismiss, toast.duration, toast.type, toast.message]);

  return (
    <Motion.div layout initial={{ opacity: 0, x: 40, scale: 0.96 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: 35, scale: 0.96 }} className="pointer-events-auto relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-lift dark:border-slate-700 dark:bg-slate-900">
      <span className={`absolute inset-y-0 left-0 w-1 ${theme.bar}`} />
      <div className="flex items-start gap-3 pl-1">
        <Icon size={20} className={`mt-0.5 shrink-0 ${theme.iconClass}`} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-950 dark:text-white">{toast.message}</p>
          {toast.description && <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{toast.description}</p>}
        </div>
        <button type="button" onClick={onDismiss} aria-label="Dismiss notification" className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"><X size={15} /></button>
      </div>
    </Motion.div>
  );
}

function ConfirmationDialog({ request, onClose }) {
  const finish = (result) => {
    request.resolve(result);
    onClose(null);
  };

  return (
    <Motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm" onMouseDown={(event) => event.target === event.currentTarget && finish(false)}>
      <Motion.div initial={{ opacity: 0, y: 18, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: 0.98 }} role="alertdialog" aria-modal="true" className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-lift dark:border-slate-700 dark:bg-slate-900">
        <span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${request.tone === "danger" ? "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300" : "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300"}`}><AlertTriangle size={20} /></span>
        <h2 className="mt-4 text-xl font-semibold text-slate-950 dark:text-white">{request.title}</h2>
        <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">{request.description}</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={() => finish(false)}>{request.cancelLabel}</Button>
          <Button variant={request.tone === "danger" ? "danger" : "primary"} onClick={() => finish(true)}>{request.confirmLabel}</Button>
        </div>
      </Motion.div>
    </Motion.div>
  );
}
