import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BriefcaseBusiness, CalendarDays, Check, Clock3, IndianRupee, Plus, Search, UserPlus, X } from "lucide-react";
import Layout from "../components/Layout";
import Card, { SectionHeader } from "../components/ui/Card";
import EmptyState from "../components/ui/EmptyState";
import Skeleton from "../components/ui/Skeleton";
import api from "../lib/api";
import getSocket from "../lib/socket";
import { confirmAction, notify } from "../lib/notify";
import { useAuth } from "../context/AuthContext";

const todayKey = new Date().toISOString().slice(0, 10);
const currentMonth = new Date().getMonth() + 1;
const currentYear = new Date().getFullYear();

export default function Dashboard() {
  const { user } = useAuth();
  const isAdmin = String(user?.role || "").trim().toLowerCase() === "admin";

  return isAdmin ? <AdminDashboard /> : <EmployeeDashboard />;
}

function EmployeeDashboard() {
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [payslips, setPayslips] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const [summaryRes, payrollRes, holidayRes] = await Promise.all([
        api.get("/dashboard/employee-summary"),
        api.get("/payroll/me"),
        api.get("/holidays", { params: { year: currentYear } })
      ]);
      setSummary(summaryRes.data || null);
      setPayslips(payrollRes.data || []);
      setHolidays(holidayRes.data || []);
    } catch {
      // API errors are surfaced by the global notification interceptor.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadDashboard);
  }, [loadDashboard]);

  useEffect(() => {
    const socket = getSocket();
    const handleConnect = () => {
      if (user?._id || user?.id) socket.emit("join", user._id || user.id);
    };
    socket.on("connect", handleConnect);
    socket.on("holiday:updated", loadDashboard);
    if (!socket.connected) socket.connect();
    else handleConnect();
    return () => {
      socket.off("connect", handleConnect);
      socket.off("holiday:updated", loadDashboard);
    };
  }, [loadDashboard, user]);

  const stats = summary?.stats || {};
  const todayAttendance = summary?.todayAttendance;
  const tasks = summary?.tasks || [];
  const holidayCalendar = buildEmployeeHolidayCalendar(summary?.monthlyCalendar || [], holidays);
  const upcomingHolidays = getUpcomingHolidays(holidays);
  const leaveBalance = summary?.user?.leaveBalance || {};
  const latestPayslip = payslips[0];
  const firstName = String(user?.name || summary?.user?.name || "Employee").split(" ")[0];

  return (
    <Layout>
      <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-6 px-4 py-6 sm:px-6">
        <div className="rounded-2xl bg-gradient-to-r from-slate-950 via-blue-700 to-emerald-600 p-6 text-white shadow-soft sm:p-8">
          <p className="text-sm font-semibold text-blue-100">Employee Workspace</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight">Welcome back, {firstName}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-blue-100">Track your attendance, tasks, leave balance, and upcoming holidays from your personal dashboard.</p>
          <div className="mt-6 flex flex-wrap gap-2">
            <DashboardLink to="/attendance">View Attendance</DashboardLink>
            <DashboardLink to="/tasks">My Tasks</DashboardLink>
            <DashboardLink to="/leaves">Apply Leave</DashboardLink>
          </div>
        </div>

        {loading ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
            {Array.from({ length: 6 }).map((_, index) => <Skeleton key={index} className="h-28" />)}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
            <EmployeeStat label="Attendance" value={`${attendanceRate(stats)}%`} detail="Present days this month" />
            <EmployeeStat label="Present Days" value={stats.presentDays || 0} detail={`Out of ${stats.workingDays || 0} working days`} tone="emerald" />
            <EmployeeStat label="Pending Tasks" value={stats.pendingTasks || 0} detail={`${stats.completedTasks || 0} completed`} tone="amber" />
            <EmployeeStat label="Leave Balance" value={`CL ${leaveBalance.casual || 0} / ML ${leaveBalance.medical || 0}`} detail="Monthly balance with carry-forward" tone="blue" />
            <EmployeeStat label="Absent Days" value={stats.absentDays || 0} detail="Current month" tone="rose" />
            <EmployeeStat label="Payroll" value={currency(latestPayslip?.netSalary)} detail={latestPayslip ? `${payrollMonthName(latestPayslip.month)} ${latestPayslip.year} net salary` : "No payslip generated"} tone="emerald" />
          </div>
        )}

        <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
          <Card className="p-5 sm:p-6">
            <SectionHeader title="Today's Attendance" description="Your personal clock-in and clock-out status." />
            <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <EmployeeInfo label="Status" value={todayAttendance?.status || "Not marked"} />
              <EmployeeInfo label="Assigned Shift" value={formatAssignedShift(user?.shiftDetails || summary?.user?.shiftDetails)} />
              <EmployeeInfo label="Clock In" value={formatClock(todayAttendance?.checkIn)} />
              <EmployeeInfo label="Clock Out" value={formatClock(todayAttendance?.checkOut)} />
            </div>
            <Link to="/attendance" className="mt-5 inline-flex text-sm font-semibold text-blue-600 hover:text-blue-700">Open attendance page</Link>
          </Card>

          <Card className="p-5 sm:p-6">
            <SectionHeader title="My Tasks" description="Your latest assigned work." />
            <div className="mt-4 space-y-3">
              {tasks.slice(0, 4).map((task) => (
                <div key={task._id} className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <p className="font-semibold text-slate-950 dark:text-white">{task.title || "Task"}</p>
                  <p className="mt-1 text-xs capitalize text-slate-500 dark:text-slate-400">{task.status || "pending"} / {task.priority || "normal"} priority</p>
                </div>
              ))}
              {!tasks.length && <EmptyState icon={BriefcaseBusiness} title="No tasks assigned" />}
            </div>
          </Card>
        </div>

        <EmployeeHolidayCalendar days={holidayCalendar} holidays={upcomingHolidays} />
      </div>
    </Layout>
  );
}

