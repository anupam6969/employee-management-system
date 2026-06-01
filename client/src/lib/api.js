import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
  withCredentials: true
});

const sessionExpiredEvent = "ems:session-expired";
let refreshRequest = null;

const notifySessionExpired = () => {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(sessionExpiredEvent));
  }
};

api.interceptors.response.use(
  (response) => response,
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
        refreshRequest ||= api.post("/auth/refresh").finally(() => {
          refreshRequest = null;
        });
        await refreshRequest;
        return api(originalRequest);
      } catch {
        notifySessionExpired();
        error.response.data = { message: "Session expired. Please log in again." };
      }
    }

    return Promise.reject(error);
  }
);

export { sessionExpiredEvent };
export default api;
