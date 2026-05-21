import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function EmployeeRoute({ children }) {
  const { user } = useAuth();
  const role = String(user?.role || "").toLowerCase();

  if (["super_admin", "admin", "hr", "manager"].includes(role)) {
    return <Navigate to="/admin" replace />;
  }

  return children;
}
