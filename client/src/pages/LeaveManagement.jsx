import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2, ChevronLeft, ChevronRight, Clock3, Plane, Plus, Trash2, Users, XCircle } from "lucide-react";
import Layout from "../components/Layout";
import api from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { getProfileImageUrl } from "../lib/assetUrl";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import Card, { SectionHeader } from "../components/ui/Card";
import EmptyState from "../components/ui/EmptyState";
import Modal from "../components/ui/Modal";
import Skeleton from "../components/ui/Skeleton";
import { confirmAction, notify } from "../lib/notify";

const leaveTypes = ["Casual", "Medical", "Emergency"];
const requestStatuses = ["all", "pending", "approved", "rejected"];
const inputClass = "h-11 w-full rounded-2xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 outline-none transition focus:border-blue-300 focus:ring-2 focus:ring-blue-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100";

export default function LeaveManagement() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const [tab, setTab] = useState(["overview", "requests", "holidays"].includes(requestedTab) ? requestedTab : "overview");
  const [leaves, setLeaves] = useState([]);
  const [requests, setRequests] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [overviewFilters] = useState({ department: "all", type: "all", from: "", to: "" });
  const [requestFilters, setRequestFilters] = useState({ status: "all", department: "all", type: "all", from: "", to: "" });
  const [rejectingId, setRejectingId] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [updatingId, setUpdatingId] = useState("");
  const [calendarDate, setCalendarDate] = useState(() => new Date());
  const [holidayModalOpen, setHolidayModalOpen] = useState(false);
  const [holidayForm, setHolidayForm] = useState({ date: "", name: "", type: "Regional" });
  const [savingHoliday, setSavingHoliday] = useState(false);

  const year = calendarDate.getFullYear();

  const changeTab = (nextTab) => {
    setTab(nextTab);
    setSearchParams(nextTab === "overview" ? {} : { tab: nextTab });
  };

  const loadLeaves = async () => {
    const params = toLeaveParams(overviewFilters);
    const { data } = await api.get("/leaves", { params });
    setLeaves(data || []);
  };

  const loadRequests = async () => {
    const params = toLeaveParams(requestFilters);
    const { data } = await api.get("/leaves/requests", { params });
    setRequests(data || []);
  };

  const loadHolidays = async () => {
    const { data } = await api.get("/holidays", { params: { year } });
    setHolidays(data || []);
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get("/leaves", { params: toLeaveParams(overviewFilters) }),
      api.get("/leaves/requests", { params: toLeaveParams(requestFilters) }),
      api.get("/holidays", { params: { year } })
    ]).then(([leaveRes, requestRes, holidayRes]) => {
      if (!active) return;
      setLeaves(leaveRes.data || []);
      setRequests(requestRes.data || []);
      setHolidays(holidayRes.data || []);
    }).catch(() => {
      // API errors are surfaced by the global notification interceptor.
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [overviewFilters, requestFilters, year]);

  const departments = useMemo(() => {
    const values = [...leaves, ...requests].map((leave) => leave.employee?.department).filter(Boolean);
    return Array.from(new Set(values)).sort();
  }, [leaves, requests]);

  const overviewRows = useMemo(() => leaves.filter((leave) => {
    if (leave.status !== "approved") return false;
    return inRange(startOfToday(), leave.startDate, leave.endDate);
  }), [leaves]);

  const pendingCount = requests.filter((leave) => leave.status === "pending").length;
  const stats = useMemo(() => buildStats(uniqueLeaves([...leaves, ...requests])), [leaves, requests]);
  const calendarItems = useMemo(() => buildMonthCalendar(calendarDate, holidays), [calendarDate, holidays]);
  const holidayList = useMemo(() => buildHolidayList(calendarDate, holidays), [calendarDate, holidays]);

  const updateRequest = async (leave, status, reason = "") => {
    if (status === "rejected") {
      const confirmed = await confirmAction({ title: "Reject leave request?", description: "The employee will see this request as rejected.", confirmLabel: "Reject leave" });
      if (!confirmed) return;
    }
    setUpdatingId(`${leave._id}-${status}`);
    try {
      await api.patch(`/leaves/requests/${leave._id}`, {
        status,
        rejectionReason: reason,
        approvedBy: user?.name || user?.email || "Admin",
        approvedAt: new Date().toISOString()
      });
      setRejectingId("");
      setRejectionReason("");
      await Promise.all([loadLeaves(), loadRequests()]);
      notify[status === "approved" ? "success" : "warning"](status === "approved" ? "Leave request approved." : "Leave request rejected.");
    } catch {
      // API errors are surfaced by the global notification interceptor.
    } finally {
      setUpdatingId("");
    }
  };

  const addHoliday = async (event) => {
    event.preventDefault();
    setSavingHoliday(true);
    try {
      const { data } = await api.post("/holidays", holidayForm);
      setHolidays((current) => [...current.filter((holiday) => holiday._id !== data?._id), data].sort((a, b) => new Date(a.date) - new Date(b.date)));
      setHolidayForm({ date: "", name: "", type: "Regional" });
      setHolidayModalOpen(false);
      await loadHolidays();
      notify.success("Holiday added successfully.");
    } catch {
      // API errors are surfaced by the global notification interceptor.
    } finally {
      setSavingHoliday(false);
    }
  };

  const deleteHoliday = async (holiday) => {
    const confirmed = await confirmAction({ title: "Delete holiday?", description: `${holiday.name} will be permanently removed.`, confirmLabel: "Delete holiday" });
    if (!confirmed) return;
    await api.delete(`/holidays/${holiday._id}`);
    await loadHolidays();
    notify.success("Holiday deleted successfully.");
  };

  return (
    <Layout>
      <main className="mx-auto max-w-[1600px] space-y-5">
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
          <TabButton active={tab === "overview"} onClick={() => changeTab("overview")}>Overview</TabButton>
          <TabButton active={tab === "requests"} onClick={() => changeTab("requests")}>Leave Requests <TabCount>{pendingCount}</TabCount></TabButton>
          <TabButton active={tab === "holidays"} onClick={() => changeTab("holidays")}>Holiday Calendar</TabButton>
          </div>
          {tab === "holidays" && <Button onClick={() => setHolidayModalOpen(true)} size="sm" icon={Plus}>Add Holiday</Button>}
        </div>

        {loading ? <LoadingGrid /> : (
          <>
            {tab === "overview" && <LeaveOverview stats={stats} rows={overviewRows} />}
            {tab === "requests" && (
              <LeaveRequests
                rows={requests}
                filters={requestFilters}
                setFilters={setRequestFilters}
                departments={departments}
                updatingId={updatingId}
                rejectingId={rejectingId}
                setRejectingId={setRejectingId}
                rejectionReason={rejectionReason}
                setRejectionReason={setRejectionReason}
                onUpdate={updateRequest}
              />
            )}
            {tab === "holidays" && (
              <HolidayCalendar
                month={calendarDate}
                setMonth={setCalendarDate}
                days={calendarItems}
                holidays={holidayList}
                onAdd={() => setHolidayModalOpen(true)}
                onDelete={deleteHoliday}
              />
            )}
          </>
        )}
      </main>

      <Modal open={holidayModalOpen} title="Add Holiday" onClose={() => setHolidayModalOpen(false)}>
        <form onSubmit={addHoliday} className="space-y-3">
          <Field label="Date"><input required type="date" value={holidayForm.date} onChange={(event) => setHolidayForm({ ...holidayForm, date: event.target.value })} className={inputClass} /></Field>
          <Field label="Holiday Name"><input required value={holidayForm.name} onChange={(event) => setHolidayForm({ ...holidayForm, name: event.target.value })} className={inputClass} /></Field>
          <Field label="Type">
            <select value={holidayForm.type} onChange={(event) => setHolidayForm({ ...holidayForm, type: event.target.value })} className={inputClass}>
              <option>National</option>
              <option>Regional</option>
              <option>Optional</option>
            </select>
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setHolidayModalOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={savingHoliday}>{savingHoliday ? "Adding..." : "Add Holiday"}</Button>
          </div>
        </form>
      </Modal>
    </Layout>
  );
}