function EmployeeHolidayCalendar({ days, holidays }) {
  const monthLabel = new Date().toLocaleDateString(undefined, { month: "long", year: "numeric" });

  return (
    <section className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(320px,0.85fr)]">
      <Card className="overflow-hidden p-5 sm:p-6">
        <SectionHeader
          eyebrow="Holiday Calendar"
          title={monthLabel}
          description="Company holidays and weekends highlighted across your monthly schedule."
          actions={<span className="inline-flex items-center gap-2 rounded-xl bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 dark:bg-blue-500/10 dark:text-blue-300"><CalendarDays size={15} /> Current month</span>}
        />
        <div className="mt-5 overflow-x-auto pb-1">
          <div className="min-w-[680px]">
            <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold uppercase tracking-wide text-slate-400">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <span key={day} className="py-1">{day}</span>)}
            </div>
            <div className="mt-2 grid grid-cols-7 gap-2">
              {days.map((day) => <EmployeeHolidayCell key={day.key} day={day} />)}
            </div>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-4 border-t border-slate-100 pt-4 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <HolidayLegend color="bg-amber-400" label="Holiday" />
          <HolidayLegend color="bg-slate-300 dark:bg-slate-600" label="Weekend" />
          <HolidayLegend color="bg-blue-500" label="Today" />
        </div>
      </Card>

      <Card className="p-5 sm:p-6">
        <SectionHeader eyebrow="Upcoming" title="Holiday Details" description="Your next scheduled holidays this month." />
        <div className="mt-5 space-y-3">
          {holidays.slice(0, 6).map((holiday) => <UpcomingHolidayCard key={holiday._id || `${holiday.date}-${holiday.name}`} holiday={holiday} />)}
          {!holidays.length && <EmptyState icon={CalendarDays} title="No upcoming holidays" description="There are no more scheduled holidays this month." />}
        </div>
      </Card>
    </section>
  );
}

function EmployeeHolidayCell({ day }) {
  if (day.blank) return <div className="min-h-24 rounded-2xl" />;
  const fillClass = day.isHoliday
    ? "bg-amber-50 dark:bg-amber-500/10"
    : day.isWeekend
      ? "bg-slate-100 dark:bg-slate-950"
      : "bg-white dark:bg-slate-900";
  const borderClass = day.isToday
    ? "border-blue-500 ring-2 ring-blue-100 dark:ring-blue-500/20"
    : day.isHoliday
      ? "border-amber-200 dark:border-amber-500/20"
      : "border-slate-200 dark:border-slate-800";

  return (
    <div className={`relative min-h-24 rounded-2xl border p-2.5 transition-colors ${fillClass} ${borderClass}`}>
      <div className="flex items-start justify-between gap-2">
        <p className={`text-sm font-bold ${day.isToday ? "text-blue-700 dark:text-blue-300" : "text-slate-900 dark:text-white"}`}>{day.date.getDate()}</p>
        {day.isHoliday && <span className="mt-0.5 h-2.5 w-2.5 rounded-full bg-amber-400 ring-4 ring-amber-100 dark:ring-amber-500/10" />}
      </div>
      <p className={`mt-3 line-clamp-2 text-[11px] font-semibold leading-4 ${day.isHoliday ? "text-amber-700 dark:text-amber-300" : "text-slate-400"}`}>
        {day.holidayName || (day.isWeekend ? "Weekend" : "")}
      </p>
    </div>
  );
}

