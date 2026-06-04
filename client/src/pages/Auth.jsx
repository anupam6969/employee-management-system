import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { ArrowLeft, Building2, CheckCircle2, ShieldCheck, UserRound } from "lucide-react";
import { motion as Motion } from "framer-motion";
import { useAuth } from "../context/AuthContext";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import { Input } from "../components/ui/Form";

const initialForm = {
  employeeId: "",
  password: ""
};

export default function Auth({ mode = "login" }) {
  const navigate = useNavigate();
  const { user, login } = useAuth();
  const [form, setForm] = useState(initialForm);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [loginRole, setLoginRole] = useState("");

  if (user) return <Navigate to="/dashboard" replace />;
  if (mode !== "login") return <Navigate to="/login" replace />;

  const handleChange = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      await login({ employeeId: form.employeeId, password: form.password, role: loginRole });
      navigate("/dashboard");
    } catch (err) {
      const serverData = err.response?.data;
      const serverMessage = serverData?.message || (typeof serverData === "string" ? serverData : "");
      const validationErrors = Array.isArray(serverData?.errors) ? serverData.errors.join(" ") : "";
      setError(validationErrors || serverMessage || "Unable to continue right now.");
    } finally {
      setSubmitting(false);
    }
  };

  const chooseLoginRole = (role) => {
    setLoginRole(role);
    setError("");
    setForm((current) => ({ ...current, employeeId: "", password: "" }));
  };

  const resetLoginRole = () => {
    setLoginRole("");
    setError("");
  };

  const roleLabel = loginRole === "admin" ? "Admin" : "Employee";

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-10 text-slate-950 dark:bg-slate-950 dark:text-white">
      <div className="mx-auto grid min-h-[calc(100vh-5rem)] w-full max-w-6xl items-center gap-8 lg:grid-cols-[1.05fr_0.95fr]">
        <Motion.section initial={{ opacity: 0, x: -18 }} animate={{ opacity: 1, x: 0 }} className="soft-grid rounded-2xl bg-slate-950 p-8 text-white shadow-lift sm:p-10">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600">
            <Building2 size={22} aria-hidden="true" />
          </div>
          <p className="mt-8 text-sm font-semibold uppercase tracking-[0.18em] text-blue-200">Employee Suite</p>
          <h1 className="mt-4 max-w-xl text-4xl font-semibold tracking-tight md:text-5xl">
            Run people operations from a calm, connected workspace.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-slate-300">
            Profiles, attendance, leave, payroll, documents, and reporting are organized into a production-ready HRMS experience.
          </p>

          <div className="mt-8 grid gap-3 sm:grid-cols-3">
            <Feature title="Role-based" detail="Admin and employee access flows." />
            <Feature title="Operational" detail="Approvals, payroll, reports, and attendance." />
            <Feature title="Scalable" detail="Reusable UI patterns for new modules." />
          </div>
        </Motion.section>

        <Card className="p-8">
          {!loginRole ? (
            <div>
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">
                  <ShieldCheck size={20} aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Welcome back</p>
                  <h2 className="text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">Choose your login portal</h2>
                </div>
              </div>

              <p className="mt-5 text-sm leading-6 text-slate-600 dark:text-slate-400">
                Select the workspace that matches your account access.
              </p>

              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <PortalOption
                  icon={UserRound}
                  title="Employee Login"
                  detail="Access attendance, leave, tasks, payroll, chat, and meetings."
                  onClick={() => chooseLoginRole("employee")}
                />
                <PortalOption
                  icon={ShieldCheck}
                  title="Admin Login"
                  detail="Manage employees, attendance, projects, payroll, and operations."
                  onClick={() => chooseLoginRole("admin")}
                />
              </div>
            </div>
          ) : (
          <form onSubmit={handleSubmit}>
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">
                <ShieldCheck size={20} aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Welcome back</p>
                <h2 className="text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">{roleLabel} Login</h2>
              </div>
            </div>

            <button type="button" onClick={resetLoginRole} className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-blue-600 transition hover:text-blue-700 dark:text-blue-400">
              <ArrowLeft size={16} />
              Change login type
            </button>

            <div className="mt-8 space-y-4">
              <Input label={`${roleLabel} ID`} name="employeeId" value={form.employeeId} onChange={handleChange} placeholder="Enter your Id" />
              <Input label="Password" name="password" type="password" value={form.password} onChange={handleChange} placeholder="Enter your password" />
            </div>

            {error && <div className="mt-4 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-600 dark:bg-red-500/10 dark:text-red-300">{error}</div>}

            <Button type="submit" disabled={submitting} className="mt-6 w-full">
              {submitting ? "Please wait..." : "Login"}
            </Button>
          </form>
          )}
        </Card>
      </div>
    </div>
  );
}

function PortalOption({ icon, title, detail, onClick }) {
  const Icon = icon;
  return (
    <button type="button" onClick={onClick} className="rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:border-blue-300 hover:bg-blue-50/70 hover:shadow-soft dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500/50 dark:hover:bg-blue-500/10">
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">
        <Icon size={20} aria-hidden="true" />
      </span>
      <span className="mt-4 block font-semibold text-slate-950 dark:text-white">{title}</span>
      <span className="mt-2 block text-sm leading-5 text-slate-500 dark:text-slate-400">{detail}</span>
    </button>
  );
}

function Feature({ title, detail }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
      <CheckCircle2 className="text-blue-300" size={18} aria-hidden="true" />
      <p className="mt-3 font-semibold">{title}</p>
      <p className="mt-2 text-sm leading-5 text-slate-300">{detail}</p>
    </div>
  );
}