function LeaveOverview({ stats, rows }) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-[repeat(5,1fr)] gap-3">
        <Metric icon={Plane} label="Total Requests" value={stats.total} tone="blue" />
        <Metric icon={Clock3} label="Pending" value={stats.pending} tone="amber" />
        <Metric icon={CheckCircle2} label="Approved" value={stats.approved} tone="emerald" />
        <Metric icon={XCircle} label="Rejected" value={stats.rejected} tone="rose" />
        <Metric icon={Users} label="Employees on Leave" value={stats.onLeaveToday} tone="blue" />
      </div>
      <Card className="p-5 sm:p-6">
        <SectionHeader title="Employees Currently on Leave" actions={<Badge tone="blue">{rows.length}</Badge>} />
        <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
          <table className="w-full table-fixed text-left text-sm">
            <thead className="bg-slate-50 text-slate-500 dark:bg-slate-950 dark:text-slate-400">
              <tr>
                <th className="w-[32%] px-4 py-3 font-semibold">Employee</th>
                <th className="w-[18%] px-4 py-3 font-semibold">Department</th>
                <th className="w-[16%] px-4 py-3 font-semibold">Leave Type</th>
                <th className="w-[22%] px-4 py-3 font-semibold">From to To</th>
                <th className="w-[12%] px-4 py-3 text-right font-semibold">Days Remaining</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((leave) => <OverviewLeaveRow key={leave._id} leave={leave} />)}
            </tbody>
          </table>
          {!rows.length && <div className="p-5"><EmptyState icon={Plane} title="No employees on leave today" /></div>}
        </div>
      </Card>
    </div>
  );
}

