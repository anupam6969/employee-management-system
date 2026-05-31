import { useEffect, useMemo, useState } from "react";
import { motion as Motion } from "framer-motion";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import {
  AlertCircle,
  ArrowRight,
  CalendarCheck,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  Download,
  Eye,
  FileText,
  Filter,
  Inbox,
  MessageSquare,
  Plane,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  TimerReset,
  TrendingUp,
  Users,
  X
} from "lucide-react";
import Layout from "../components/Layout";
import api from "../lib/api";
import { getProfileImageUrl } from "../lib/assetUrl";
import { useAuth } from "../context/AuthContext";
import { formatDate } from "../utils/format";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import Card, { SectionHeader } from "../components/ui/Card";
import EmptyState from "../components/ui/EmptyState";
import Skeleton from "../components/ui/Skeleton";
import { Input, Select, Textarea } from "../components/ui/Form";
import { statusTone } from "../utils/statusTone";
import Modal from "../components/ui/Modal";
import getSocket from "../lib/socket";

const initialForm = {
  leaveType: "paid",
  startDate: "",
  endDate: "",
  reason: "",
  emergencyContact: ""
};

const pageMotion = {
  hidden: { opacity: 0, y: 12 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.3, ease: "easeOut", staggerChildren: 0.04 } }
};

const itemMotion = {
  hidden: { opacity: 0, y: 10 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.22, ease: "easeOut" } }
};

