import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion as Motion } from "framer-motion";
import {
  Calendar,
  ChevronLeft,
  ClipboardCheck,
  Home,
  LayoutGrid,
  MessageSquare,
  Plane,
  ShieldCheck,
  UserRound,
  Users,
  WalletCards,
  X,
  ListTodo
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import Avatar from "./ui/Avatar";
import { getProfileImageUrl } from "../lib/assetUrl";

const employeeSections = [
  {
    label: "Workspace",
    items: [
      { name: "Dashboard", path: "/dashboard", icon: Home },
      { name: "Attendance", path: "/attendance", icon: ClipboardCheck },
      { name: "Leaves", path: "/leaves", icon: Plane },
      { name: "Tasks", path: "/tasks", icon: ListTodo },
      { name: "Payroll", path: "/payroll", icon: WalletCards }
    ]
  },
  {
    label: "People",
    items: [
      { name: "Chat", path: "/chat", icon: MessageSquare },
      { name: "Meetings", path: "/meetings", icon: Calendar }
    ]
  }
];

const adminSections = [
  {
    label: "Command",
    items: [
      { name: "Dashboard", path: "/admin", icon: ShieldCheck },
      { name: "Employees", path: "/employees", icon: Users },
      { name: "Attendance", path: "/attendance", icon: ClipboardCheck },
      { name: "Leave Management", path: "/leave-management", icon: Plane },
      { name: "Payroll", path: "/payroll", icon: WalletCards },
      { name: "Projects", path: "/projects", icon: ListTodo }
    ]
  },
  {
    label: "Operations",
    items: [
      { name: "Chat", path: "/chat", icon: MessageSquare },
      { name: "Meetings", path: "/meetings", icon: Calendar },
      // { name: "Notifications", path: "/admin#notifications", icon: MessageSquare }
    ]
  }
];

export default function Sidebar({ mobileOpen, onMobileClose, collapsed, onCollapsedChange }) {
  return (
    <>
      <aside className={`fixed inset-y-0 left-0 z-40 hidden border-r border-ink bg-ink shadow-none transition-all duration-300 lg:block ${collapsed ? "w-24" : "w-72"}`}>
        <SidebarContent collapsed={collapsed} onCollapsedChange={onCollapsedChange} />
      </aside>

      <AnimatePresence>
        {mobileOpen && (
          <Motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm lg:hidden" onClick={onMobileClose}>
            <Motion.aside
              initial={{ x: -320 }}
              animate={{ x: 0 }}
              exit={{ x: -320 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className="h-full w-80 max-w-[86vw] border-r border-ink bg-ink p-4 shadow-none"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="mb-4 flex items-center justify-between">
                <Brand />
                <button onClick={onMobileClose} className="rounded-md p-2 text-[var(--sidebar-inactive-text)] hover:bg-white/5" aria-label="Close navigation">
                  <X size={18} />
                </button>
              </div>
              <SidebarNav collapsed={false} onNavigate={onMobileClose} />
            </Motion.aside>
          </Motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function SidebarContent({ collapsed, onCollapsedChange }) {
  return (
    <div className="flex h-full flex-col p-4">
      <div className="flex items-center justify-between">
        <Brand collapsed={collapsed} />
        <button
          type="button"
          onClick={() => onCollapsedChange(!collapsed)}
          className="hidden rounded-md p-2 text-[var(--sidebar-inactive-text)] hover:bg-white/5 lg:inline-flex"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          <ChevronLeft size={18} className={`transition ${collapsed ? "rotate-180" : ""}`} />
        </button>
      </div>
      <SidebarNav collapsed={collapsed} />
    </div>
  );
}

function Brand({ collapsed = false }) {
  return (
    <Link to="/dashboard" className={`flex items-center gap-3 ${collapsed ? "justify-center" : ""}`}>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent text-ink shadow-none">
        <LayoutGrid size={20} aria-hidden="true" />
      </span>
      {!collapsed && (
        <span>
          <span className="block text-base font-medium tracking-tight text-paper">Computing-Mind</span>
          <span className="block text-xs text-[var(--sidebar-inactive-text)]">Employee OS</span>
        </span>
      )}
    </Link>
  );
}

function SidebarNav({ collapsed, onNavigate }) {
  const { pathname, hash } = useLocation();
  const { user } = useAuth();
  const role = String(user?.role || "").trim().toLowerCase();
  const sections = role === "admin" ? adminSections : employeeSections;

  return (
    <div className="mt-8 flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto pr-1">
        {sections.map((section) => (
          <nav key={section.label} aria-label={section.label}>
            {!collapsed && <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.09em] text-[var(--sidebar-inactive-text)]">{section.label}</p>}
            <div className="space-y-1">
              {section.items.map((item) => {
                const [path, itemHash] = item.path.split("#");
                const active = pathname === path && (itemHash ? hash === `#${itemHash}` : !hash);
                return (
                  <Link
                    key={item.name}
                    to={item.path}
                    onClick={onNavigate}
                    className={`group relative flex items-center gap-3 rounded-md border-l-2 px-3 py-2.5 text-sm font-medium transition ${
                      active
                        ? "border-accent bg-white/5 text-[var(--sidebar-active-text)]"
                        : "border-transparent text-[var(--sidebar-inactive-text)] hover:bg-white/5 hover:text-[var(--sidebar-active-text)]"
                    } ${collapsed ? "justify-center" : ""}`}
                    title={collapsed ? item.name : undefined}
                  >
                    <item.icon size={18} aria-hidden="true" />
                    {!collapsed && <span>{item.name}</span>}
                  </Link>
                );
              })}
            </div>
          </nav>
        ))}
      </div>

      <div className={`mt-6 rounded-md border border-white/10 bg-white/5 p-3 ${collapsed ? "px-2" : ""}`}>
        <div className={`flex items-center gap-3 ${collapsed ? "justify-center" : ""}`}>
          <Avatar name={user?.name} src={getProfileImageUrl(user)} size="md" />
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-paper">{user?.name || "Team Member"}</p>
              <p className="truncate text-xs capitalize text-[var(--sidebar-inactive-text)]">{user?.department || user?.role || "Workspace"}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