function LeaveRequests({ rows, filters, setFilters, departments, updatingId, rejectingId, setRejectingId, rejectionReason, setRejectionReason, onUpdate }) {
  return (
    <Card className="p-5 sm:p-6">
      <SectionHeader title="Leave Requests" actions={<Badge tone="amber">{rows.filter((leave) => leave.status === "pending").length} pending</Badge>} />
      <LeaveFilters filters={filters} setFilters={setFilters} departments={departments} includeStatus />
      <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
        <table className="w-full table-fixed text-left text-sm">
          <thead className="bg-slate-50 text-slate-500 dark:bg-slate-950 dark:text-slate-400">
            <tr>
              <th className="w-[26%] px-3 py-3 font-semibold">Employee</th>
              <th className="w-[14%] px-3 py-3 font-semibold">Department</th>
              <th className="w-[13%] px-3 py-3 font-semibold">Leave Type</th>
              <th className="w-[16%] px-3 py-3 font-semibold">Dates</th>
              <th className="w-[8%] px-3 py-3 text-right font-semibold">Days</th>
              <th className="w-[11%] px-3 py-3 font-semibold">Status</th>
              <th className="w-[12%] px-3 py-3 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((leave) => (
              <RequestRow
                key={leave._id}
                leave={leave}
                updatingId={updatingId}
                rejectingId={rejectingId}
                setRejectingId={setRejectingId}
                rejectionReason={rejectionReason}
                setRejectionReason={setRejectionReason}
                onUpdate={onUpdate}
              />
            ))}
          </tbody>
        </table>
        {!rows.length && <div className="p-5"><EmptyState icon={Plane} title="No leave requests found" /></div>}
      </div>
    </Card>
  );
}

function LeaveFilters({ filters, setFilters, departments, includeStatus }) {
  return (
    <div className="mt-5 grid gap-3 xl:grid-cols-[minmax(260px,1fr)_220px_220px]">
      {includeStatus ? (
        <div className="flex flex-wrap gap-2">
          {requestStatuses.map((status) => (
            <button key={status} type="button" onClick={() => setFilters({ ...filters, status })} className={`rounded-full px-3 py-2 text-xs font-semibold capitalize transition ${filters.status === status ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"}`}>{status}</button>
          ))}
        </div>
      ) : <span />}
      <select value={filters.department} onChange={(event) => setFilters({ ...filters, department: event.target.value })} className={inputClass}>
        <option value="all">All departments</option>
        {departments.map((department) => <option key={department} value={department}>{department}</option>)}
      </select>
      <select value={filters.type} onChange={(event) => setFilters({ ...filters, type: event.target.value })} className={inputClass}>
        <option value="all">All leave types</option>
        {leaveTypes.map((type) => <option key={type} value={type}>{type}</option>)}
      </select>
    </div>
  );
}

