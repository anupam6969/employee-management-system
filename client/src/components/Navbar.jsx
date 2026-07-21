import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion as Motion } from "framer-motion";
import { Bell, ChevronDown, KeyRound, LogOut, Menu, MessageSquare, Moon, Search, Sun, UserRound } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api from "../lib/api";
import Avatar from "./ui/Avatar";
import Button from "./ui/Button";
import { Input } from "./ui/Form";
import Modal from "./ui/Modal";
import { getProfileImageUrl } from "../lib/assetUrl";
import LanguageSwitcher from "./LanguageSwitcher";
import { notify } from "../lib/notify";

const titles = {
  "/dashboard": "Dashboard",
  "/profile": "Employee Profile",
  "/admin": "Admin Command Center",
  "/attendance": "Attendance",
  "/tasks": "Tasks",
  "/payroll": "Payroll",
  "/reports": "Reports",
  "/leaves": "Leave Management",
  "/leave-management": "Leave Management",
  "/documents": "Documents",
  "/chat": "Chat",
  "/meetings": "Meetings",
  "/employees": "Employees"
};

export default function Navbar({ onMenuClick, sidebarCollapsed = false }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user, logout } = useAuth();
  const [dark, setDark] = useState(() => localStorage.getItem("ems-theme") === "dark");
  const [profileOpen, setProfileOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: ""
  });
  const [passwordSaving, setPasswordSaving] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("ems-theme", dark ? "dark" : "light");
  }, [dark]);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const openPasswordModal = () => {
    setProfileOpen(false);
    setPasswordOpen(true);
    setPasswordForm({
      currentPassword: "",
      newPassword: "",
      confirmPassword: ""
    });
  };

  const closePasswordModal = () => {
    if (passwordSaving) return;
    setPasswordOpen(false);
  };

  const handlePasswordSubmit = async (event) => {
    event.preventDefault();
    setPasswordSaving(true);
    try {
      const { data } = await api.put("/auth/change-password", passwordForm);
      notify.success(data?.message || "Password changed successfully.");
      setPasswordForm({
        currentPassword: "",
        newPassword: "",
        confirmPassword: ""
      });
    } catch {
      // API errors are surfaced by the global notification interceptor.
    } finally {
      setPasswordSaving(false);
    }
  };

  const updatePasswordForm = (field) => (event) => {
    setPasswordForm((current) => ({ ...current, [field]: event.target.value }));
  };

  return (
    <>
      <header className={`fixed left-0 right-0 top-0 z-30 border-b border-line bg-paper/95 px-4 py-3 backdrop-blur-xl transition-all duration-300 sm:px-6 lg:px-8 ${sidebarCollapsed ? "lg:left-24" : "lg:left-72"}`}>
        <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <button type="button" onClick={onMenuClick} className="rounded-md p-2 text-muted hover:bg-card lg:hidden" aria-label="Open navigation">
            <Menu size={20} />
          </button>
          <div>
            <p className="ledger-eyebrow">Employee Portal</p>
            <h1 className="truncate text-lg font-medium text-ink">{titles[pathname] || "Workspace"}</h1>
          </div>
        </div>

        <div className="hidden min-w-0 max-w-md flex-1 items-center gap-2 rounded-md border border-line bg-card px-3 py-2 shadow-none md:flex">
          <Search size={16} className="text-faint" aria-hidden="true" />
          <input className="w-full bg-transparent text-sm text-ink placeholder:text-faint" placeholder="Search people, tasks, reports" aria-label="Global search" />
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <div className="hidden sm:block">
            <LanguageSwitcher />
          </div>
          <Link to="/chat" className="hidden h-11 w-11 items-center justify-center rounded-md border border-line bg-card text-muted shadow-none transition hover:text-accent sm:flex" aria-label="Messages">
            <MessageSquare size={18} />
          </Link>
          <button type="button" onClick={() => setDark((value) => !value)} className="flex h-11 w-11 items-center justify-center rounded-md border border-line bg-card text-muted shadow-none transition hover:text-accent" aria-label="Toggle dark mode">
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button className="relative flex h-11 w-11 items-center justify-center rounded-md border border-line bg-card text-muted shadow-none transition hover:text-accent" aria-label="Notifications">
            <Bell size={18} />
            <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-sm bg-accent" />
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setProfileOpen((value) => !value)}
              className="flex items-center gap-2 rounded-md border border-line bg-card p-1.5 pr-2 text-left shadow-none transition hover:border-accent"
              aria-expanded={profileOpen}
              aria-label="Open profile menu"
            >
              <Avatar name={user?.name} src={getProfileImageUrl(user)} />
              <div className="hidden max-w-36 text-right sm:block">
                <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{user?.name}</p>
                <p className="truncate text-xs capitalize text-slate-500 dark:text-slate-400">{user?.role}</p>
              </div>
              <ChevronDown size={16} className={`hidden text-slate-400 transition sm:block ${profileOpen ? "rotate-180" : ""}`} />
            </button>
            <AnimatePresence>
              {profileOpen && (
                <Motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.98 }}
                  transition={{ duration: 0.16, ease: "easeOut" }}
                  className="absolute right-0 mt-3 w-64 rounded-md border border-line bg-card p-2 shadow-none"
                >
                  <div className="border-b border-line px-3 py-3">
                    <p className="font-medium text-ink">{user?.name || "Team Member"}</p>
                    <p className="mt-1 text-sm text-muted">{user?.email || user?.department || "Employee workspace"}</p>
                  </div>
                  <Link onClick={() => setProfileOpen(false)} to="/profile" className="mt-2 flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white">
                    <UserRound size={16} /> Employee profile
                  </Link>
                  <button type="button" onClick={openPasswordModal} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white">
                    <KeyRound size={16} /> Manage password
                  </button>
                  <button onClick={handleLogout} className="mt-1 flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10">
                    <LogOut size={16} /> Logout
                  </button>
                </Motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
        </div>
      </header>

      <Modal
        open={passwordOpen}
        title="Manage password"
        description="Change your login password using your current password."
        onClose={closePasswordModal}
      >
        <form onSubmit={handlePasswordSubmit} className="space-y-4">
          <Input label="Current password" type="password" autoComplete="current-password" value={passwordForm.currentPassword} onChange={updatePasswordForm("currentPassword")} />
          <Input label="New password" type="password" autoComplete="new-password" hint="Use at least 8 characters." value={passwordForm.newPassword} onChange={updatePasswordForm("newPassword")} />
          <Input label="Confirm password" type="password" autoComplete="new-password" value={passwordForm.confirmPassword} onChange={updatePasswordForm("confirmPassword")} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" disabled={passwordSaving} onClick={closePasswordModal}>Cancel</Button>
            <Button type="submit" disabled={passwordSaving} icon={KeyRound}>{passwordSaving ? "Saving..." : "Change password"}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