function UpcomingHolidayCard({ holiday }) {
  const date = parseDashboardHolidayDate(holiday.date);
  return (
    <div className="flex items-center gap-4 rounded-xl border border-slate-200 p-3 transition-colors hover:border-blue-200 hover:bg-blue-50/40 dark:border-slate-800 dark:hover:border-blue-500/20 dark:hover:bg-blue-500/5">
      <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
        <span className="text-[10px] font-bold uppercase tracking-wide">{date.toLocaleDateString(undefined, { month: "short" })}</span>
        <span className="text-xl font-bold leading-5">{date.getDate()}</span>
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-slate-950 dark:text-white">{holiday.name}</p>
        <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">{date.toLocaleDateString(undefined, { weekday: "long", year: "numeric" })}</p>
        <span className="mt-2 inline-flex rounded-full bg-blue-50 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">{holiday.type || "Regional"}</span>
      </div>
    </div>
  );
}

function HolidayLegend({ color, label }) {
  return <span className="inline-flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${color}`} />{label}</span>;
}

function DashboardLink({ to, children }) {
  return <Link to={to} className="rounded-xl bg-white/15 px-4 py-2 text-sm font-semibold text-white ring-1 ring-white/20 transition hover:bg-white/25">{children}</Link>;
}

function EmployeeStat({ label, value, detail, tone = "slate" }) {
  const colors = {
    emerald: "text-emerald-600",
    amber: "text-amber-600",
    blue: "text-blue-600",
    rose: "text-rose-600",
    slate: "text-slate-950 dark:text-white"
  };
  return (
    <Card className="p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className={`mt-2 text-2xl font-bold ${colors[tone]}`}>{value}</p>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{detail}</p>
    </Card>
  );
}

function EmployeeInfo({ label, value }) {
  return <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-950"><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p><p className="mt-2 font-bold text-slate-950 dark:text-white">{value}</p></div>;
}

function attendanceRate(stats = {}) {
  const workingDays = Number(stats.workingDays || 0);
  return workingDays ? Math.round((Number(stats.presentDays || 0) / workingDays) * 100) : 0;
}

