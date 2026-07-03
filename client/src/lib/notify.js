const toastListeners = new Set();
const confirmationListeners = new Set();
const activeToastKeys = new Map();

const emitToast = (event) => toastListeners.forEach((listener) => listener(event));

const createToast = (type, message, options = {}) => {
  const text = String(message || "Something went wrong.").trim();
  const key = options.id || `${type}:${text}`;
  const existingId = activeToastKeys.get(key);

  if (existingId) return existingId;

  const id = options.id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  activeToastKeys.set(key, id);
  emitToast({
    action: "add",
    toast: {
      id,
      key,
      type,
      message: text,
      description: options.description || "",
      duration: options.duration ?? (type === "loading" ? 0 : 4200)
    }
  });
  return id;
};

const dismiss = (id) => emitToast({ action: "dismiss", id });

const release = (key) => activeToastKeys.delete(key);

const update = (id, type, message, options = {}) => {
  emitToast({ action: "update", id, toast: { type, message, duration: options.duration ?? 4200, description: options.description || "" } });
};

export const notify = {
  success: (message, options) => createToast("success", message, options),
  error: (message, options) => createToast("error", message, options),
  warning: (message, options) => createToast("warning", message, options),
  info: (message, options) => createToast("info", message, options),
  loading: (message, options) => createToast("loading", message, options),
  dismiss,
  promise: async (promise, messages = {}) => {
    const id = createToast("loading", messages.loading || "Please wait...", { id: messages.id });
    try {
      const result = await promise;
      update(id, "success", typeof messages.success === "function" ? messages.success(result) : messages.success || "Completed successfully.");
      return result;
    } catch (error) {
      const fallback = error.response?.data?.message || error.message || "Request failed.";
      update(id, "error", typeof messages.error === "function" ? messages.error(error) : messages.error || fallback);
      throw error;
    }
  }
};

export const subscribeToToasts = (listener) => {
  toastListeners.add(listener);
  return () => toastListeners.delete(listener);
};

export const releaseToastKey = release;

export const confirmAction = (options = {}) => new Promise((resolve) => {
  const request = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: options.title || "Confirm action",
    description: options.description || "Are you sure you want to continue?",
    confirmLabel: options.confirmLabel || "Confirm",
    cancelLabel: options.cancelLabel || "Cancel",
    tone: options.tone || "danger",
    resolve
  };
  confirmationListeners.forEach((listener) => listener(request));
});

export const subscribeToConfirmations = (listener) => {
  confirmationListeners.add(listener);
  return () => confirmationListeners.delete(listener);
};

export const getApiErrorMessage = (error, fallback = "Request failed. Please try again.") => {
  const data = error?.response?.data;
  if (Array.isArray(data?.errors) && data.errors.length) return data.errors.join(" ");
  if (typeof data?.message === "string" && data.message.trim()) return data.message;
  if (typeof data === "string" && data.trim()) return data;
  if (!error?.response) return "Unable to reach the server. Check your connection and try again.";
  return fallback;
};
