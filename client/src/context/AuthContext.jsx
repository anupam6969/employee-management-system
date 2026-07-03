import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useDispatch } from "react-redux";
import api, { sessionExpiredEvent } from "../lib/api";
import { clearCredentials, setCredentials } from "../store/authSlice";
import { notify } from "../lib/notify";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const dispatch = useDispatch();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const removeLegacyAuthStorage = useCallback(() => {
    localStorage.removeItem("user");
    localStorage.removeItem("token");
    localStorage.removeItem("refreshToken");
  }, []);

  const persistAuth = useCallback((nextUser) => {
    setUser(nextUser);
    removeLegacyAuthStorage();
    dispatch(setCredentials({ user: nextUser }));
  }, [dispatch, removeLegacyAuthStorage]);

  const clearAuth = useCallback(() => {
    setUser(null);
    removeLegacyAuthStorage();
    dispatch(clearCredentials());
  }, [dispatch, removeLegacyAuthStorage]);

  const updateUser = useCallback((nextUser) => {
    setUser(nextUser);
    removeLegacyAuthStorage();
    dispatch(setCredentials({ user: nextUser }));
  }, [dispatch, removeLegacyAuthStorage]);

  useEffect(() => {
    const bootstrap = async () => {
      try {
        const { data } = await api.get("/auth/me", { silentToast: true });
        persistAuth(data);
      } catch {
        clearAuth();
      } finally {
        setLoading(false);
      }
    };

    bootstrap();
  }, [clearAuth, persistAuth]);

  useEffect(() => {
    window.addEventListener(sessionExpiredEvent, clearAuth);
    return () => window.removeEventListener(sessionExpiredEvent, clearAuth);
  }, [clearAuth]);

  const login = useCallback(async (payload) => {
    const { data } = await api.post("/auth/login", payload);
    persistAuth(data.user);
    notify.success("Login successful.");
    return data.user;
  }, [persistAuth]);

  const register = useCallback(async (payload) => {
    const { data } = await api.post("/auth/register", payload);
    persistAuth(data.user);
    notify.success("Registration successful.");
    return data.user;
  }, [persistAuth]);

  const biometricLogin = useCallback(async (payload) => {
    const { data } = await api.post("/biometric/webauthn/login/verify", payload);
    persistAuth(data.user);
    notify.success("Login successful.");
    return data.user;
  }, [persistAuth]);

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout", undefined, { silentToast: true });
    } catch {
      // Local logout should still complete if the session is already expired.
    }
    clearAuth();
    notify.success("Logged out successfully.");
  }, [clearAuth]);

  const value = useMemo(() => ({
    user,
    loading,
    login,
    biometricLogin,
    register,
    logout,
    setUser: updateUser
  }), [biometricLogin, loading, login, logout, register, updateUser, user]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  return useContext(AuthContext);
}