function formatClock(value) {
  if (!value) return "--";
  return new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatAssignedShift(value = "") {
  const normalized = String(value || "").trim().toLowerCase();
  if (normalized.includes("us shift") || normalized === "us") return "US Shift - 20:00 to 05:00";
  if (normalized.includes("uk shift") || normalized === "uk") return "UK Shift - 13:00 to 22:00";
  return "Day Shift - 10:00 to 18:00";
}

function AdminDashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [employees, setEmployees] = useState([]);
  const [analytics, setAnalytics] = useState({ byStatus: [], byMethod: [], recentLogs: [] });
  const [pendingAttendance, setPendingAttendance] = useState([]);
  const [pendingLeaves, setPendingLeaves] = useState([]);
  const [approvedLeaves, setApprovedLeaves] = useState([]);
  const [allLeaves, setAllLeaves] = useState([]);
  const [payrollSummary, setPayrollSummary] = useState(null);
  const [payrollRuns, setPayrollRuns] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const [
        employeeRes,
        _attendanceRes,
        analyticsRes,
        attendanceApprovalsRes,
        pendingLeavesRes,
        approvedLeavesRes,
        allLeavesRes,
        payrollSummaryRes,
        payrollRunsRes,
        projectsRes
      ] = await Promise.all([
        api.get("/employees"),
        api.get("/attendance", { params: { date: todayKey } }),
        api.get("/attendance/analytics", { params: { date: todayKey } }),
        api.get("/attendance/approval-requests", { params: { status: "pending" } }),
        api.get("/leaves", { params: { status: "pending" } }),
        api.get("/leaves", { params: { status: "approved" } }),
        api.get("/leaves"),
        api.get("/payroll/summary", { params: { month: currentMonth, year: currentYear } }),
        api.get("/payroll/runs"),
        api.get("/projects")
      ]);

      setEmployees(employeeRes.data || []);
      setAnalytics(analyticsRes.data || { byStatus: [], byMethod: [], recentLogs: [] });
      setPendingAttendance(attendanceApprovalsRes.data || []);
      setPendingLeaves(pendingLeavesRes.data || []);
      setApprovedLeaves(approvedLeavesRes.data || []);
      setAllLeaves(allLeavesRes.data || []);
      setPayrollSummary(payrollSummaryRes.data || null);
      setPayrollRuns(payrollRunsRes.data || []);
      setProjects(projectsRes.data || []);
    } catch {
      // API errors are surfaced by the global notification interceptor.
    } finally {
      setLoading(false);
    }
  }, []);

  const refetchAttendance = useCallback(async () => {
    const [_attendanceRes, analyticsRes, approvalsRes] = await Promise.all([
      api.get("/attendance", { params: { date: todayKey } }),
      api.get("/attendance/analytics", { params: { date: todayKey } }),
      api.get("/attendance/approval-requests", { params: { status: "pending" } })
    ]);
    setAnalytics(analyticsRes.data || { byStatus: [], byMethod: [], recentLogs: [] });
    setPendingAttendance(approvalsRes.data || []);
  }, []);

  const refetchLeaves = useCallback(async () => {
    const [pendingRes, approvedRes, allRes] = await Promise.all([
      api.get("/leaves", { params: { status: "pending" } }),
      api.get("/leaves", { params: { status: "approved" } }),
      api.get("/leaves")
    ]);
    setPendingLeaves(pendingRes.data || []);
    setApprovedLeaves(approvedRes.data || []);
    setAllLeaves(allRes.data || []);
  }, []);

  const refetchPayroll = useCallback(async () => {
    const { data } = await api.get("/payroll/summary", { params: { month: currentMonth, year: currentYear } });
    setPayrollSummary(data || null);
  }, []);

  const refetchProjects = useCallback(async () => {
    const { data } = await api.get("/projects");
    setProjects(data || []);
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadDashboard);
  }, [loadDashboard]);

  useEffect(() => {
    const socket = getSocket();
    const handleConnect = () => {
      if (user?._id || user?.id) socket.emit("join", user._id || user.id);
    };
    socket.on("connect", handleConnect);
    socket.on("attendance:updated", refetchAttendance);
    socket.on("leave:updated", refetchLeaves);
    socket.on("payroll:updated", refetchPayroll);
    socket.on("project:updated", refetchProjects);
    if (!socket.connected) socket.connect();
    else handleConnect();

    return () => {
      socket.off("connect", handleConnect);
      socket.off("attendance:updated", refetchAttendance);
      socket.off("leave:updated", refetchLeaves);
      socket.off("payroll:updated", refetchPayroll);
      socket.off("project:updated", refetchProjects);
    };
  }, [refetchAttendance, refetchLeaves, refetchPayroll, refetchProjects, user]);

  const onLeaveToday = useMemo(() => approvedLeaves.filter(isLeaveActiveToday), [approvedLeaves]);
  const present = getStatusCount(analytics.byStatus, "Present");
  const onLeaveCount = onLeaveToday.length;
  const absent = Math.max(0, employees.length - present - onLeaveCount);
  const newJoiners = employees.filter((employee) => isCurrentMonth(employee.createdAt)).length;
  const pendingCount = pendingAttendance.length + pendingLeaves.length;

  const approveLeave = async (leave) => {
    await api.patch(`/leaves/${leave._id}/status`, { status: "approved", approvedBy: user?._id || user?.id, approvedAt: new Date() });
    notify.success("Leave request approved.");
    await refetchLeaves();
  };

  const rejectLeave = async (leave) => {
    const confirmed = await confirmAction({ title: "Reject leave request?", description: "The employee will be notified and any deducted balance will be restored.", confirmLabel: "Reject leave" });
    if (!confirmed) return;
    await api.patch(`/leaves/${leave._id}/status`, { status: "rejected" });
    notify.warning("Leave request rejected.");
    await refetchLeaves();
  };

  const reviewAttendance = async (request, status) => {
    if (status === "rejected") {
      const confirmed = await confirmAction({ title: "Reject attendance request?", description: "This clock-in request will be rejected.", confirmLabel: "Reject request" });
      if (!confirmed) return;
    }
    await api.patch(`/attendance/approval-requests/${request._id}`, status === "approved"
      ? { status: "approved", approvedAt: new Date() }
      : { status: "rejected", rejectionReason: "" });
    notify[status === "approved" ? "success" : "warning"](status === "approved" ? "Attendance request approved." : "Attendance request rejected.");
    await refetchAttendance();
  };

  if (loading) {
    return (
      <Layout>
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-6 py-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">{Array.from({ length: 6 }).map((_, index) => <Skeleton key={index} className="h-28" />)}</div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Skeleton className="h-96 lg:col-span-2" />
            <Skeleton className="h-96" />
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="mx-auto flex w-full max-w-[1500px] flex-col gap-6 px-4 py-6 sm:px-6">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-white">Admin Dashboard</h1>
            <p className="mt-1 text-sm font-medium text-slate-500 dark:text-slate-400">Live operations snapshot for attendance, leaves, payroll, and projects.</p>
          </div>
          <QuickActionsRow navigate={navigate} pendingLeaveCount={pendingLeaves.length} pendingAttendanceCount={pendingAttendance.length} />
        </div>
        <TopStatsRow employees={employees} present={present} onLeave={onLeaveCount} absent={absent} newJoiners={newJoiners} pendingCount={pendingCount} />
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(340px,1fr)]">
          <div className="flex min-w-0 flex-col gap-6">
            <AttendanceSection analytics={analytics} totalEmployees={employees.length} onLeaveToday={onLeaveToday} />
            <LeaveBalanceSection employees={employees} />
            <ProjectsSection projects={projects} />
            <PayrollSection summary={payrollSummary} runs={payrollRuns} />
          </div>
          <div className="flex min-w-0 flex-col gap-6">
            <PendingActionsPanel pendingLeaves={pendingLeaves} pendingAttendance={pendingAttendance} onApproveLeave={approveLeave} onRejectLeave={rejectLeave} onReviewAttendance={reviewAttendance} />
            <ActivityFeed analytics={analytics} leaves={allLeaves} />
          </div>
        </div>
      </div>
    </Layout>
  );
}

