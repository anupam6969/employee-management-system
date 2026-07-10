import axios from "axios";
import { getApiErrorMessage, notify } from "./notify";
import { notifyAttendanceChanged } from "./attendanceEvents";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
  withCredentials: true
});

const sessionExpiredEvent = "ems:session-expired";
let refreshRequest = null;

const notifySessionExpired = () => {
  if (typeof window !== "undefined") {
    notify.warning("Session expired. Please log in again.", { id: "session-expired" });
    window.dispatchEvent(new Event(sessionExpiredEvent));
  }
};

api.interceptors.response.use(
  (response) => {
    const method = String(response.config?.method || "get").toLowerCase();
    const path = String(response.config?.url || "").split("?")[0];
    const changesAttendance = method !== "get" && (
      (path.startsWith("/attendance") && path !== "/attendance/face/enroll") ||
      path === "/rfid/scan"
    );

    if (changesAttendance) {
      notifyAttendanceChanged({ method, path, record: response.data?.record || response.data?.attendance || response.data });
    }

    return response;
  },
  async (error) => {
    const originalRequest = error.config;

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !originalRequest.url?.includes("/auth/refresh") &&
      !originalRequest.url?.includes("/auth/login") &&
      !originalRequest.url?.includes("/auth/register")
    ) {
      originalRequest._retry = true;
      try {
        refreshRequest ||= api.post("/auth/refresh", undefined, { silentToast: true }).finally(() => {
          refreshRequest = null;
        });
        await refreshRequest;
        return api(originalRequest);
      } catch {
        notifySessionExpired();
        if (error.response) {
          error.response.data = { message: "Session expired. Please log in again." };
        } else {
          error.message = "Session expired. Please log in again.";
        }
        originalRequest.silentToast = true;
      }
    }

    if (!error.config?.silentToast && !error.config?._toastShown) {
      if (error.config) error.config._toastShown = true;
      const message = getApiErrorMessage(error);
      const status = error.response?.status;
      if (status === 409 || status === 422) notify.warning(message);
      else notify.error(message);
    }

    return Promise.reject(error);
  }
);

export { sessionExpiredEvent };
export default api;