export default function Leaves() {
  const { user } = useAuth();
  const [balance, setBalance] = useState(null);
  const [leaves, setLeaves] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState(1);
  const [query] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [dateFilter] = useState("");
  const [message, setMessage] = useState("");
  const [selectedLeave, setSelectedLeave] = useState(null);
  const [adminComment, setAdminComment] = useState("");
  const [activeTab, setActiveTab] = useState("overview");

  const isAdmin = user?.role === "admin";

  const loadData = async () => {
    setLoading(true);
    try {
      if (isAdmin) {
        const [leaveRes, holidayRes] = await Promise.all([
          api.get("/leaves"),
          api.get("/holidays", { params: { all: true } })
        ]);
        setLeaves(leaveRes.data || []);
        setHolidays(holidayRes.data || []);
        setBalance(null);
        return;
      }

      const [balanceRes, leaveRes, holidayRes] = await Promise.all([
        api.get("/leaves/balance"),
        api.get("/leaves"),
        api.get("/holidays", { params: { all: true } })
      ]);
      setBalance(balanceRes.data?.leaveBalance || {});
      setLeaves(leaveRes.data || []);
      setHolidays(holidayRes.data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;

    const requests = isAdmin
      ? [api.get("/leaves"), api.get("/holidays", { params: { all: true } })]
      : [api.get("/leaves/balance"), api.get("/leaves"), api.get("/holidays", { params: { all: true } })];

    Promise.all(requests).then((responses) => {
      if (!active) return;
      if (isAdmin) {
        setLeaves(responses[0].data || []);
        setHolidays(responses[1].data || []);
        setBalance(null);
      } else {
        setBalance(responses[0].data?.leaveBalance || {});
        setLeaves(responses[1].data || []);
        setHolidays(responses[2].data || []);
      }
    }).finally(() => {
      if (active) setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [isAdmin]);

  useEffect(() => {
    const socket = getSocket();

    const handleConnect = () => {
      if (user?._id || user?.id) socket.emit("join", user._id || user.id);
    };

    const handleDisconnect = () => {};

    const handleLeaveUpdate = async (event) => {
      if (event?.leave?._id) {
        setLeaves((current) => upsertLeave(current, event.leave));
        setSelectedLeave((current) => current?._id === event.leave._id ? event.leave : current);
      }

      setMessage(event?.message || "Leave workflow updated in real time.");

      if (!isAdmin) {
        const eventEmployeeId = String(event?.employee?._id || event?.employee?.id || event?.leave?.employee?._id || event?.leave?.employee || "");
        const currentUserId = String(user?._id || user?.id || "");
        if (!eventEmployeeId || eventEmployeeId === currentUserId) {
          try {
            const { data } = await api.get("/leaves/balance");
            setBalance(data?.leaveBalance || {});
          } catch {
            // The leave record still updated; balance refresh can recover on the next load.
          }
        }
      }
    };

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("leave:updated", handleLeaveUpdate);

    if (!socket.connected) socket.connect();
    else handleConnect();

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("leave:updated", handleLeaveUpdate);
    };
  }, [isAdmin, user]);

  const pendingApprovals = leaves.filter((leave) => leave.status === "pending");
  const approvedLeaves = leaves.filter((leave) => leave.status === "approved");
  const rejectedLeaves = leaves.filter((leave) => leave.status === "rejected");
  const displayHolidays = useMemo(() => mergeHolidayData(holidays), [holidays]);
  const upcomingHolidays = displayHolidays.filter((holiday) => new Date(holiday.date) >= startOfToday()).slice(0, 6);
  const employeesOnLeave = approvedLeaves.filter((leave) => isDateInRange(new Date(), leave.startDate, leave.endDate));
  const departments = useMemo(() => Array.from(new Set(leaves.map((leave) => leave.employee?.department).filter(Boolean))), [leaves]);
  const leaveTypes = ["paid", "sick", "casual", "medical", "emergency"];
  const filteredLeaves = useMemo(() => {
    const term = query.trim().toLowerCase();
    return leaves.filter((leave) => {
      const matchesStatus = statusFilter === "all" || leave.status === statusFilter;
      const matchesType = typeFilter === "all" || leave.leaveType === typeFilter;
      const matchesDepartment = departmentFilter === "all" || leave.employee?.department === departmentFilter;
      const matchesDate = !dateFilter || isDateInRange(new Date(dateFilter), leave.startDate, leave.endDate);
      const searchText = [
        leave.employee?.name,
        leave.employee?.employeeId,
        leave.employee?.department,
        leave.employee?.designation,
        leave.leaveType,
        leave.status,
        leave.reason,
        formatDate(leave.startDate),
        formatDate(leave.endDate)
      ].join(" ").toLowerCase();
      return matchesStatus && matchesType && matchesDepartment && matchesDate && (!term || searchText.includes(term));
    });
  }, [leaves, query, statusFilter, typeFilter, departmentFilter, dateFilter]);

  const totalBalance = Object.values(balance || {}).reduce((sum, value) => sum + Number(value || 0), 0);
  const requestedDays = getRequestedDays(form.startDate, form.endDate);
  const calendarDays = buildLeaveCalendar(leaves, displayHolidays);
  const balanceChart = buildBalanceChart(balance);

  const handleApply = async (event) => {
    event.preventDefault();
    if (step < 3) {
      setStep((value) => value + 1);
      return;
    }

    setSubmitting(true);
    setMessage("");
    try {
      await api.post("/leaves", form);
      setForm(initialForm);
      setStep(1);
      setMessage("Leave request submitted. Your approval timeline is now live.");
      await loadData();
    } catch (error) {
      setMessage(error.response?.data?.message || "Unable to submit leave request.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (leaveId, status, comment = adminComment) => {
    if (!isAdmin) return;
    setMessage("");
    const { data } = await api.patch(`/leaves/${leaveId}/status`, { status, adminComment: comment });
    setLeaves((current) => upsertLeave(current, data));
    setSelectedLeave((current) => current?._id === leaveId ? data : current);
    setAdminComment("");
    setMessage(status === "approved" ? "Leave request approved." : "Leave request rejected.");
    await loadData();
  };

  if (!isAdmin) {
    return (
      <EmployeeLeaveWorkspace
        user={user}
        leaves={leaves}
        holidays={upcomingHolidays}
        calendarDays={calendarDays}
        balanceChart={balanceChart}
        totalBalance={totalBalance}
        form={form}
        setForm={setForm}
        step={step}
        setStep={setStep}
        requestedDays={requestedDays}
        submitting={submitting}
        loading={loading}
        message={message}
        selectedLeave={selectedLeave}
        setSelectedLeave={setSelectedLeave}
        onSubmit={handleApply}
      />
    );
  }

  return (
    <Layout>
      <Motion.div variants={pageMotion} initial="hidden" animate="visible" className="leave-page mx-auto max-w-[1600px] space-y-5">
        <PageHeader title="Leave Management" />
        {message && (
          <Motion.div variants={itemMotion} className="rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-700 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-300">
            {message}
          </Motion.div>
        )}

        {loading ? (
          <div className="grid gap-[14px] md:grid-cols-5">
            {Array.from({ length: 5 }).map((_, index) => <Skeleton key={index} className="h-32" />)}
          </div>
        ) : (
          <StatRow
            total={leaves.length}
            pending={pendingApprovals.length}
            approved={approvedLeaves.length}
            rejected={rejectedLeaves.length}
            onLeave={employeesOnLeave.length}
          />
        )}

        <TabBar activeTab={activeTab} setActiveTab={setActiveTab} pendingCount={pendingApprovals.length} />

        <Motion.section variants={itemMotion}>
          {activeTab === "overview" && (
            <CurrentLeaveList leaves={employeesOnLeave} />
          )}

          {activeTab === "requests" && (
            <Card className="border-white/70 bg-white/80 p-5 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/80 sm:p-6">
              <LeaveRequestFilters
                statusFilter={statusFilter}
                setStatusFilter={setStatusFilter}
                typeFilter={typeFilter}
                setTypeFilter={setTypeFilter}
                departmentFilter={departmentFilter}
                setDepartmentFilter={setDepartmentFilter}
                departments={departments}
                leaveTypes={leaveTypes}
                isAdmin={isAdmin}
              />
              <LeaveTable rows={filteredLeaves} user={user} isAdmin={isAdmin} onStatusChange={handleStatusChange} onView={(leave) => { setSelectedLeave(leave); setAdminComment(leave.adminComment || ""); }} />
            </Card>
          )}

          {activeTab === "holidays" && (
            <Card className="border-white/70 bg-white/80 p-5 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/80 sm:p-6">
              <SectionHeader title="Holiday Calendar" actions={<Badge tone="blue">{new Date().toLocaleString(undefined, { month: "long" })}</Badge>} />
              <LeaveCalendar days={calendarDays} />
            </Card>
          )}
        </Motion.section>

        <LeaveDetailsDrawer
          leave={selectedLeave}
          adminComment={adminComment}
          setAdminComment={setAdminComment}
          onClose={() => setSelectedLeave(null)}
          onStatusChange={handleStatusChange}
          isAdmin={isAdmin}
        />
      </Motion.div>
    </Layout>
  );
}

function EmployeeLeaveWorkspace({
  user,
  leaves,
  holidays,
  calendarDays,
  balanceChart,
  totalBalance,
  form,
  setForm,
  step,
  setStep,
  requestedDays,
  submitting,
  loading,
  message,
  selectedLeave,
  setSelectedLeave,
  onSubmit
}) {
  const [tab, setTab] = useState("overview");
  const pending = leaves.filter((leave) => leave.status === "pending").length;
  const approved = leaves.filter((leave) => leave.status === "approved").length;
  const rejected = leaves.filter((leave) => leave.status === "rejected").length;

  return (
    <Layout>
      <Motion.div variants={pageMotion} initial="hidden" animate="visible" className="mx-auto w-full max-w-[1600px] space-y-5">
        <Motion.section variants={itemMotion} className="overflow-hidden rounded-2xl bg-gradient-to-r from-slate-950 via-blue-700 to-emerald-600 p-6 text-white shadow-soft sm:p-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <Badge tone="blue" className="bg-white/15 text-white ring-white/20">Employee Leave Workspace</Badge>
              <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">Plan time off without losing context.</h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-blue-100">Apply for leave, track approval status, review your balance, and check holidays from one personal workspace.</p>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <HeroLeaveStat label="Available" value={`${totalBalance}d`} />
              <HeroLeaveStat label="Pending" value={pending} />
              <HeroLeaveStat label="Approved" value={approved} />
            </div>
          </div>
        </Motion.section>

        {message && (
          <Motion.div variants={itemMotion} className="rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-700 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-300">
            {message}
          </Motion.div>
        )}

        {loading ? (
          <div className="grid gap-4 md:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-32" />)}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <EmployeeLeaveMetric icon={CalendarCheck} label="Total Balance" value={`${totalBalance} days`} tone="blue" />
            <EmployeeLeaveMetric icon={Clock3} label="Pending Requests" value={pending} tone="amber" />
            <EmployeeLeaveMetric icon={CheckCircle2} label="Approved Requests" value={approved} tone="emerald" />
            <EmployeeLeaveMetric icon={X} label="Rejected Requests" value={rejected} tone="rose" />
          </div>
        )}

        <EmployeeLeaveTabs tab={tab} setTab={setTab} pending={pending} />

        {tab === "overview" && (
          <div className="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
            <Card className="p-5 sm:p-6">
              <ApplyLeaveCard form={form} setForm={setForm} step={step} setStep={setStep} requestedDays={requestedDays} submitting={submitting} onSubmit={onSubmit} />
            </Card>
            <div className="space-y-6">
              <Card className="p-5 sm:p-6">
                <SectionHeader eyebrow="Balance" title="My Leave Balance" description="Available leave days by category." actions={<Badge tone="blue">{totalBalance} days total</Badge>} />
                <div className="mt-5 grid gap-3 md:grid-cols-3">
                  {balanceChart.map((item) => <BalanceTracker key={item.name} item={item} />)}
                </div>
              </Card>
              <UpcomingHolidayList holidays={holidays} />
            </div>
          </div>
        )}

        {tab === "requests" && (
          <Card className="p-5 sm:p-6">
            <SectionHeader eyebrow="History" title="My Leave Requests" description="Track approval status for your submitted requests." actions={<Badge tone="blue">{leaves.length} requests</Badge>} />
            <LeaveTable rows={leaves} user={user} isAdmin={false} onView={setSelectedLeave} />
          </Card>
        )}

        {tab === "holidays" && (
          <Card className="p-5 sm:p-6">
            <SectionHeader eyebrow="Calendar" title="Holiday & Leave Calendar" description="Your requests and holidays for the current month." />
            <LeaveCalendar days={calendarDays} />
          </Card>
        )}

        <LeaveDetailsDrawer leave={selectedLeave} onClose={() => setSelectedLeave(null)} isAdmin={false} />
      </Motion.div>
    </Layout>
  );
}

function HeroLeaveStat({ label, value }) {
  return <div className="min-w-20 rounded-2xl bg-white/10 p-3"><p className="text-2xl font-bold">{value}</p><p className="mt-1 text-xs font-semibold uppercase tracking-wide text-blue-100">{label}</p></div>;
}

function EmployeeLeaveMetric({ icon, label, value, tone }) {
  const Icon = icon;
  const colors = {
    blue: "bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300",
    amber: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300",
    emerald: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300",
    rose: "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300"
  };
  return <Card className="p-4"><span className={`flex h-10 w-10 items-center justify-center rounded-xl ${colors[tone]}`}><Icon size={18} /></span><p className="mt-4 text-2xl font-bold text-slate-950 dark:text-white">{value}</p><p className="mt-1 text-sm font-semibold text-slate-500 dark:text-slate-400">{label}</p></Card>;
}

function EmployeeLeaveTabs({ tab, setTab, pending }) {
  const items = [
    ["overview", "Apply Leave"],
    ["requests", `My Requests${pending ? ` (${pending})` : ""}`],
    ["holidays", "Holiday Calendar"]
  ];
  return <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm dark:border-slate-800 dark:bg-slate-900">{items.map(([key, label]) => <button key={key} type="button" onClick={() => setTab(key)} className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${tab === key ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}>{label}</button>)}</div>;
}

function UpcomingHolidayList({ holidays }) {
  return (
    <Card className="p-5 sm:p-6">
      <SectionHeader eyebrow="Upcoming" title="Holidays" description="Upcoming company and national holidays." />
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {holidays.map((holiday) => <div key={holiday._id} className="rounded-xl border border-slate-200 p-3 dark:border-slate-800"><p className="font-semibold text-slate-950 dark:text-white">{holiday.name}</p><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{formatDate(holiday.date)}</p></div>)}
        {!holidays.length && <EmptyState icon={CalendarDays} title="No upcoming holidays" />}
      </div>
    </Card>
  );
}

function ApplyLeaveCard({ form, setForm, step, setStep, requestedDays, submitting, onSubmit }) {
  return (
    <form onSubmit={onSubmit}>
      <SectionHeader eyebrow="Apply" title="Multi-step Leave Request" description="A guided request flow that keeps dates, policy context, and confirmation separate." />
      <StepIndicator step={step} />

      <div className="mt-6 min-h-[300px]">
        {step === 1 && (
          <Motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
            <Select label="Leave Type" value={form.leaveType} onChange={(event) => setForm({ ...form, leaveType: event.target.value })}>
              <option value="paid">Paid Leave</option>
              <option value="sick">Sick Leave</option>
              <option value="casual">Casual Leave</option>
              <option value="medical">Medical Leave (uses sick balance)</option>
              <option value="emergency">Emergency Leave (uses casual balance)</option>
            </Select>
            <InfoPanel icon={Plane} title="Choose the right leave type" detail="Balances are checked by the backend when the request is submitted." />
          </Motion.div>
        )}

        {step === 2 && (
          <Motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <Input label="Start Date" type="date" value={form.startDate} onChange={(event) => setForm({ ...form, startDate: event.target.value })} />
              <Input label="End Date" type="date" value={form.endDate} onChange={(event) => setForm({ ...form, endDate: event.target.value })} />
            </div>
            <InfoPanel icon={CalendarDays} title={`${requestedDays || 0} requested day(s)`} detail="Holiday-only requests can be auto-approved by the backend policy." />
          </Motion.div>
        )}

        {step === 3 && (
          <Motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
            <Textarea label="Reason" value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })} />
            <Input label="Emergency Contact" required={false} value={form.emergencyContact} onChange={(event) => setForm({ ...form, emergencyContact: event.target.value })} placeholder="Name and phone number" />
            <ReviewBox form={form} requestedDays={requestedDays} />
          </Motion.div>
        )}
      </div>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Button type="button" variant="outline" disabled={step === 1 || submitting} onClick={() => setStep((value) => Math.max(1, value - 1))} className="sm:flex-1">
          Back
        </Button>
        <Button type="submit" disabled={submitting} className="sm:flex-1" icon={step === 3 ? Check : ArrowRight}>
          {step === 3 ? submitting ? "Submitting..." : "Submit Request" : "Continue"}
        </Button>
      </div>
    </form>
  );
}