function TopStatsRow({ employees, present, onLeave, absent, newJoiners, pendingCount }) {
  const cards = [
    { label: "Total Employees", value: employees.length, sublabel: "All active records" },
    { label: "Present Today", value: present, sublabel: "Checked in", tone: "emerald" },
    { label: "On Leave Today", value: onLeave, sublabel: "Approved leave", tone: "blue" },
    { label: "Absent Today", value: absent, sublabel: "Derived count", tone: "rose" },
    { label: "New Joiners", value: newJoiners, sublabel: "Current month" },
    { label: "Pending Actions", value: pendingCount, sublabel: "Needs review", tone: "amber" }
  ];
  return <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">{cards.map((card) => <StatCard key={card.label} {...card} />)}</div>;
}

function StatCard({ label, value, sublabel, tone = "slate" }) {
  const colors = {
    emerald: "text-emerald-600",
    rose: "text-rose-600",
    blue: "text-blue-600",
    amber: "text-amber-600",
    slate: "text-gray-900 dark:text-white"
  };
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-gray-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <p className="text-xs uppercase tracking-wide text-gray-400">{label}</p>
      <p className={`text-2xl font-semibold ${colors[tone]}`}>{value}</p>
      <p className="text-xs text-gray-400">{sublabel}</p>
    </div>
  );
}

function AttendanceSection({ analytics, totalEmployees, onLeaveToday }) {
  const present = getStatusCount(analytics.byStatus, "Present");
  const total = Math.max(totalEmployees, analytics.byStatus.reduce((sum, item) => sum + Number(item.count || 0), 0), 1);
  const rate = Math.round((present / total) * 100);
  const rows = [
    { label: "Present", count: present, color: "bg-green-500" },
    { label: "Late", count: getStatusCount(analytics.byStatus, "Late"), color: "bg-amber-500" },
    { label: "Absent", count: getStatusCount(analytics.byStatus, "Absent"), color: "bg-red-500" },
    { label: "On Leave", count: onLeaveToday.length || getStatusCount(analytics.byStatus, "On Leave"), color: "bg-blue-500" }
  ];
  return (
    <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <Card className="h-full p-5">
        <SectionHeader title="Today's Breakdown" description="Attendance status distribution for today." />
        <div className="mt-5">
          <p className="text-4xl font-bold text-slate-950 dark:text-white">{rate}%</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Attendance rate</p>
        </div>
        <div className="mt-5 space-y-4">
          {rows.map((row) => <BreakdownRow key={row.label} row={row} total={total} />)}
        </div>
      </Card>
      <Card className="h-full p-5">
        <SectionHeader title="Employees On Leave Now" />
        <div className="mt-4 space-y-3">
          {onLeaveToday.slice(0, 5).map((leave) => <LeaveNowItem key={leave._id} leave={leave} />)}
          {!onLeaveToday.length && <EmptyState icon={UserPlus} title="No employees on leave today" />}
        </div>
      </Card>
    </section>
  );
}

function BreakdownRow({ row, total }) {
  const width = Math.min(100, Math.round((Number(row.count || 0) / total) * 100));
  return (
    <div className="grid grid-cols-[90px_1fr_36px] items-center gap-3">
      <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{row.label}</span>
      <div className="h-2.5 overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800">
        <div className={`h-full rounded-full ${row.color}`} style={{ width: `${width}%` }} />
      </div>
      <span className="text-right text-sm font-semibold text-slate-600 dark:text-slate-300">{row.count}</span>
    </div>
  );
}

function LeaveNowItem({ leave }) {
  const employee = leave.employee || {};
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-gray-100 p-3 dark:border-slate-800">
      <div className="flex min-w-0 items-center gap-3">
        <Avatar name={employee.name} />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-950 dark:text-white">{employee.name || "Employee"}</p>
          <p className="truncate text-xs text-slate-400">{employee.department || "Team"}</p>
        </div>
      </div>
      <div className="text-right">
        <Badge tone="blue">{leave.leaveType}</Badge>
        <p className="mt-1 text-xs text-slate-400">Returns: {formatDate(leave.endDate, { month: "short", day: "numeric" })}</p>
      </div>
    </div>
  );
}

function ProjectsSection({ projects }) {
  const active = projects.filter((project) => project.status === "Active");
  const completed = projects.filter((project) => project.status === "Completed");
  const overdue = projects.filter((project) => project.status === "Active" && project.deadline && new Date(project.deadline) < new Date());
  return (
    <Card className="p-5">
      <SectionHeader title="Projects" description="Active delivery and team progress." />
      <div className="mt-4 flex flex-wrap gap-2">
        <Chip>Active: {active.length}</Chip>
        <Chip>Completed: {completed.length}</Chip>
        <Chip>Overdue: {overdue.length}</Chip>
      </div>
      <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
        {active.slice(0, 3).map((project) => <ProjectMiniCard key={project._id} project={project} />)}
        {!active.length && <div className="md:col-span-3"><EmptyState icon={BriefcaseBusiness} title="No active projects" /></div>}
      </div>
    </Card>
  );
}