function OverviewLeaveRow({ leave }) {
  return (
    <tr className="border-t border-slate-100 dark:border-slate-800">
      <td className="px-4 py-4"><EmployeeIdentity employee={leave.employee} compact /></td>
      <td className="truncate px-4 py-4 text-slate-600 dark:text-slate-300">{leave.employee?.department || "Unassigned"}</td>
      <td className="px-4 py-4"><LeaveTypeBadge type={leave.leaveType} /></td>
      <td className="truncate px-4 py-4 font-semibold text-slate-600 dark:text-slate-300">{shortDate(leave.startDate)} to {shortDate(leave.endDate)}</td>
      <td className="px-4 py-4 text-right font-semibold text-slate-700 dark:text-slate-200">{daysRemaining(leave.endDate)}</td>
    </tr>
  );
}

function RequestRow({ leave, updatingId, rejectingId, setRejectingId, rejectionReason, setRejectionReason, onUpdate }) {
  const pending = leave.status === "pending";
  return (
    <>
      <tr className="border-t border-slate-100 align-top dark:border-slate-800">
        <td className="px-3 py-4"><EmployeeIdentity employee={leave.employee} compact /></td>
        <td className="truncate px-3 py-4 text-slate-600 dark:text-slate-300">{leave.employee?.department || "Unassigned"}</td>
        <td className="px-3 py-4"><LeaveTypeBadge type={leave.leaveType} /></td>
        <td className="truncate px-3 py-4 text-slate-600 dark:text-slate-300">{shortDate(leave.startDate)} - {shortDate(leave.endDate)}</td>
        <td className="px-3 py-4 text-right text-slate-600 dark:text-slate-300">{leave.days || countDays(leave.startDate, leave.endDate)}</td>
        <td className="px-3 py-4"><Badge tone={statusTone(leave.status)}>{leave.status}</Badge></td>
        <td className="px-3 py-4">
          {pending ? (
            <div className="flex justify-end gap-2">
              <Button disabled={Boolean(updatingId)} onClick={() => onUpdate(leave, "approved")} size="sm">Approve</Button>
              <Button disabled={Boolean(updatingId)} onClick={() => setRejectingId(rejectingId === leave._id ? "" : leave._id)} variant="danger" size="sm">Reject</Button>
            </div>
          ) : (
            <p className="text-right text-xs font-semibold text-slate-500 dark:text-slate-400">{leave.approvedBy?.name || "Admin"}<br />{shortDate(leave.approvedAt || leave.updatedAt)}</p>
          )}
        </td>
      </tr>
      {rejectingId === leave._id && (
        <tr className="border-t border-rose-100 bg-rose-50/70 dark:border-rose-500/20 dark:bg-rose-500/10">
          <td colSpan={7} className="px-3 py-3">
            <div className="flex gap-2">
              <input value={rejectionReason} onChange={(event) => setRejectionReason(event.target.value)} placeholder="Optional rejection reason" className={inputClass} />
              <Button disabled={Boolean(updatingId)} onClick={() => onUpdate(leave, "rejected", rejectionReason)} variant="danger">Submit</Button>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

function HolidayCalendar({ month, setMonth, days, holidays, onAdd, onDelete }) {
  return (
    <div className="space-y-5">
      <Card className="p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <SectionHeader title={month.toLocaleDateString(undefined, { month: "long", year: "numeric" })} />
          <div className="flex gap-2">
            <Button variant="outline" size="sm" icon={ChevronLeft} onClick={() => setMonth(addMonths(month, -1))}>Prev</Button>
            <Button variant="outline" size="sm" icon={ChevronRight} onClick={() => setMonth(addMonths(month, 1))}>Next</Button>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-7 gap-2 text-center text-xs font-semibold uppercase text-slate-400">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <span key={day}>{day}</span>)}
        </div>
        <div className="mt-2 grid grid-cols-7 gap-2">
          {days.map((day) => <CalendarCell key={day.key} day={day} />)}
        </div>
      </Card>
      <Card className="p-5 sm:p-6">
        <SectionHeader title="Holiday List" actions={<Button onClick={onAdd} size="sm" icon={Plus}>Add Holiday</Button>} />
        <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500 dark:bg-slate-950 dark:text-slate-400">
              <tr>{["Date", "Day", "Holiday Name", "Type", ""].map((label) => <th key={label} className="px-3 py-3 font-semibold">{label}</th>)}</tr>
            </thead>
            <tbody>
              {holidays.map((holiday) => (
                <tr key={holiday._id || `${holiday.date}-${holiday.name}`} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="px-3 py-3">{shortDate(holiday.date)}</td>
                  <td className="px-3 py-3">{parseHolidayDisplayDate(holiday.date).toLocaleDateString(undefined, { weekday: "long" })}</td>
                  <td className="px-3 py-3 font-semibold text-slate-800 dark:text-slate-100">{holiday.name}</td>
                  <td className="px-3 py-3"><HolidayTypeBadge type={holiday.type} /></td>
                  <td className="px-3 py-3 text-right">{canDeleteHoliday(holiday) && <button type="button" title="Delete holiday" onClick={() => onDelete(holiday)} className="rounded-lg p-2 text-rose-600 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10"><Trash2 size={16} /></button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function CalendarCell({ day }) {
  if (day.blank) return <div className="min-h-24 rounded-2xl" />;
  const fillClass = day.type === "Weekend"
    ? "bg-slate-100 dark:bg-slate-900"
    : day.type === "National"
      ? "bg-amber-50 dark:bg-amber-500/10"
      : "bg-white dark:bg-slate-950";
  const borderClass = day.today
    ? "border-blue-500"
    : day.type === "National"
      ? "border-amber-200 dark:border-amber-500/20"
      : "border-slate-200 dark:border-slate-800";
  return (
    <div className={`min-h-24 rounded-2xl border p-2 ${fillClass} ${borderClass}`}>
      <p className="text-sm font-bold text-slate-900 dark:text-white">{day.date.getDate()}</p>
      <p className="mt-2 line-clamp-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">{day.label}</p>
    </div>
  );
}

function EmployeeIdentity({ employee = {} }) {
  const person = employee && typeof employee === "object" ? employee : {};
  const src = getProfileImageUrl(person);
  return (
    <div className="flex min-w-0 items-center gap-3">
      {src ? <img src={src} alt={person.name || "Employee"} className="h-10 w-10 shrink-0 rounded-full object-cover" /> : <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-sm font-bold text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">{initials(person.name)}</span>}
      <div className="min-w-0">
        <p className="truncate font-semibold text-slate-950 dark:text-white">{person.name || "Employee"}</p>
        <p className="truncate font-mono text-xs text-slate-500 dark:text-slate-400">{person.employeeId || "EMS"}</p>
      </div>
    </div>
  );
}

function Metric({ icon, label, value, tone }) {
  const Icon = icon;
  return (
    <Card className="p-4">
      <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${toneBg(tone)}`}><Icon size={18} /></span>
      <p className="mt-4 text-2xl font-bold text-slate-950 dark:text-white">{value}</p>
      <p className="mt-1 text-sm font-semibold text-slate-500 dark:text-slate-400">{label}</p>
    </Card>
  );
}

function TabButton({ active, onClick, children }) {
  return <button type="button" onClick={onClick} className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition ${active ? "bg-blue-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}>{children}</button>;
}

function TabCount({ children }) {
  return <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">{children}</span>;
}

function Field({ label, children }) {
  return <label className="block"><span className="mb-1 block text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">{label}</span>{children}</label>;
}

function LeaveTypeBadge({ type }) {
  return <Badge tone={leaveTypeTone(type)}>{displayLeaveType(type)}</Badge>;
}

function HolidayTypeBadge({ type }) {
  const tone = type === "National" ? "amber" : type === "Weekend" ? "slate" : "blue";
  return <Badge tone={tone}>{type || "Regional"}</Badge>;
}

function LoadingGrid() {
  return <div className="grid gap-4 md:grid-cols-4">{Array.from({ length: 8 }).map((_, index) => <Skeleton key={index} className="h-32" />)}</div>;
}

function toLeaveParams(filters) {
  return {
    status: filters.status === "all" ? "" : filters.status,
    department: filters.department === "all" ? "" : filters.department,
    type: filters.type === "all" ? "" : String(filters.type || "").toLowerCase(),
    from: filters.from,
    to: filters.to
  };
}

function buildStats(leaves) {
  const today = startOfToday();
  return {
    total: leaves.length,
    approved: leaves.filter((leave) => leave.status === "approved").length,
    rejected: leaves.filter((leave) => leave.status === "rejected").length,
    onLeaveToday: leaves.filter((leave) => leave.status === "approved" && inRange(today, leave.startDate, leave.endDate)).length,
    pending: leaves.filter((leave) => leave.status === "pending").length
  };
}

function uniqueLeaves(leaves = []) {
  return Array.from(new Map(leaves.map((leave) => [String(leave._id || `${leave.employee?._id}-${leave.startDate}`), leave])).values());
}

function buildMonthCalendar(monthDate, holidays) {
  const start = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1);
  const end = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0);
  const holidayMap = new Map(holidays.map((holiday) => [dateKey(holiday.date), holiday]));
  const days = [];
  for (let i = 0; i < start.getDay(); i += 1) days.push({ key: `blank-${i}`, blank: true });
  const cursor = new Date(start);
  while (cursor <= end) {
    const date = new Date(cursor);
    const holiday = holidayMap.get(dateKey(date));
    const weekend = date.getDay() === 0 || date.getDay() === 6;
    days.push({
      key: date.toISOString(),
      date,
      today: dateKey(date) === dateKey(new Date()),
      type: holiday?.type || (weekend ? "Weekend" : "Working"),
      label: holiday?.name || (weekend ? "Weekend" : "")
    });
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

function buildHolidayList(monthDate, holidays) {
  return holidays
    .filter((holiday) => !holiday.isWeekend && String(holiday.type || "").toLowerCase() !== "weekend")
    .filter((holiday) => parseHolidayDisplayDate(holiday.date).getMonth() === monthDate.getMonth())
    .sort((a, b) => dateKey(a.date).localeCompare(dateKey(b.date)));
}

function canDeleteHoliday(holiday) {
  return holiday._id && !String(holiday._id).startsWith("national-") && !holiday.isNationalHoliday && holiday.type !== "National" && !holiday.isWeekend;
}

function daysRemaining(endDate) {
  return Math.max(0, Math.floor((normalizeDate(endDate) - startOfToday()) / 86400000) + 1);
}

function leaveTypeTone(type) {
  const normalized = String(type).toLowerCase();
  if (normalized === "sick") return "rose";
  if (normalized === "casual") return "blue";
  if (normalized === "earned" || normalized === "paid") return "emerald";
  if (normalized === "unpaid") return "amber";
  return "slate";
}

function statusTone(status) {
  if (status === "pending") return "amber";
  if (status === "approved") return "emerald";
  if (status === "rejected") return "rose";
  return "slate";
}

function toneBg(tone) {
  const tones = {
    blue: "bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300",
    amber: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300",
    emerald: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300",
    rose: "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300"
  };
  return tones[tone] || tones.blue;
}

function displayLeaveType(type) {
  if (type === "paid") return "Earned";
  return capitalize(type || "Leave");
}

function inRange(date, start, end) {
  const target = normalizeDate(date);
  return target >= normalizeDate(start) && target <= normalizeDate(end);
}

function countDays(start, end) {
  return Math.floor((normalizeDate(end) - normalizeDate(start)) / 86400000) + 1;
}

function addMonths(date, amount) {
  return new Date(date.getFullYear(), date.getMonth() + amount, 1);
}

function startOfToday() {
  return normalizeDate(new Date());
}

function normalizeDate(value) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

function dateKey(value) {
  if (typeof value === "string") {
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) return `${match[1]}-${match[2]}-${match[3]}`;
  }

  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function parseHolidayDisplayDate(value) {
  const [year, month, day] = dateKey(value).split("-").map(Number);
  return new Date(year, month - 1, day);
}

function shortDate(value) {
  if (!value) return "--";
  return parseHolidayDisplayDate(value).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function initials(name = "Employee") {
  return String(name).split(" ").filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "EM";
}

function capitalize(value = "") {
  return String(value).charAt(0).toUpperCase() + String(value).slice(1);
}