function PageHeader({ title }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl">{title}</h1>
    </div>
  );
}

function StatRow({ total, pending, approved, rejected, onLeave }) {
  const stats = [
    { icon: Inbox, label: "Total Requests", value: total, tone: "blue" },
    { icon: Clock3, label: "Pending", value: pending, tone: "amber" },
    { icon: CheckCircle2, label: "Approved", value: approved, tone: "emerald" },
    { icon: X, label: "Rejected", value: rejected, tone: "rose" },
    { icon: Users, label: "Employees on Leave", value: onLeave, tone: "blue" }
  ];

  return (
    <div className="grid grid-cols-[repeat(5,1fr)] gap-[14px]">
      {stats.map((stat) => <StatCard key={stat.label} {...stat} />)}
    </div>
  );
}

function StatCard({ icon, label, value, tone }) {
  const Icon = icon;
  const tones = {
    blue: "bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300",
    amber: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300",
    emerald: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300",
    rose: "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300"
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${tones[tone] || tones.blue}`}><Icon size={18} /></span>
      <p className="mt-4 text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">{label}</p>
      <p className="mt-1 text-[28px] font-bold leading-none text-slate-950 dark:text-white">{value}</p>
    </div>
  );
}

function TabBar({ activeTab, setActiveTab, pendingCount }) {
  const tabs = [
    { key: "overview", label: "Overview" },
    { key: "requests", label: "Leave Requests", count: pendingCount },
    { key: "holidays", label: "Holiday Calendar" }
  ];

  return (
    <div className="flex gap-6 border-b border-slate-200 dark:border-slate-800">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          onClick={() => setActiveTab(tab.key)}
          className={`inline-flex items-center gap-2 border-b-2 px-1 pb-3 text-sm font-semibold transition ${activeTab === tab.key ? "border-blue-600 text-blue-700 dark:text-blue-300" : "border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"}`}
        >
          {tab.label}
          {tab.count ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">{tab.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

function LeaveRequestFilters({ statusFilter, setStatusFilter, typeFilter, setTypeFilter, departmentFilter, setDepartmentFilter, departments, leaveTypes, isAdmin }) {
  const statuses = ["all", "pending", "approved", "rejected"];

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(260px,1fr)_220px_220px]">
      <div className="flex flex-wrap gap-2">
        {statuses.map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setStatusFilter(status)}
            className={`rounded-full px-3 py-2 text-xs font-semibold capitalize transition ${statusFilter === status ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"}`}
          >
            {status}
          </button>
        ))}
      </div>
      <label className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <Users size={16} className="text-slate-400" />
        <select value={departmentFilter} onChange={(event) => setDepartmentFilter(event.target.value)} disabled={!isAdmin} className="w-full bg-transparent text-sm font-medium text-slate-700 disabled:opacity-50 dark:text-slate-100" aria-label="Filter department">
          <option value="all">All departments</option>
          {departments.map((department) => <option key={department} value={department}>{department}</option>)}
        </select>
      </label>
      <label className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <Plane size={16} className="text-slate-400" />
        <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} className="w-full bg-transparent text-sm font-medium text-slate-700 dark:text-slate-100" aria-label="Filter leave type">
          <option value="all">All types</option>
          {leaveTypes.map((type) => <option key={type} value={type}>{capitalize(type)}</option>)}
        </select>
      </label>
    </div>
  );
}