function ProjectMiniCard({ project }) {
  const assignments = Array.isArray(project.assignments) ? project.assignments : [];
  const avgProgress = Math.round(assignments.length ? assignments.reduce((sum, item) => sum + Number(item.progress || 0), 0) / assignments.length : 0);
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-gray-200 p-4 dark:border-slate-800">
      <div className="flex items-center justify-between gap-3">
        <p className="truncate text-sm font-medium text-slate-950 dark:text-white">{project.name}</p>
        <Badge tone="emerald">{project.status}</Badge>
      </div>
      <p className="text-xs text-gray-400">Deadline: {formatDate(project.deadline)}</p>
      <div className="flex -space-x-2">
        {assignments.slice(0, 4).map((assignment, index) => <Avatar key={assignment.employee?._id || index} name={assignment.employee?.name} small />)}
      </div>
      <div className="h-1.5 w-full rounded-full bg-gray-100 dark:bg-slate-800">
        <div className="h-1.5 rounded-full bg-blue-500" style={{ width: `${avgProgress}%` }} />
      </div>
      <p className="text-xs text-gray-400">{avgProgress}% complete</p>
    </div>
  );
}

function PayrollSection({ summary, runs }) {
  const stats = summary?.stats || {};
  const breakdown = summary?.breakdown || {};
  return (
    <Card className="p-5">
      <SectionHeader title="Payroll" description={`${runs.length} payroll run(s) recorded.`} />
      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <MiniStat label="Total Payroll" value={currency(stats.totalPayrollThisMonth)} />
        <MiniStat label="Employees Paid" value={stats.totalEmployeesPaid || 0} />
        <MiniStat label="Net Disbursed" value={currency(stats.netSalaryDisbursed)} />
        <MiniStat label="Next Payroll" value={formatDate(stats.nextPayrollDate, { month: "short", day: "numeric" })} />
      </div>
      <div className="mt-5 overflow-hidden rounded-xl border border-gray-200 dark:border-slate-800">
        <PayrollLine label="Basic Salary" value={breakdown.basicSalary} dot="bg-green-500" />
        <PayrollLine label="HRA" value={breakdown.hra} dot="bg-green-500" />
        <PayrollLine label="Allowances" value={breakdown.allowances} dot="bg-green-500" />
        <PayrollLine label="Gross Salary" value={breakdown.grossSalary} divider />
        <PayrollLine label="Total Deductions" value={breakdown.deductions} dot="bg-red-500" />
        <PayrollLine label="Net Payable" value={breakdown.netPayable} bold divider />
      </div>
    </Card>
  );
}

function MiniStat({ label, value }) {
  return <div className="rounded-xl bg-gray-50 p-3 dark:bg-slate-950"><p className="text-xs text-gray-400">{label}</p><p className="mt-1 truncate text-sm font-bold text-slate-950 dark:text-white">{value}</p></div>;
}

function PayrollLine({ label, value, dot, bold = false, divider = false }) {
  return (
    <div className={`flex items-center justify-between gap-4 px-4 py-3 ${divider ? "border-t border-gray-200 dark:border-slate-800" : ""} ${bold ? "text-lg font-bold text-slate-950 dark:text-white" : "text-sm font-semibold text-slate-700 dark:text-slate-200"}`}>
      <span className="flex items-center gap-2">{dot && <span className={`h-2.5 w-2.5 rounded-full ${dot}`} />}{label}</span>
      <span>{currency(value)}</span>
    </div>
  );
}

function PendingActionsPanel({ pendingLeaves, pendingAttendance, onApproveLeave, onRejectLeave, onReviewAttendance }) {
  const total = pendingLeaves.length + pendingAttendance.length;
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-950 dark:text-white">Pending Actions</h2>
        <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-700">{total}</span>
      </div>
      <div className="mt-4">
        {pendingLeaves.map((leave) => <PendingLeaveItem key={leave._id} leave={leave} onApprove={onApproveLeave} onReject={onRejectLeave} />)}
        {pendingAttendance.map((request) => <PendingAttendanceItem key={request._id} request={request} onReview={onReviewAttendance} />)}
        {!total && <div className="rounded-xl bg-gray-50 p-5 text-center text-sm font-semibold text-gray-500 dark:bg-slate-950">All caught up! 🎉</div>}
      </div>
    </Card>
  );
}

