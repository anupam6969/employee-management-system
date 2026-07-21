import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { ArrowLeft, Building2, CheckCircle2, ShieldCheck, UserRound } from "lucide-react";
import { motion as Motion } from "framer-motion";
import { useAuth } from "../context/AuthContext";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import { Input } from "../components/ui/Form";
import { notify } from "../lib/notify";

const initialForm = {
  employeeId: "",
  password: ""
};

export default function Auth({ mode = "login" }) {
  const navigate = useNavigate();
  const { user, login } = useAuth();
  const [form, setForm] = useState(initialForm);
  const [submitting, setSubmitting] = useState(false);
  const [loginRole, setLoginRole] = useState("");

  if (user) return <Navigate to="/dashboard" replace />;
  if (mode !== "login") return <Navigate to="/login" replace />;

  const handleChange = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);

    try {
      await login({ employeeId: form.employeeId, password: form.password, role: loginRole });
      navigate("/dashboard");
    } catch (err) {
      const serverData = err.response?.data;
      const serverMessage = serverData?.message || (typeof serverData === "string" ? serverData : "");
      const validationErrors = Array.isArray(serverData?.errors) ? serverData.errors.join(" ") : "";
      notify.error(validationErrors || serverMessage || "Unable to continue right now.");
    } finally {
      setSubmitting(false);
    }
  };

  const chooseLoginRole = (role) => {
    setLoginRole(role);
    setForm((current) => ({ ...current, employeeId: "", password: "" }));
  };

  const resetLoginRole = () => {
    setLoginRole("");
  };

  const roleLabel = loginRole === "admin" ? "Admin" : "Employee";

  return (
    <div className="min-h-screen bg-paper px-4 py-10 text-ink">
      <div className="mx-auto grid min-h-[calc(100vh-5rem)] w-full max-w-6xl items-center gap-8 lg:grid-cols-[1.05fr_0.95fr]">
        <Motion.section initial={{ opacity: 0, x: -18 }} animate={{ opacity: 1, x: 0 }} className="rounded-lg border border-line bg-paper p-8 text-ink shadow-none sm:p-10">
          <div className="flex h-12 w-12 items-center justify-center rounded-md bg-accent text-ink">
            <Building2 size={22} aria-hidden="true" />
          </div>
          <p className="ledger-eyebrow mt-8">Employee Suite · Badge Access</p>
          <h1 className="mt-4 max-w-xl text-4xl font-medium tracking-tight md:text-5xl">
            Run people operations from a calm, connected workspace.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-muted">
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
                <span className="flex h-11 w-11 items-center justify-center rounded-md border border-line bg-paper text-accent">
                  <ShieldCheck size={20} aria-hidden="true" />
                </span>
                <div>
                  <p className="ledger-eyebrow">Welcome back</p>
                  <h2 className="text-2xl font-medium tracking-tight text-ink">Choose your login portal</h2>
                </div>
              </div>

              <p className="mt-5 text-sm leading-6 text-muted">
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
              <span className="flex h-11 w-11 items-center justify-center rounded-md border border-line bg-paper text-accent">
                <ShieldCheck size={20} aria-hidden="true" />
              </span>
              <div>
                <p className="ledger-eyebrow">Welcome back</p>
                <h2 className="text-2xl font-medium tracking-tight text-ink">{roleLabel} Login</h2>
              </div>
            </div>

            <button type="button" onClick={resetLoginRole} className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-accent transition hover:text-accent">
              <ArrowLeft size={16} />
              Change login type
            </button>

            <div className="mt-8 space-y-4">
              <Input label={`${roleLabel} ID`} name="employeeId" value={form.employeeId} onChange={handleChange} placeholder="Enter your Id" />
              <Input label="Password" name="password" type="password" value={form.password} onChange={handleChange} placeholder="Enter your password" />
            </div>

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
    <button type="button" onClick={onClick} className="rounded-lg border border-line bg-card p-5 text-left shadow-none transition hover:border-accent hover:bg-paper">
      <span className="flex h-11 w-11 items-center justify-center rounded-md border border-line bg-paper text-accent">
        <Icon size={20} aria-hidden="true" />
      </span>
      <span className="mt-4 block font-medium text-ink">{title}</span>
      <span className="mt-2 block text-sm leading-5 text-muted">{detail}</span>
    </button>
  );
}

function Feature({ title, detail }) {
  return (
    <div className="rounded-lg border border-line bg-card p-4">
      <CheckCircle2 className="text-accent" size={18} aria-hidden="true" />
      <p className="mt-3 font-medium">{title}</p>
      <p className="mt-2 text-sm leading-5 text-muted">{detail}</p>
    </div>
  );
}