function CurrentLeaveList({ leaves }) {
  return (
    <Card className="border-white/70 bg-white/80 p-5 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/80 sm:p-6">
      <SectionHeader title="Employees Currently on Leave" />
      <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
        <table className="w-full table-fixed text-left text-sm">
          <thead className="bg-slate-50 text-slate-500 dark:bg-slate-950 dark:text-slate-400">
            <tr>
              <th className="w-[34%] px-4 py-3 font-semibold">Employee</th>
              <th className="w-[18%] px-4 py-3 font-semibold">Department</th>
              <th className="w-[16%] px-4 py-3 font-semibold">Leave Type</th>
              <th className="w-[20%] px-4 py-3 font-semibold">Dates</th>
              <th className="w-[12%] px-4 py-3 text-right font-semibold">Days Left</th>
            </tr>
          </thead>
          <tbody>
            {leaves.map((leave) => (
              <tr key={leave._id} className="border-t border-slate-100 dark:border-slate-800">
                <td className="px-4 py-4"><LeaveEmployee employee={leave.employee} /></td>
                <td className="px-4 py-4"><DepartmentChip department={leave.employee?.department} /></td>
                <td className="px-4 py-4"><LeaveTypeBadge type={leave.leaveType} /></td>
                <td className="truncate px-4 py-4 font-semibold text-slate-600 dark:text-slate-300">{shortDate(leave.startDate)} - {shortDate(leave.endDate)}</td>
                <td className="px-4 py-4 text-right font-semibold text-slate-700 dark:text-slate-200">{daysLeft(leave.endDate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!leaves.length && <div className="p-5"><EmptyState icon={CheckCircle2} title="No employees on leave today" /></div>}
      </div>
    </Card>
  );
}

function StepIndicator({ step }) {
  const steps = ["Type", "Dates", "Review"];
  return (
    <div className="mt-6 grid grid-cols-3 gap-2">
      {steps.map((label, index) => {
        const active = step >= index + 1;
        return (
          <div key={label} className={`rounded-2xl border px-3 py-3 ${active ? "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-300" : "border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-950"}`}>
            <p className="text-xs font-semibold uppercase tracking-[0.14em]">Step {index + 1}</p>
            <p className="mt-1 font-semibold">{label}</p>
          </div>
        );
      })}
    </div>
  );
}

function BalanceTracker({ item }) {
  const data = [{ name: item.name, value: item.percent, fill: item.color }];
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
      <p className="font-semibold capitalize text-slate-950 dark:text-white">{item.name}</p>
      <div className="relative mt-2 h-40">
        <ResponsiveContainer width="100%" height="100%">
          <RadialBarChart innerRadius="72%" outerRadius="96%" data={data} startAngle={90} endAngle={-270}>
            <RadialBar dataKey="value" cornerRadius={16} background={{ fill: "rgba(148, 163, 184, 0.16)" }} />
          </RadialBarChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <p className="text-2xl font-bold text-slate-950 dark:text-white">{item.value}</p>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">days</p>
        </div>
      </div>
    </div>
  );
}

function LeaveCalendar({ days }) {
  return (
    <>
      <div className="mt-5 grid grid-cols-7 gap-2 text-center text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <div key={day} className="py-2">{day}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-2">
        {days.map((day) => <CalendarCell key={day.key} day={day} />)}
      </div>
      <div className="mt-5 flex flex-wrap gap-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
        <Legend color="bg-blue-500" label="Leave" />
        <Legend color="bg-amber-500" label="Pending" />
        <Legend color="bg-indigo-500" label="Holiday" />
        <Legend color="bg-slate-300 dark:bg-slate-700" label="Weekend" />
      </div>
    </>
  );
}

function CalendarCell({ day }) {
  if (day.blank) return <div className="aspect-square" />;

  const colors = {
    leave: "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-300",
    pending: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300",
    holiday: "border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-500/20 dark:bg-indigo-500/10 dark:text-indigo-300",
    weekend: "border-slate-200 bg-slate-100 text-slate-500 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-400",
    working: "border-slate-200 bg-white text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400"
  };

  return (
    <Motion.div whileHover={{ y: -2 }} className={`aspect-square rounded-2xl border p-2 text-left shadow-sm ${colors[day.status] || colors.working}`} title={`${formatDate(day.date)} - ${day.label || day.status}`}>
      <p className="text-sm font-bold">{new Date(day.date).getDate()}</p>
      <p className="mt-1 hidden text-[11px] font-medium capitalize sm:block">{day.label || day.status}</p>
    </Motion.div>
  );
}

function LeaveDetailsDrawer({ leave, adminComment, setAdminComment, onClose, onStatusChange, isAdmin }) {
  const documents = getMedicalDocuments(leave);
  return (
    <Modal open={Boolean(leave)} title="Leave Request Details" description="Employee context, leave dates, documents, remarks, and approval actions." onClose={onClose} panelClassName="max-w-5xl p-0">
      {leave && (
        <div className="px-6 pb-6">
          <div className="grid gap-5 lg:grid-cols-[0.85fr_1.15fr]">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-950">
              <div className="flex items-start gap-4">
                <AvatarInitial name={leave.employee?.name} status={leave.status} size="lg" />
                <div className="min-w-0">
                  <h3 className="text-xl font-bold text-slate-950 dark:text-white">{leave.employee?.name || "Employee"}</h3>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{leave.employee?.employeeId || "EMS"} / {leave.employee?.department || "Team"}</p>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{leave.employee?.designation || "Team Member"}</p>
                </div>
              </div>
              <div className="mt-5 grid gap-3">
                <DetailLine label="Leave Type" value={capitalize(leave.leaveType)} />
                <DetailLine label="Start Date" value={formatDate(leave.startDate)} />
                <DetailLine label="End Date" value={formatDate(leave.endDate)} />
                <DetailLine label="Total Days" value={`${leave.days} day(s)`} />
                <DetailLine label="Applied Date" value={formatDate(leave.createdAt)} />
                <DetailLine label="Emergency Contact" value={leave.emergencyContact || leave.employee?.phone || "Not provided"} />
              </div>
            </div>

            <div className="space-y-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">Approval Status</p>
                    <div className="mt-2"><StatusBadge leave={leave} /></div>
                  </div>
                  <Badge tone={leave.leaveType === "medical" ? "rose" : leave.leaveType === "emergency" ? "amber" : "blue"}>{capitalize(leave.leaveType)}</Badge>
                </div>
                <p className="mt-5 text-sm leading-6 text-slate-600 dark:text-slate-300">{leave.reason || "No reason provided."}</p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <SectionLabel icon={FileText} title="Medical & Supporting Documents" />
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {documents.map((document) => <DocumentCard key={document.url || document.name} document={document} />)}
                  {!documents.length && <div className="rounded-2xl border border-dashed border-slate-300 p-4 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">No medical certificates, prescriptions, or supporting files are attached.</div>}
                </div>
              </div>

              {isAdmin && (
                <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <Textarea label="Admin Notes" required={false} value={adminComment} onChange={(event) => setAdminComment(event.target.value)} placeholder="Add context for the employee notification or audit trail." />
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button onClick={() => onStatusChange(leave._id, "approved", adminComment)} disabled={leave.status === "approved"} variant="success" size="sm" icon={Check}>Approve Leave</Button>
                    <Button onClick={() => onStatusChange(leave._id, "rejected", adminComment)} disabled={leave.status === "rejected"} variant="danger" size="sm" icon={X}>Reject Leave</Button>
                    <Button variant="outline" size="sm" icon={MessageSquare}>Notify Employee</Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

function DetailLine({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2 dark:bg-slate-900">
      <span className="text-sm text-slate-500 dark:text-slate-400">{label}</span>
      <span className="truncate font-semibold text-slate-950 dark:text-white">{value || "--"}</span>
    </div>
  );
}

function DocumentCard({ document }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
      <FileText size={18} className="text-blue-600 dark:text-blue-300" />
      <p className="mt-3 font-semibold text-slate-950 dark:text-white">{document.name || "Supporting Document"}</p>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{document.type || "Medical file"}</p>
      {document.url && <Button onClick={() => window.open(document.url, "_blank")} variant="outline" size="sm" icon={Download} className="mt-3">Download</Button>}
    </div>
  );
}

function AvatarInitial({ name = "Employee", status = "pending", size = "md" }) {
  const sizes = { md: "h-10 w-10", lg: "h-16 w-16 text-lg" };
  return (
    <span className={`relative flex shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-sm font-bold text-blue-700 dark:bg-blue-500/10 dark:text-blue-300 ${sizes[size] || sizes.md}`}>
      <span className={`absolute right-0 top-0 h-2.5 w-2.5 rounded-full ring-2 ring-white dark:ring-slate-900 ${status === "approved" ? "bg-emerald-500" : status === "rejected" ? "bg-rose-500" : "animate-pulse bg-amber-500"}`} />
      {initials(name)}
    </span>
  );
}

function StatusBadge({ leave }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className={`h-2 w-2 rounded-full ${leave.status === "approved" ? "bg-emerald-500 shadow-[0_0_14px_rgba(16,185,129,0.8)]" : leave.status === "rejected" ? "bg-rose-500 shadow-[0_0_14px_rgba(244,63,94,0.7)]" : "animate-pulse bg-amber-500 shadow-[0_0_14px_rgba(245,158,11,0.8)]"}`} />
      <Badge tone={statusTone(leave.status)}>{capitalize(leave.status)}</Badge>
    </span>
  );
}

function LeaveEmployee({ employee = {} }) {
  const src = getProfileImageUrl(employee);
  return (
    <div className="flex min-w-0 items-center gap-3">
      {src ? (
        <img src={src} alt={employee.name || "Employee"} className="h-10 w-10 shrink-0 rounded-full object-cover" />
      ) : (
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-sm font-bold text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">
          {initials(employee.name)}
        </span>
      )}
      <div className="min-w-0">
        <p className="truncate font-semibold text-slate-950 dark:text-white">{employee.name || "Employee"}</p>
        <p className="truncate font-mono text-xs text-slate-500 dark:text-slate-400">{employee.employeeId || "EMS"}</p>
      </div>
    </div>
  );
}

function DepartmentChip({ department = "Team" }) {
  return <span className="inline-flex max-w-full truncate rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">{department || "Team"}</span>;
}

function LeaveTypeBadge({ type }) {
  const normalized = String(type || "").toLowerCase();
  const tone = normalized === "sick" || normalized === "medical"
    ? "rose"
    : normalized === "casual"
      ? "blue"
      : normalized === "paid"
        ? "emerald"
        : "amber";
  return <Badge tone={tone}>{capitalize(type || "Leave")}</Badge>;
}

function LeaveTable({ rows, user, isAdmin, onStatusChange, onView }) {
  return (
    <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <table className="w-full table-fixed text-left text-sm">
        <thead className="bg-slate-50 text-slate-500 dark:bg-slate-950 dark:text-slate-400">
          <tr className="border-b border-slate-200 dark:border-slate-800">
            <th className="w-[30%] px-4 py-3 font-semibold">Employee</th>
            <th className="w-[15%] px-4 py-3 font-semibold">Department</th>
            <th className="w-[12%] px-4 py-3 font-semibold">Leave Type</th>
            <th className="w-[20%] px-4 py-3 font-semibold">Dates</th>
            <th className="w-[10%] px-4 py-3 font-semibold">Status</th>
            <th className="w-[13%] px-4 py-3 text-right font-semibold">Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((leave) => (
            <tr key={leave._id} className="border-b border-slate-100 transition last:border-0 hover:bg-slate-50 dark:border-slate-800/80 dark:hover:bg-slate-800/50">
              <td className="px-4 py-4"><LeaveEmployee employee={leave.employee || user} /></td>
              <td className="px-4 py-4"><DepartmentChip department={leave.employee?.department || "Team"} /></td>
              <td className="px-4 py-4"><LeaveTypeBadge type={leave.leaveType} /></td>
              <td className="truncate px-4 py-4 font-semibold text-slate-700 dark:text-slate-300">
                {shortDate(leave.startDate)} - {shortDate(leave.endDate)} · {leave.days} days
              </td>
              <td className="px-4 py-4"><Badge tone={statusTone(leave.status)}>{capitalize(leave.status)}</Badge></td>
              <td className="px-4 py-4">
                {isAdmin && leave.status === "pending" ? (
                  <div className="flex justify-end gap-2">
                    <Button onClick={() => onStatusChange(leave._id, "approved")} variant="success" size="sm">Approve</Button>
                    <Button onClick={() => onStatusChange(leave._id, "rejected")} variant="danger" size="sm">Reject</Button>
                  </div>
                ) : (
                  <div className="flex flex-col items-end gap-2">
                    <Button onClick={() => onView?.(leave)} variant="outline" size="sm" icon={Eye}>View</Button>
                    <p className="text-right text-xs font-semibold text-slate-500 dark:text-slate-400">{actionedBy(leave)}</p>
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <div className="p-4"><EmptyState icon={Inbox} title="No leave records found" /></div>}
    </div>
  );
}

function InfoPanel({ icon, title, detail }) {
  const Icon = icon;
  return (
    <div className="flex gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-blue-600 shadow-sm dark:bg-slate-900 dark:text-blue-300"><Icon size={17} /></span>
      <div>
        <p className="font-semibold text-slate-950 dark:text-white">{title}</p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{detail}</p>
      </div>
    </div>
  );
}

function ReviewBox({ form, requestedDays }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
      <p className="font-semibold text-slate-950 dark:text-white">Request summary</p>
      <div className="mt-3 grid gap-2 text-sm text-slate-600 dark:text-slate-300">
        <p>Type: <span className="font-semibold capitalize text-slate-950 dark:text-white">{form.leaveType}</span></p>
        <p>Dates: <span className="font-semibold text-slate-950 dark:text-white">{formatDate(form.startDate)} to {formatDate(form.endDate)}</span></p>
        <p>Days: <span className="font-semibold text-slate-950 dark:text-white">{requestedDays || 0}</span></p>
      </div>
    </div>
  );
}

function SectionLabel({ icon, title }) {
  const Icon = icon;
  return (
    <div className="flex items-center gap-2">
      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white text-slate-600 shadow-sm dark:bg-slate-900 dark:text-slate-300"><Icon size={16} /></span>
      <p className="text-sm font-semibold text-slate-950 dark:text-white">{title}</p>
    </div>
  );
}

function Legend({ color, label }) {
  return <span className="inline-flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${color}`} />{label}</span>;
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-3 py-2 text-sm shadow-lift dark:border-slate-800 dark:bg-slate-900">
      {label && <p className="mb-1 font-semibold text-slate-950 dark:text-white">{label}</p>}
      {payload.map((item) => (
        <p key={item.dataKey || item.name} className="text-slate-600 dark:text-slate-300">
          <span className="font-semibold capitalize" style={{ color: item.color || item.payload?.color }}>{item.name || item.dataKey}</span>: {item.value}
        </p>
      ))}
    </div>
  );
}

function buildBalanceChart(balance = {}) {
  const max = { paid: 18, sick: 10, casual: 7 };
  const colors = { paid: "#2563EB", sick: "#10B981", casual: "#F59E0B" };
  return ["paid", "sick", "casual"].map((name) => {
    const value = Number(balance?.[name] || 0);
    return {
      name,
      value,
      color: colors[name],
      percent: Math.max(0, Math.min(100, (value / max[name]) * 100))
    };
  });
}

function buildLeaveCalendar(leaves = [], holidays = []) {
  const today = new Date();
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0);
  const holidayMap = new Map(holidays.map((holiday) => [normalizeDate(holiday.date).toDateString(), holiday]));
  const days = [];

  for (let i = 0; i < monthStart.getDay(); i += 1) {
    days.push({ key: `blank-${i}`, blank: true });
  }

  const cursor = new Date(monthStart);
  while (cursor <= monthEnd) {
    const day = normalizeDate(cursor);
    const holiday = holidayMap.get(day.toDateString());
    const leave = leaves.find((item) => day >= normalizeDate(item.startDate) && day <= normalizeDate(item.endDate));
    const weekend = day.getDay() === 0 || day.getDay() === 6;
    const status = holiday ? "holiday" : leave ? leave.status === "pending" ? "pending" : "leave" : weekend ? "weekend" : "working";
    days.push({
      key: day.toISOString(),
      date: new Date(day),
      status,
      label: holiday?.name || leave?.leaveType || status
    });
    cursor.setDate(cursor.getDate() + 1);
  }

  return days;
}

function getRequestedDays(startDate, endDate) {
  if (!startDate || !endDate) return 0;
  const start = normalizeDate(startDate);
  const end = normalizeDate(endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) return 0;
  return Math.floor((end - start) / 86400000) + 1;
}

function shortDate(value) {
  if (!value) return "--";
  return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function daysLeft(endDate) {
  const remaining = Math.floor((normalizeDate(endDate) - startOfToday()) / 86400000) + 1;
  return `${Math.max(0, remaining)} days left`;
}

function actionedBy(leave) {
  if (leave.status === "pending") return "";
  const actor = leave.approvedBy?.name || "Admin";
  const date = shortDate(leave.approvedAt || leave.updatedAt);
  return `${capitalize(leave.status)} by ${actor} · ${date}`;
}

function startOfToday() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
}

function upsertLeave(leaves = [], nextLeave) {
  const id = String(nextLeave?._id || "");
  if (!id) return leaves;
  const exists = leaves.some((leave) => String(leave._id) === id);
  const nextLeaves = exists
    ? leaves.map((leave) => String(leave._id) === id ? { ...leave, ...nextLeave } : leave)
    : [nextLeave, ...leaves];
  return nextLeaves.sort((a, b) => new Date(b.createdAt || b.startDate || 0) - new Date(a.createdAt || a.startDate || 0));
}

function mergeHolidayData(holidays = []) {
  const byDate = new Map();
  [...getNationalHolidayFallbacks(), ...holidays].forEach((holiday) => {
    const key = normalizeDate(holiday.date).toDateString();
    byDate.set(key, { ...holiday, _id: holiday._id || key });
  });
  return Array.from(byDate.values()).sort((a, b) => new Date(a.date) - new Date(b.date));
}

function getNationalHolidayFallbacks() {
  const year = new Date().getFullYear();
  return [
    { name: "New Year's Day", date: new Date(year, 0, 1), description: "National holiday", isNationalHoliday: true },
    { name: "Republic Day", date: new Date(year, 0, 26), description: "National holiday", isNationalHoliday: true },
    { name: "Independence Day", date: new Date(year, 7, 15), description: "National holiday", isNationalHoliday: true },
    { name: "Gandhi Jayanti", date: new Date(year, 9, 2), description: "National holiday", isNationalHoliday: true },
    { name: "Christmas Day", date: new Date(year, 11, 25), description: "Public holiday", isNationalHoliday: true }
  ];
}

function isDateInRange(date, startDate, endDate) {
  const target = normalizeDate(date);
  return target >= normalizeDate(startDate) && target <= normalizeDate(endDate);
}

function getMedicalDocuments(leave) {
  return Array.isArray(leave?.medicalDocuments) ? leave.medicalDocuments.filter((document) => document?.name || document?.url) : [];
}

function normalizeDate(value) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

function initials(name = "Employee") {
  return String(name).split(" ").filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "EM";
}

function capitalize(value = "") {
  return String(value).charAt(0).toUpperCase() + String(value).slice(1);
}