function PendingLeaveItem({ leave, onApprove, onReject }) {
  const employee = leave.employee || {};
  return (
    <div className="flex items-center justify-between border-b border-gray-100 py-2 dark:border-slate-800">
      <div className="flex min-w-0 items-center gap-2">
        <Avatar name={employee.name} small />
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-gray-900 dark:text-slate-100">{employee.name || "Employee"}</p>
          <p className="truncate text-xs text-gray-400">{leave.leaveType} / {leave.days || 1} day(s)</p>
        </div>
      </div>
      <ReviewButtons onApprove={() => onApprove(leave)} onReject={() => onReject(leave)} />
    </div>
  );
}

function PendingAttendanceItem({ request, onReview }) {
  const employee = request.userId || {};
  return (
    <div className="flex items-center justify-between border-b border-gray-100 py-2 dark:border-slate-800">
      <div className="flex min-w-0 items-center gap-2">
        <Avatar name={employee.name} small />
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-gray-900 dark:text-slate-100">{employee.name || "Employee"}</p>
          <p className="truncate text-xs text-gray-400">Clock-in approval</p>
        </div>
      </div>
      <ReviewButtons onApprove={() => onReview(request, "approved")} onReject={() => onReview(request, "rejected")} />
    </div>
  );
}

function ReviewButtons({ onApprove, onReject }) {
  return (
    <div className="flex gap-1">
      <button onClick={onApprove} className="rounded border border-green-200 bg-green-50 px-2 py-1 text-xs text-green-700"><Check size={12} /></button>
      <button onClick={onReject} className="rounded border border-red-200 bg-red-50 px-2 py-1 text-xs text-red-700"><X size={12} /></button>
    </div>
  );
}

function ActivityFeed({ analytics, leaves }) {
  const feed = useMemo(() => {
    const attendanceItems = (analytics.recentLogs || []).map((log) => ({ type: "attendance", createdAt: log.createdAt, log }));
    const leaveItems = (leaves || []).map((leave) => ({ type: "leave", createdAt: leave.createdAt, leave }));
    return [...attendanceItems, ...leaveItems].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 10);
  }, [analytics.recentLogs, leaves]);
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-950 dark:text-white">Activity Feed</h2>
        <Link to="/attendance" className="text-xs font-bold text-blue-600 hover:text-blue-700">View all</Link>
      </div>
      <div className="mt-4">
        {feed.map((item, index) => item.type === "attendance" ? <AttendanceLog key={`${item.createdAt}-${index}`} log={item.log} /> : <LeaveLog key={`${item.createdAt}-${index}`} leave={item.leave} />)}
        {!feed.length && <EmptyState icon={Clock3} title="No recent activity" />}
      </div>
    </Card>
  );
}

function AttendanceLog({ log }) {
  const employee = log.userId || {};
  return (
    <div className="flex items-start gap-2 border-b border-gray-100 py-2 dark:border-slate-800">
      <Avatar name={employee.name} small neutral />
      <div>
        <p className="text-xs text-gray-700 dark:text-slate-300"><span className="font-medium">{employee.name || "Employee"}</span> checked in {log.isLate && <span className="text-amber-500">(late)</span>}</p>
        <p className="text-xs text-gray-400">{timeAgo(log.createdAt)}</p>
      </div>
    </div>
  );
}

function LeaveLog({ leave }) {
  const employee = leave.employee || {};
  return (
    <div className="flex items-start gap-2 border-b border-gray-100 py-2 dark:border-slate-800">
      <Avatar name={employee.name} small neutral />
      <div>
        <p className="text-xs text-gray-700 dark:text-slate-300"><span className="font-medium">{employee.name || "Employee"}</span> applied for {leave.leaveType} leave</p>
        <p className="text-xs text-gray-400">{timeAgo(leave.createdAt)}</p>
      </div>
    </div>
  );
}

function QuickActionsRow({ navigate, pendingLeaveCount, pendingAttendanceCount }) {
  return (
    <div className="flex flex-wrap gap-2 xl:justify-end">
      <QuickButton onClick={() => navigate("/employees?action=add")} icon={<Plus size={16} />} label="Add Employee" />
      <QuickButton onClick={() => navigate("/payroll?tab=runs&action=run")} icon={<IndianRupee size={16} />} label="Run Payroll" />
      <QuickButton onClick={() => navigate("/leaves?tab=requests")} icon={<Check size={16} />} label="Review Leaves" count={pendingLeaveCount} />
      <QuickButton onClick={() => navigate("/attendance?tab=approvals")} icon={<Clock3 size={16} />} label="Attendance Approvals" count={pendingAttendanceCount} />
    </div>
  );
}

function QuickButton({ onClick, icon, label, count }) {
  return (
    <button onClick={onClick} className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950">
      {icon}
      {label}
      {count > 0 && <span className="ml-1 rounded-full bg-white/20 px-1.5 text-xs text-white">{count}</span>}
    </button>
  );
}

function Avatar({ name = "Employee", small = false, neutral = false }) {
  const size = small ? "h-7 w-7 text-xs" : "h-9 w-9 text-sm";
  const color = neutral ? "bg-gray-100 text-gray-600" : "bg-blue-100 text-blue-700";
  return <div className={`${size} flex shrink-0 items-center justify-center rounded-full ${color}`}>{initials(name)}</div>;
}

function Badge({ children, tone = "slate" }) {
  const tones = {
    emerald: "bg-emerald-50 text-emerald-700 border-emerald-200",
    blue: "bg-blue-50 text-blue-700 border-blue-200",
    amber: "bg-amber-50 text-amber-700 border-amber-200",
    slate: "bg-gray-50 text-gray-700 border-gray-200"
  };
  return <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold capitalize ${tones[tone] || tones.slate}`}>{children}</span>;
}

function Chip({ children }) {
  return <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-600 dark:bg-slate-800 dark:text-slate-300">{children}</span>;
}

function getStatusCount(rows = [], status) {
  return Number(rows.find((item) => String(item._id).toLowerCase() === status.toLowerCase())?.count || 0);
}

function isCurrentMonth(value) {
  if (!value) return false;
  const date = new Date(value);
  const now = new Date();
  return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
}

function isLeaveActiveToday(leave) {
  const today = startOfDay(new Date()).getTime();
  return String(leave.status).toLowerCase() === "approved" && startOfDay(leave.startDate).getTime() <= today && startOfDay(leave.endDate).getTime() >= today;
}

function LeaveBalanceSection({ employees }) {
  const rows = employees.filter((employee) => String(employee.role || "").toLowerCase() === "employee");
  return (
    <Card className="p-5">
      <SectionHeader title="Employee Leave Balances" description="Current Casual Leave and Medical Leave balances after monthly accrual and carry-forward." />
      <div className="mt-5 grid max-h-[32rem] gap-3 overflow-y-auto pr-1 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((employee) => {
          const balance = employee.leaveBalance || {};
          return (
            <div key={employee._id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <p className="truncate text-sm font-semibold text-slate-950 dark:text-white">{employee.name || "Employee"}</p>
              <p className="mt-1 truncate text-xs text-slate-400">{employee.department || "Team"}</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <MiniStat label="Casual Leave" value={`${Number(balance.casual || 0)} day(s)`} />
                <MiniStat label="Medical Leave" value={`${Number(balance.medical ?? balance.sick ?? 0)} day(s)`} />
              </div>
            </div>
          );
        })}
        {!rows.length && <div className="sm:col-span-2 xl:col-span-3"><EmptyState icon={UserPlus} title="No employee balances available" /></div>}
      </div>
    </Card>
  );
}

function buildEmployeeHolidayCalendar(monthlyCalendar = [], holidays = []) {
  const holidayMap = new Map(holidays.map((holiday) => [dashboardHolidayDateKey(holiday.date), holiday]));
  const firstDate = monthlyCalendar[0]?.date ? new Date(monthlyCalendar[0].date) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const days = Array.from({ length: firstDate.getDay() }, (_, index) => ({ key: `blank-${index}`, blank: true }));

  monthlyCalendar.forEach((item) => {
    const date = new Date(item.date);
    const holiday = holidayMap.get(dashboardDateKey(date));
    days.push({
      ...item,
      key: dashboardDateKey(date),
      date,
      isToday: dashboardDateKey(date) === dashboardDateKey(new Date()),
      isHoliday: Boolean(item.isHoliday || holiday),
      holidayName: item.holidayName || holiday?.name || ""
    });
  });

  return days;
}

function getUpcomingHolidays(holidays = []) {
  const today = startOfDay(new Date());
  return [...holidays]
    .filter((holiday) => !holiday.isWeekend && String(holiday.type || "").toLowerCase() !== "weekend")
    .filter((holiday) => parseDashboardHolidayDate(holiday.date) >= today)
    .sort((a, b) => dashboardHolidayDateKey(a.date).localeCompare(dashboardHolidayDateKey(b.date)));
}

function dashboardHolidayDateKey(value) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[1]}-${match[2]}-${match[3]}`;
  return dashboardDateKey(value);
}

function parseDashboardHolidayDate(value) {
  const [year, month, day] = dashboardHolidayDateKey(value).split("-").map(Number);
  return new Date(year, month - 1, day);
}

function dashboardDateKey(value) {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function startOfDay(value) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

function initials(name = "Employee") {
  return String(name).split(" ").filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "EM";
}

function formatDate(value, options = { month: "short", day: "numeric", year: "numeric" }) {
  if (!value) return "--";
  return new Date(value).toLocaleDateString("en-US", options);
}

function currency(value) {
  return `₹ ${Number(value || 0).toLocaleString("en-IN")}`;
}

function payrollMonthName(month) {
  return new Date(2026, Number(month) - 1, 1).toLocaleDateString("en-US", { month: "short" });
}

function timeAgo(value) {
  const diff = Date.now() - new Date(value).getTime();
  const minutes = Math.max(0, Math.floor(diff / 60000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}
