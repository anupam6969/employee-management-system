import { useCallback, useEffect, useMemo, useState } from "react";
import { Banknote, CalendarDays, CheckCircle2, Clock3, Download, Edit3, Eye, FileText, Play, Plus, ReceiptText, RefreshCw, Search, Settings, ShieldCheck, UserRound, WalletCards, X } from "lucide-react";
import Layout from "../components/Layout";
import api from "../lib/api";
import { getProfileImageUrl } from "../lib/assetUrl";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import Card, { SectionHeader } from "../components/ui/Card";
import EmptyState from "../components/ui/EmptyState";
import Modal from "../components/ui/Modal";
import Skeleton from "../components/ui/Skeleton";
import { useAuth } from "../context/AuthContext";

const tabs = ["Overview", "Employees", "Payroll Runs", "Payslips", "Settings"];
const inputClass = "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 outline-none transition focus:border-blue-300 focus:ring-2 focus:ring-blue-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100";
const searchInputClass = "h-10 w-full bg-transparent text-sm font-semibold text-slate-700 outline-none placeholder:text-slate-400 dark:text-slate-100";

export default function Payroll() {
  const { user } = useAuth();
  const isAdmin = String(user?.role || "").toLowerCase() === "admin";
  const now = new Date();
  const [activeTab, setActiveTab] = useState("Overview");
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [summary, setSummary] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [runs, setRuns] = useState([]);
  const [payslips, setPayslips] = useState([]);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [employeeFilters, setEmployeeFilters] = useState({ department: "all", status: "all", query: "" });
  const [payslipFilters, setPayslipFilters] = useState({ department: "all", query: "", month: `${year}-${String(month).padStart(2, "0")}` });
  const [editingEmployee, setEditingEmployee] = useState(null);
  const [viewPayslip, setViewPayslip] = useState(null);
  const [runModalOpen, setRunModalOpen] = useState(false);
  const [selectedRun, setSelectedRun] = useState(null);

  const loadData = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [summaryRes, employeeRes, runsRes, payslipRes, settingsRes] = await Promise.all([
        api.get("/payroll/summary", { params: { month, year } }),
        api.get("/payroll/employees"),
        api.get("/payroll/runs"),
        api.get("/payroll/payslips", { params: { month, year } }),
        api.get("/payroll/settings")
      ]);
      setSummary(summaryRes.data || null);
      setEmployees(employeeRes.data || []);
      setRuns(runsRes.data || []);
      setPayslips(payslipRes.data || []);
      setSettings(settingsRes.data || null);
      setPayrollCurrency(settingsRes.data?.currency);
    } catch (error) {
      setMessage(error.response?.data?.message || "Unable to load payroll data.");
    } finally {
      setLoading(false);
    }
  }, [isAdmin, month, year]);

  useEffect(() => {
    void Promise.resolve().then(loadData);
  }, [loadData]);

  const departments = useMemo(() => Array.from(new Set(employees.map((employee) => employee.department).filter(Boolean))).sort(), [employees]);
  const filteredEmployees = useMemo(() => filterEmployees(employees, employeeFilters), [employees, employeeFilters]);
  const filteredPayslips = useMemo(() => filterPayslips(payslips, payslipFilters), [payslips, payslipFilters]);

  const saveEmployee = async (payload) => {
    const { data } = await api.patch(`/payroll/employees/${editingEmployee._id}`, payload);
    setEmployees((current) => current.map((employee) => employee._id === data._id ? data : employee));
    setEditingEmployee(null);
    setMessage("Payroll employee details updated.");
    await loadData();
  };

  const runPayroll = async (payload) => {
    const { data } = await api.post("/payroll/runs", payload);
    setRunModalOpen(false);
    setMessage(`Payroll processed for ${data.created} employee(s).${data.attendanceLocked ? " Attendance locked." : ""}${data.payslipsSent ? " Payslip notifications sent." : ""}`);
    await loadData();
  };

  const saveSettings = async (payload) => {
    const { data } = await api.patch("/payroll/settings", payload);
    setSettings(data);
    setPayrollCurrency(data.currency);
    setMessage("Payroll settings saved.");
  };

  const downloadPdf = async (payslip) => {
    const { data } = await api.get(`/payroll/payslips/${payslip._id}/pdf`, { responseType: "blob" });
    const url = URL.createObjectURL(data);
    const link = document.createElement("a");
    link.href = url;
    link.download = `payslip-${payslip.month}-${payslip.year}.pdf`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (!isAdmin) {
    return <EmployeePayroll />;
  }

  return (
    <Layout>
      <main className="mx-auto max-w-[1600px] space-y-5">
        <PageHeader title="Payroll Management" actions={activeTab === "Payroll Runs" ? <Button onClick={() => setRunModalOpen(true)} icon={Plus}>Run Payroll</Button> : null} />
        {message && <div className="rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-700 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-300">{message}</div>}
        <TabBar activeTab={activeTab} setActiveTab={setActiveTab} />
        {loading ? <LoadingGrid /> : (
          <>
            {activeTab === "Overview" && <OverviewTab summary={summary} month={month} year={year} setMonth={setMonth} setYear={setYear} />}
            {activeTab === "Employees" && <EmployeesTab employees={filteredEmployees} payslips={payslips} departments={departments} filters={employeeFilters} setFilters={setEmployeeFilters} month={month} year={year} onEdit={setEditingEmployee} onPayslip={setViewPayslip} />}
            {activeTab === "Payroll Runs" && <PayrollRunsTab runs={runs} onView={setSelectedRun} onDownload={() => setMessage("Report download queued.")} />}
            {activeTab === "Payslips" && <PayslipsTab payslips={filteredPayslips} filters={payslipFilters} setFilters={setPayslipFilters} departments={departments} onView={setViewPayslip} onDownload={downloadPdf} />}
            {activeTab === "Settings" && <SettingsTab settings={settings} onSave={saveSettings} />}
          </>
        )}
      </main>
      <EmployeeDrawer employee={editingEmployee} onClose={() => setEditingEmployee(null)} onSave={saveEmployee} />
      <PayslipModal payslip={viewPayslip} onClose={() => setViewPayslip(null)} onDownload={downloadPdf} />
      <RunPayrollModal open={runModalOpen} employees={employees} summary={summary} month={month} year={year} onClose={() => setRunModalOpen(false)} onSubmit={runPayroll} />
      <RunDetailsModal run={selectedRun} onClose={() => setSelectedRun(null)} />
    </Layout>
  );
}

function EmployeePayroll() {
  const [payslips, setPayslips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [selectedPayslip, setSelectedPayslip] = useState(null);

  const loadPayslips = async () => {
    setLoading(true);
    setMessage("");
    try {
      const { data } = await api.get("/payroll/me");
      setPayslips(data || []);
    } catch (error) {
      setMessage(error.response?.data?.message || "Unable to load your payroll.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    api.get("/payroll/me").then(({ data }) => {
      if (!active) return;
      setPayslips(data || []);
      setLoading(false);
    }).catch((error) => {
      if (!active) return;
      setMessage(error.response?.data?.message || "Unable to load your payroll.");
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const downloadMyPdf = async (payslip) => {
    const { data } = await api.get(`/payroll/me/${payslip._id}/pdf`, { responseType: "blob" });
    const url = URL.createObjectURL(data);
    const link = document.createElement("a");
    link.href = url;
    link.download = `payslip-${payslip.month}-${payslip.year}.pdf`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const latest = payslips[0];

  return (
    <Layout>
      <main className="mx-auto w-full max-w-[1600px] space-y-6">
        <section className="rounded-2xl bg-gradient-to-r from-slate-950 via-blue-700 to-emerald-600 p-6 text-white shadow-soft sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <Badge tone="blue" className="bg-white/15 text-white ring-white/20">Employee Payroll</Badge>
              <h1 className="mt-4 text-3xl font-bold tracking-tight">My Payslips</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-blue-100">View your generated salary slips, payroll status, deductions, and net salary.</p>
            </div>
            <Button disabled={loading} onClick={loadPayslips} variant="outline" icon={RefreshCw} className="border-white/30 bg-white/10 text-white hover:bg-white/20">
              {loading ? "Refreshing..." : "Refresh"}
            </Button>
          </div>
        </section>

        {message && <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">{message}</div>}

        {loading ? <LoadingGrid /> : (
          <>
            <section className="grid gap-4 md:grid-cols-3">
              <Metric icon={WalletCards} label="Latest Net Salary" value={currency(latest?.netSalary)} />
              <Metric icon={ReceiptText} label="Generated Payslips" value={payslips.length} />
              <Metric icon={CheckCircle2} label="Latest Status" value={latest?.status || "--"} />
            </section>
            <Card className="p-5 sm:p-6">
              <SectionHeader title="Payslip History" description="Your payroll records generated by admin." actions={<Badge tone="blue">{payslips.length} records</Badge>} />
              <div className="mt-5 grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
                {payslips.map((payslip) => <PayslipCard key={payslip._id} payslip={payslip} onView={setSelectedPayslip} onDownload={downloadMyPdf} />)}
              </div>
              {!payslips.length && <div className="mt-5"><EmptyState icon={ReceiptText} title="No payslips generated" description="Your payslips will appear here after admin processes payroll." /></div>}
            </Card>
          </>
        )}
      </main>
      <PayslipModal payslip={selectedPayslip} onClose={() => setSelectedPayslip(null)} onDownload={downloadMyPdf} />
    </Layout>
  );
}

function TabBar({ activeTab, setActiveTab }) {
  return (
    <div className="flex gap-6 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
      {tabs.map((tab) => (
        <button key={tab} type="button" onClick={() => setActiveTab(tab)} className={`whitespace-nowrap border-b-2 px-1 pb-3 text-sm font-semibold transition ${activeTab === tab ? "border-blue-600 text-blue-700 dark:text-blue-300" : "border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"}`}>{tab}</button>
      ))}
    </div>
  );
}

function PageHeader({ title, actions }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl">{title}</h1>
      {actions}
    </div>
  );
}

function OverviewTab({ summary, month, year, setMonth, setYear }) {
  const stats = summary?.stats || {};
  const breakdown = summary?.breakdown || {};
  const payrollMonth = `${monthName(month)} ${year}`;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-[repeat(6,1fr)]">
        <Metric icon={WalletCards} label="Total Payroll This Month" value={currency(stats.totalPayrollThisMonth)} />
        <Metric icon={UserRound} label="Total Employees Paid" value={stats.totalEmployeesPaid || 0} />
        <Metric icon={Clock3Icon} label="Pending Approvals" value={stats.pendingApprovals || 0} />
        <Metric icon={ShieldCheck} label="On Hold" value={stats.onHold || 0} />
        <Metric icon={Banknote} label="Net Salary Disbursed" value={currency(stats.netSalaryDisbursed)} />
        <Metric icon={CalendarDays} label="Next Payroll Date" value={shortDate(stats.nextPayrollDate)} />
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(360px,0.55fr)]">
        <Card className="overflow-hidden p-0">
          <div className="border-b border-slate-200 bg-slate-50/80 p-5 dark:border-slate-800 dark:bg-slate-950/40 sm:p-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <SectionHeader
                title="Payroll Calendar"
                description={`Review processing and salary disbursement dates for ${payrollMonth}.`}
                className="gap-2"
              />
              <div className="grid w-full gap-2 sm:max-w-sm sm:grid-cols-2">
                <select value={month} onChange={(event) => setMonth(Number(event.target.value))} className={inputClass}>{Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>{monthName(index + 1)}</option>)}</select>
                <input value={year} onChange={(event) => setYear(Number(event.target.value))} type="number" className={inputClass} />
              </div>
            </div>
            <PayrollScheduleCards month={month} year={year} schedule={summary?.schedule} />
          </div>
          <PayrollCalendarStrip month={month} year={year} schedule={summary?.schedule} />
        </Card>
        <Card className="p-5 sm:p-6">
          <SectionHeader
            title="Payroll Summary"
            description="Earnings, deductions and payable amount for the selected cycle."
          />
          <PayrollSummaryPanel breakdown={breakdown} />
        </Card>
      </div>
    </div>
  );
}

function PayrollCalendarStrip({ month, year, schedule }) {
  const todayKey = dateKey(new Date());
  const days = new Date(year, month, 0).getDate();
  const processingDay = Number(schedule?.processingDay || 28);
  const disbursementDay = Math.min(Number(schedule?.disbursementDay || 30), days);
  const firstWeekday = new Date(year, month - 1, 1).getDay();
  const calendarCells = [
    ...Array.from({ length: firstWeekday }, (_, index) => ({ type: "blank", id: `blank-${index}` })),
    ...Array.from({ length: days }, (_, index) => ({ type: "day", day: index + 1 }))
  ];
  return (
    <div className="p-5 sm:p-6">
      <div className="mb-3 grid grid-cols-7 gap-2 text-center text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <span key={day}>{day}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-2">
        {calendarCells.map((cell) => {
          if (cell.type === "blank") return <div key={cell.id} className="min-h-[84px] rounded-xl bg-slate-50/60 dark:bg-slate-950/30" />;
          const key = dateKey(new Date(year, month - 1, cell.day));
          const isProcessing = cell.day === processingDay;
          const isDisbursement = cell.day === disbursementDay;
          const isToday = key === todayKey;
          return (
            <div key={cell.day} className={`min-h-[84px] rounded-xl border p-2 transition ${isToday ? "border-blue-300 bg-blue-50/70 ring-2 ring-blue-500/20 dark:border-blue-500/40 dark:bg-blue-500/10" : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950"}`}>
              <div className="flex items-start justify-between gap-1">
                <span className={`flex h-7 w-7 items-center justify-center rounded-lg text-sm font-bold ${isToday ? "bg-blue-600 text-white" : "text-slate-700 dark:text-slate-200"}`}>{cell.day}</span>
                {(isProcessing || isDisbursement) && <span className={`h-2 w-2 rounded-full ${isProcessing ? "bg-amber-500" : "bg-emerald-500"}`} />}
              </div>
              <div className="mt-3 space-y-1">
                {isProcessing && <CalendarPill tone="amber">Processing</CalendarPill>}
                {isDisbursement && <CalendarPill tone="emerald">Disburse</CalendarPill>}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap gap-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
        <LegendDot className="bg-blue-600" label="Today" />
        <LegendDot className="bg-amber-500" label="Processing" />
        <LegendDot className="bg-emerald-500" label="Disbursement" />
      </div>
    </div>
  );
}

function PayrollScheduleCards({ month, year, schedule }) {
  const days = new Date(year, month, 0).getDate();
  const processingDay = Number(schedule?.processingDay || 28);
  const disbursementDay = Math.min(Number(schedule?.disbursementDay || 30), days);
  return (
    <div className="mt-5 grid gap-3 sm:grid-cols-2">
      <ScheduleCard icon={Clock3} label="Processing starts" value={fullDate(year, month, processingDay)} tone="amber" />
      <ScheduleCard icon={CheckCircle2} label="Salary disbursement" value={fullDate(year, month, disbursementDay)} tone="emerald" />
    </div>
  );
}

function PayrollSummaryPanel({ breakdown }) {
  const rows = [
    { label: "Basic Salary", value: breakdown.basicSalary, tone: "blue" },
    { label: "HRA", value: breakdown.hra, tone: "cyan" },
    { label: "Allowances", value: breakdown.allowances, tone: "violet" }
  ];
  const grossSalary = Number(breakdown.grossSalary || 0);
  const deductions = Number(breakdown.deductions || 0);
  const netPayable = Number(breakdown.netPayable || 0);
  return (
    <div className="mt-5 space-y-4">
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-500/20 dark:bg-emerald-500/10">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-700 dark:text-emerald-300">Net Payable</p>
        <p className="mt-2 text-3xl font-bold tracking-tight text-emerald-900 dark:text-emerald-100">{currency(netPayable)}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
        <SummaryTotal icon={Banknote} label="Gross Salary" value={grossSalary} />
        <SummaryTotal icon={ReceiptText} label="Deductions" value={deductions} danger />
      </div>
      <div className="space-y-3">
        {rows.map((row) => <SummaryMeter key={row.label} {...row} max={grossSalary} />)}
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800">
        <SummaryLine label="Gross Salary total" value={grossSalary} />
        <SummaryLine label="Total Deductions" value={deductions} deduction />
        <SummaryLine label="Net Payable" value={netPayable} bold />
      </div>
    </div>
  );
}

function EmployeesTab({ employees, payslips, departments, filters, setFilters, month, year, onEdit, onPayslip }) {
  const handleView = (employee) => {
    const payslip = payslips.find((item) => String(item.employee?._id || item.employee) === String(employee._id));
    onPayslip(payslip || buildEmployeePayrollPreview(employee, month, year));
  };

  return (
    <Card className="overflow-hidden p-0">
      <div className="border-b border-slate-200 bg-slate-50/70 p-5 dark:border-slate-800 dark:bg-slate-950/40 sm:p-6">
        <SectionHeader
          title="Payroll Employees"
          description="Review salary setup, bank details and current-cycle payslip preview."
        />
      </div>
      <div className="p-5 sm:p-6">
      <FilterBar filters={filters} setFilters={setFilters} departments={departments} />
      <div className="mt-5 hidden overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 xl:block">
        <table className="w-full text-left text-sm">
          <colgroup>
            <col className="w-[24%]" />
            <col className="w-[11%]" />
            <col className="w-[13%]" />
            <col className="w-[11%]" />
            <col className="w-[11%]" />
            <col className="w-[15%]" />
            <col className="w-[8%]" />
            <col className="w-[7%]" />
          </colgroup>
          <thead className="bg-slate-50 text-slate-500 dark:bg-slate-950 dark:text-slate-400">
            <tr>{["Employee", "Department", "Designation", "CTC", "Basic", "Bank", "Status", "Actions"].map((label) => <th key={label} className="px-3 py-3 font-semibold">{label}</th>)}</tr>
          </thead>
          <tbody>{employees.map((employee) => <EmployeeRow key={employee._id} employee={employee} onEdit={onEdit} onView={handleView} />)}</tbody>
        </table>
        {!employees.length && <div className="p-5"><EmptyState icon={UserRound} title="No employees found" /></div>}
      </div>
      <div className="mt-5 grid gap-3 xl:hidden">
        {employees.map((employee) => <EmployeePayrollCard key={employee._id} employee={employee} onEdit={onEdit} onView={handleView} />)}
        {!employees.length && <div className="rounded-xl border border-slate-200 p-5 dark:border-slate-800"><EmptyState icon={UserRound} title="No employees found" /></div>}
      </div>
      </div>
    </Card>
  );
}

function EmployeeRow({ employee, onEdit, onView }) {
  const details = employee.payrollDetails || {};
  return (
    <tr className="border-t border-slate-100 transition hover:bg-slate-50/70 dark:border-slate-800 dark:hover:bg-slate-950/40">
      <td className="px-3 py-4"><Person employee={employee} size="lg" /></td>
      <td className="px-3 py-4"><Chip>{employee.department || "Unassigned"}</Chip></td>
      <td className="truncate px-3 py-4 text-slate-600 dark:text-slate-300">{employee.designation || "Employee"}</td>
      <td className="px-3 py-4 text-slate-500">{currency(Number(employee.salary || details.basicSalary || 0) * 12)}</td>
      <td className="px-3 py-4 font-semibold">{currency(details.basicSalary || employee.salary)}</td>
      <td className="px-3 py-4 text-slate-600 dark:text-slate-300"><p className="truncate">{maskBank(details.bankName, details.bankAccount)}</p><p className="truncate font-mono text-xs text-slate-400">{maskPan(details.pan)}</p></td>
      <td className="px-3 py-4"><PayrollStatus status={details.status || "Active"} /></td>
      <td className="px-3 py-4"><div className="flex flex-col gap-2"><Button size="sm" variant="outline" icon={Edit3} onClick={() => onEdit(employee)}>Edit</Button><Button size="sm" variant="outline" icon={Eye} onClick={() => onView(employee)}>View</Button></div></td>
    </tr>
  );
}

function EmployeePayrollCard({ employee, onEdit, onView }) {
  const details = employee.payrollDetails || {};
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-soft dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-3">
        <Person employee={employee} size="lg" />
        <PayrollStatus status={details.status || "Active"} />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <InfoTile label="Department" value={employee.department || "Unassigned"} />
        <InfoTile label="Designation" value={employee.designation || "Employee"} />
        <InfoTile label="CTC" value={currency(Number(employee.salary || details.basicSalary || 0) * 12)} />
        <InfoTile label="Basic" value={currency(details.basicSalary || employee.salary)} strong />
      </div>
      <div className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-600 dark:bg-slate-950 dark:text-slate-300">
        <p className="truncate font-semibold">{maskBank(details.bankName, details.bankAccount)}</p>
        <p className="mt-1 truncate font-mono text-xs text-slate-400">{maskPan(details.pan)}</p>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button size="sm" variant="outline" icon={Edit3} onClick={() => onEdit(employee)}>Edit</Button>
        <Button size="sm" icon={Eye} onClick={() => onView(employee)}>View</Button>
      </div>
    </div>
  );
}

function PayrollRunsTab({ runs, onView, onDownload }) {
  return (
    <Card className="p-5 sm:p-6">
      <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full table-fixed text-left text-sm">
          <colgroup>
            <col className="w-[20%]" />
            <col className="w-[12%]" />
            <col className="w-[16%]" />
            <col className="w-[16%]" />
            <col className="w-[16%]" />
            <col className="w-[10%]" />
            <col className="w-[10%]" />
          </colgroup>
          <thead className="bg-slate-50 text-slate-500 dark:bg-slate-950 dark:text-slate-400"><tr>{["Month", "Employees", "Gross", "Deductions", "Net", "Status", "Actions"].map((label) => <th key={label} className="px-4 py-3 font-semibold">{label}</th>)}</tr></thead>
          <tbody>{runs.map((run) => <tr key={run._id} className="border-t border-slate-100 dark:border-slate-800"><td className="px-4 py-4 font-semibold">{monthName(run.month)} {run.year}</td><td className="px-4 py-4">{run.employeeCount}</td><td className="px-4 py-4">{currency(run.grossAmount)}</td><td className="px-4 py-4">{currency(run.deductions)}</td><td className="px-4 py-4 font-semibold">{currency(run.netDisbursed)}</td><td className="px-4 py-4"><RunStatus status={run.status} /></td><td className="px-4 py-4"><div className="flex flex-col gap-2"><Button size="sm" variant="outline" onClick={() => onView(run)}>View</Button><Button size="sm" variant="outline" icon={Download} onClick={onDownload}>Report</Button></div></td></tr>)}</tbody>
        </table>
        {!runs.length && <div className="p-5"><EmptyState icon={Play} title="No payroll runs yet" /></div>}
      </div>
    </Card>
  );
}

function PayslipsTab({ payslips, filters, setFilters, departments, onView, onDownload }) {
  return (
    <Card className="overflow-hidden p-0">
      <div className="border-b border-slate-200 bg-slate-50/70 p-5 dark:border-slate-800 dark:bg-slate-950/40 sm:p-6">
        <SectionHeader
          title="Payslips"
          description="View generated salary slips and download PDFs for the selected payroll cycle."
        />
      </div>
      <div className="p-5 sm:p-6">
      <div className="grid gap-3 lg:grid-cols-[180px_220px_minmax(260px,1fr)]">
        <input type="month" value={filters.month} onChange={(event) => setFilters({ ...filters, month: event.target.value })} className={inputClass} />
        <select value={filters.department} onChange={(event) => setFilters({ ...filters, department: event.target.value })} className={inputClass}><option value="all">All departments</option>{departments.map((department) => <option key={department}>{department}</option>)}</select>
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 dark:border-slate-800 dark:bg-slate-950"><Search size={16} className="text-slate-400" /><input value={filters.query} onChange={(event) => setFilters({ ...filters, query: event.target.value })} placeholder="Search employee" className={searchInputClass} /></div>
      </div>
      <div className="mt-5 hidden overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 xl:block">
        <table className="w-full text-left text-sm">
          <colgroup>
            <col className="w-[32%]" />
            <col className="w-[13%]" />
            <col className="w-[13%]" />
            <col className="w-[13%]" />
            <col className="w-[13%]" />
            <col className="w-[8%]" />
            <col className="w-[8%]" />
          </colgroup>
          <thead className="bg-slate-50 text-slate-500 dark:bg-slate-950 dark:text-slate-400"><tr>{["Employee", "Month", "Gross", "Deductions", "Net", "Status", "Actions"].map((label) => <th key={label} className="px-4 py-3 font-semibold">{label}</th>)}</tr></thead>
          <tbody>{payslips.map((payslip) => <PayslipRow key={payslip._id} payslip={payslip} onView={onView} onDownload={onDownload} />)}</tbody>
        </table>
        {!payslips.length && <div className="p-5"><EmptyState icon={ReceiptText} title="No payslips found" /></div>}
      </div>
      <div className="mt-5 grid gap-3 xl:hidden">
        {payslips.map((payslip) => <PayslipCard key={payslip._id} payslip={payslip} onView={onView} onDownload={onDownload} />)}
        {!payslips.length && <div className="rounded-xl border border-slate-200 p-5 dark:border-slate-800"><EmptyState icon={ReceiptText} title="No payslips found" /></div>}
      </div>
      </div>
    </Card>
  );
}

function PayslipRow({ payslip, onView, onDownload }) {
  return (
    <tr className="border-t border-slate-100 dark:border-slate-800">
      <td className="px-4 py-4"><Person employee={payslip.employee} /></td>
      <td className="px-4 py-4">{monthName(payslip.month)} {payslip.year}</td>
      <td className="px-4 py-4">{currency(gross(payslip))}</td>
      <td className="px-4 py-4">{currency(payslip.deductions)}</td>
      <td className="px-4 py-4 font-semibold">{currency(payslip.netSalary)}</td>
      <td className="px-4 py-4"><Badge tone={payslip.status === "pending" ? "amber" : "emerald"}>{payslip.status === "pending" ? "Pending" : "Generated"}</Badge></td>
      <td className="px-4 py-4"><div className="flex flex-col gap-2"><Button size="sm" variant="outline" icon={Eye} onClick={() => onView(payslip)}>View</Button><Button size="sm" variant="outline" icon={Download} onClick={() => onDownload(payslip)}>PDF</Button></div></td>
    </tr>
  );
}

function PayslipCard({ payslip, onView, onDownload }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-soft dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-3">
        <Person employee={payslip.employee} size="lg" />
        <Badge tone={payslip.status === "pending" ? "amber" : "emerald"}>{payslip.status === "pending" ? "Pending" : "Generated"}</Badge>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <InfoTile label="Month" value={`${monthName(payslip.month)} ${payslip.year}`} />
        <InfoTile label="Gross" value={currency(gross(payslip))} />
        <InfoTile label="Deductions" value={currency(payslip.deductions)} />
        <InfoTile label="Net" value={currency(payslip.netSalary)} strong />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button size="sm" variant="outline" icon={Eye} onClick={() => onView(payslip)}>View</Button>
        <Button size="sm" icon={Download} onClick={() => onDownload(payslip)}>PDF</Button>
      </div>
    </div>
  );
}

function SettingsTab({ settings, onSave }) {
  const [draft, setDraft] = useState(settings || {});
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setDraft(settings || {}), [settings]);
  if (!settings) return null;
  const updateComponent = (index, patch) => setDraft({ ...draft, components: draft.components.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item) });
  return (
    <div className="space-y-5">
      <Card className="p-5 sm:p-6"><SectionHeader title="Salary Components" actions={<Button size="sm" icon={Plus} onClick={() => setDraft({ ...draft, components: [...draft.components, { name: "New Component", type: "Earning", calculation: "Fixed", value: 0 }] })}>Add Component</Button>} /><div className="mt-5 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800"><table className="w-full table-fixed text-left text-sm"><colgroup><col className="w-[34%]" /><col className="w-[20%]" /><col className="w-[26%]" /><col className="w-[20%]" /></colgroup><thead className="bg-slate-50 text-slate-500 dark:bg-slate-950"><tr>{["Name", "Type", "Calculation", "Value"].map((label) => <th key={label} className="px-4 py-3">{label}</th>)}</tr></thead><tbody>{draft.components?.map((item, index) => <tr key={`${item.name}-${index}`} className="border-t border-slate-100 dark:border-slate-800"><td className="px-4 py-3"><input value={item.name} onChange={(event) => updateComponent(index, { name: event.target.value })} className={inputClass} /></td><td className="px-4 py-3"><select value={item.type} onChange={(event) => updateComponent(index, { type: event.target.value })} className={inputClass}><option>Earning</option><option>Deduction</option></select></td><td className="px-4 py-3"><select value={item.calculation} onChange={(event) => updateComponent(index, { calculation: event.target.value })} className={inputClass}><option>Fixed</option><option>% of Basic</option></select></td><td className="px-4 py-3"><input type="number" value={item.value} onChange={(event) => updateComponent(index, { value: Number(event.target.value) })} className={inputClass} /></td></tr>)}</tbody></table></div></Card>
      <Card className="p-5 sm:p-6"><SectionHeader title="Payroll Schedule" /><div className="mt-5 grid gap-4 md:grid-cols-4"><Field label="Processing Date"><input type="number" min="1" max="31" value={draft.processingDay || ""} onChange={(event) => setDraft({ ...draft, processingDay: Number(event.target.value) })} className={inputClass} /></Field><Field label="Disbursement Date"><input type="number" min="1" max="31" value={draft.disbursementDay || ""} onChange={(event) => setDraft({ ...draft, disbursementDay: Number(event.target.value) })} className={inputClass} /></Field><Field label="Currency"><select value={draft.currency || "INR"} onChange={(event) => setDraft({ ...draft, currency: event.target.value })} className={inputClass}>{["INR", "USD", "EUR", "GBP"].map((currencyCode) => <option key={currencyCode}>{currencyCode}</option>)}</select></Field><Field label="FY Start Month"><input type="number" min="1" max="12" value={draft.financialYearStartMonth || ""} onChange={(event) => setDraft({ ...draft, financialYearStartMonth: Number(event.target.value) })} className={inputClass} /></Field></div></Card>
      <Card className="p-5 sm:p-6"><SectionHeader title="Compliance" /><div className="mt-5 grid gap-4 md:grid-cols-4">{["autoCalculatePF", "autoCalculateESI", "autoCalculateTDS", "professionalTaxByState"].map((key) => <label key={key} className="flex items-center justify-between rounded-xl border border-slate-200 p-4 dark:border-slate-800"><span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{labelize(key)}</span><input type="checkbox" checked={Boolean(draft[key])} onChange={(event) => setDraft({ ...draft, [key]: event.target.checked })} /></label>)}<Field label="PF Rate"><input type="number" min="0" max="100" step="0.01" value={draft.pfRate || ""} onChange={(event) => setDraft({ ...draft, pfRate: Number(event.target.value) })} className={inputClass} /></Field><Field label="ESI Rate"><input type="number" min="0" max="100" step="0.01" value={draft.esiRate || ""} onChange={(event) => setDraft({ ...draft, esiRate: Number(event.target.value) })} className={inputClass} /></Field></div><Button className="mt-5" onClick={() => onSave(draft)}>Save Settings</Button></Card>
    </div>
  );
}

function EmployeeDrawer({ employee, onClose, onSave }) {
  const [form, setForm] = useState({});
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setForm(employee?.payrollDetails || {}), [employee]);
  if (!employee) return null;
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/40" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <aside className="ml-auto h-full w-full max-w-xl overflow-y-auto bg-white p-6 shadow-lift dark:bg-slate-900">
        <div className="flex items-center justify-between"><h2 className="text-xl font-bold text-slate-950 dark:text-white">Edit Payroll Details</h2><button onClick={onClose}><X size={20} /></button></div>
        <div className="mt-6 grid gap-4">{["basicSalary", "hra", "specialAllowance", "pfContribution", "bankName", "bankAccount", "pan"].map((key) => <Field key={key} label={labelize(key)}><input value={form[key] || ""} onChange={(event) => setForm({ ...form, [key]: event.target.value })} className={inputClass} /></Field>)}</div>
        <Button className="mt-6 w-full" onClick={() => onSave(form)}>Save</Button>
      </aside>
    </div>
  );
}

function PayslipModal({ payslip, onClose, onDownload }) {
  if (!payslip) return null;
  const employee = payslip.employee || {};
  const isPreview = Boolean(payslip._preview);
  return (
    <Modal open={Boolean(payslip)} title={isPreview ? "Payroll Preview" : "Payslip"} onClose={onClose} panelClassName="max-w-4xl">
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100">
        <div className="flex flex-col gap-4 bg-slate-50 p-5 dark:bg-slate-900 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Computing-Mind</p>
            <h3 className="mt-1 text-xl font-bold">{employee.name || "Employee"}</h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{employee.employeeId || "EMS"} • {employee.department || "Unassigned"}</p>
          </div>
          <div className="sm:text-right">
            <Badge tone={isPreview ? "amber" : payslip.status === "pending" ? "amber" : "emerald"}>{isPreview ? "Preview" : payslip.status || "Generated"}</Badge>
            <p className="mt-2 text-sm font-semibold text-slate-600 dark:text-slate-300">{monthName(payslip.month)} {payslip.year}</p>
          </div>
        </div>
        <div className="grid gap-5 p-5">
          <div>
            <InfoGrid rows={[["Employee Name", employee.name], ["Employee ID", employee.employeeId], ["Department", employee.department], ["Designation", employee.designation], ["PAN", maskPan(employee.payrollDetails?.pan)], ["Bank Account", maskBank(employee.payrollDetails?.bankName, employee.payrollDetails?.bankAccount)]]} />
            <Divider />
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <h3 className="text-sm font-bold uppercase tracking-[0.12em] text-emerald-600 dark:text-emerald-300">Earnings</h3>
                <PayLine label="Basic Salary" value={payslip.basicSalary} />
                <PayLine label="HRA" value={payslip.hra} />
                <PayLine label="Allowances" value={payslip.allowances} />
              </div>
              <div>
                <h3 className="text-sm font-bold uppercase tracking-[0.12em] text-rose-600 dark:text-rose-300">Deductions</h3>
                <PayLine label="PF" value={payslip.pfDeduction || 0} />
                <PayLine label="ESI" value={payslip.esiDeduction || 0} />
                <PayLine label="TDS" value={payslip.taxDeduction || 0} />
                <PayLine label="Prof. Tax" value={payslip.professionalTaxDeduction || 0} />
              </div>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900">
            <SummaryLine label="Gross" value={gross(payslip)} />
            <SummaryLine label="Deductions" value={payslip.deductions} deduction />
            <div className="mt-4 rounded-xl bg-emerald-50 p-4 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200">
              <p className="text-xs font-bold uppercase tracking-[0.14em]">Net Payable</p>
              <p className="mt-2 text-2xl font-bold">{currency(payslip.netSalary)}</p>
            </div>
          </div>
        </div>
      </div>
      {!isPreview && <Button className="mt-4" icon={Download} onClick={() => onDownload(payslip)}>Download PDF</Button>}
      {isPreview && <p className="mt-3 text-sm font-semibold text-slate-500 dark:text-slate-400">Payslip is not generated for this employee in the selected month yet.</p>}
    </Modal>
  );
}

function RunPayrollModal({ open, employees, summary, month, year, onClose, onSubmit }) {
  const [form, setForm] = useState({ month, year, lockAttendance: true, sendPayslips: true });
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setForm({ month, year, lockAttendance: true, sendPayslips: true }), [month, year, open]);
  return (
    <Modal open={open} title="Run Payroll" onClose={onClose}>
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2"><Field label="Month"><select value={form.month} onChange={(event) => setForm({ ...form, month: Number(event.target.value) })} className={inputClass}>{Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>{monthName(index + 1)}</option>)}</select></Field><Field label="Year"><input type="number" value={form.year} onChange={(event) => setForm({ ...form, year: Number(event.target.value) })} className={inputClass} /></Field></div>
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-950"><p className="font-semibold">Employees: {employees.length}</p><p className="text-sm text-slate-500">Estimated gross: {currency(summary?.breakdown?.grossSalary)}</p></div>
        <label className="flex gap-2 text-sm font-semibold"><input type="checkbox" checked={form.lockAttendance} onChange={(event) => setForm({ ...form, lockAttendance: event.target.checked })} /> Lock attendance before processing</label>
        <label className="flex gap-2 text-sm font-semibold"><input type="checkbox" checked={form.sendPayslips} onChange={(event) => setForm({ ...form, sendPayslips: event.target.checked })} /> Send payslip notifications after processing</label>
        <Button className="w-full" icon={Play} onClick={() => onSubmit(form)}>Process Payroll</Button>
      </div>
    </Modal>
  );
}

function RunDetailsModal({ run, onClose }) {
  return (
    <Modal open={Boolean(run)} title={run ? `${monthName(run.month)} ${run.year} Payroll Run` : "Payroll Run"} onClose={onClose} panelClassName="max-w-6xl">
      {run && <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800"><table className="w-full text-left text-sm"><thead className="bg-slate-50 dark:bg-slate-950"><tr>{["Employee", "Basic", "HRA", "Allowances", "Deductions", "Net"].map((label) => <th key={label} className="px-4 py-3">{label}</th>)}</tr></thead><tbody>{run.records?.map((record) => <tr key={record._id} className="border-t border-slate-100 dark:border-slate-800"><td className="px-4 py-3">{record.employee?.name || "Employee"}</td><td className="px-4 py-3">{currency(record.basicSalary)}</td><td className="px-4 py-3">{currency(record.hra)}</td><td className="px-4 py-3">{currency(record.allowances)}</td><td className="px-4 py-3">{currency(record.deductions)}</td><td className="px-4 py-3 font-semibold">{currency(record.netSalary)}</td></tr>)}</tbody></table></div>}
    </Modal>
  );
}

function FilterBar({ filters, setFilters, departments }) {
  const statuses = ["all", "Active", "On Hold", "Exited"];
  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(260px,0.8fr)_240px_minmax(260px,1fr)]">
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {statuses.map((status) => (
          <button key={status} type="button" onClick={() => setFilters({ ...filters, status })} className={`h-10 rounded-xl px-3 text-sm font-semibold transition ${filters.status === status ? "bg-blue-600 text-white shadow-soft" : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"}`}>
            {status === "all" ? "All" : status}
          </button>
        ))}
      </div>
      <select value={filters.department} onChange={(event) => setFilters({ ...filters, department: event.target.value })} className={inputClass}>
        <option value="all">All departments</option>
        {departments.map((department) => <option key={department}>{department}</option>)}
      </select>
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 dark:border-slate-800 dark:bg-slate-950">
        <Search size={16} className="text-slate-400" />
        <input value={filters.query} onChange={(event) => setFilters({ ...filters, query: event.target.value })} placeholder="Search name or ID" className={searchInputClass} />
      </div>
    </div>
  );
}

function Metric({ icon, label, value }) { const Icon = icon; return <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300"><Icon size={18} /></span><p className="mt-4 text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">{label}</p><p className="mt-1 text-[26px] font-bold leading-tight text-slate-950 dark:text-white">{value}</p></div>; }
function ScheduleCard({ icon, label, value, tone }) { const Icon = icon; const classes = tone === "emerald" ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300" : "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300"; return <div className={`flex items-center gap-3 rounded-xl border p-3 ${classes}`}><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/70 dark:bg-slate-950/30"><Icon size={18} /></span><span className="min-w-0"><span className="block text-xs font-bold uppercase tracking-[0.12em] opacity-80">{label}</span><span className="block truncate text-sm font-bold">{value}</span></span></div>; }
function CalendarPill({ tone, children }) { const classes = tone === "emerald" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" : "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"; return <span className={`block truncate rounded-md px-2 py-1 text-[10px] font-bold uppercase tracking-[0.08em] ${classes}`}>{children}</span>; }
function LegendDot({ className, label }) { return <span className="inline-flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${className}`} />{label}</span>; }
function SummaryTotal({ icon, label, value, danger = false }) { const Icon = icon; return <div className={`rounded-xl border p-4 ${danger ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300" : "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200"}`}><span className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] opacity-80"><Icon size={15} />{label}</span><p className="mt-2 text-xl font-bold tracking-tight">{currency(value)}</p></div>; }
function SummaryMeter({ label, value, max, tone }) { const amount = Number(value || 0); const percent = max > 0 ? Math.min(100, Math.round((amount / max) * 100)) : 0; const colors = { blue: "bg-blue-500", cyan: "bg-cyan-500", violet: "bg-violet-500" }; return <div><div className="mb-1 flex items-center justify-between gap-3 text-sm font-semibold text-slate-700 dark:text-slate-200"><span>{label}</span><span>{currency(amount)}</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className={`h-full rounded-full ${colors[tone] || colors.blue}`} style={{ width: `${percent}%` }} /></div></div>; }
function SummaryLine({ label, value, bold = false, deduction = false }) { return <div className={`flex items-center justify-between gap-4 px-4 py-3 ${bold ? "text-lg font-bold text-slate-950 dark:text-white" : "font-semibold text-slate-700 dark:text-slate-200"} ${deduction ? "border-t-2 border-slate-200 dark:border-slate-700" : ""}`}><span>{label}</span><span className="text-right">{currency(value)}</span></div>; }
function Person({ employee = {}, size = "md" }) { const src = getProfileImageUrl(employee); const avatarClass = size === "lg" ? "h-12 w-12" : "h-10 w-10"; return <div className="flex min-w-0 items-center gap-3">{src ? <img src={src} alt={employee.name || "Employee"} className={`${avatarClass} shrink-0 rounded-full object-cover`} /> : <span className={`flex ${avatarClass} shrink-0 items-center justify-center rounded-full bg-blue-50 font-bold text-blue-700 dark:bg-blue-500/10 dark:text-blue-300`}>{initials(employee.name)}</span>}<div className="min-w-0"><p className="truncate font-semibold text-slate-950 dark:text-white">{employee.name || "Employee"}</p><p className="truncate font-mono text-xs text-slate-500">{employee.employeeId || "EMS"}</p></div></div>; }
function InfoTile({ label, value, strong = false }) { return <div className="min-w-0 rounded-xl bg-slate-50 p-3 dark:bg-slate-950"><p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400">{label}</p><p className={`mt-1 truncate text-sm ${strong ? "font-bold text-slate-950 dark:text-white" : "font-semibold text-slate-600 dark:text-slate-300"}`}>{value}</p></div>; }
function Chip({ children }) { return <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">{children}</span>; }
function PayrollStatus({ status }) { const tone = status === "Exited" ? "rose" : status === "On Hold" ? "amber" : "emerald"; return <Badge tone={tone}>{status}</Badge>; }
function RunStatus({ status }) { const tone = status === "Completed" ? "emerald" : status === "Processing" ? "amber" : status === "On Hold" ? "rose" : "slate"; return <Badge tone={tone}>{status}</Badge>; }
function Field({ label, children }) { return <label><span className="mb-1 block text-xs font-semibold uppercase text-slate-400">{label}</span>{children}</label>; }
function InfoGrid({ rows }) { return <div className="grid gap-3 sm:grid-cols-2">{rows.map(([label, value]) => <div key={label} className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"><span className="block text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400">{label}</span><strong className="mt-1 block break-words text-sm text-slate-950 dark:text-white">{value || "--"}</strong></div>)}</div>; }
function PayLine({ label, value }) { return <div className="mt-2 flex items-start justify-between gap-4 rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-slate-900"><span className="min-w-0 text-slate-600 dark:text-slate-300">{label}</span><span className="shrink-0 font-semibold text-slate-950 dark:text-white">{currency(value)}</span></div>; }
function Divider() { return <div className="my-5 border-t border-slate-300" />; }
function LoadingGrid() { return <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-6">{Array.from({ length: 6 }).map((_, index) => <Skeleton key={index} className="h-32" />)}</div>; }
function Clock3Icon(props) { return <Clock3 {...props} />; }

function filterEmployees(employees, filters) { const term = filters.query.trim().toLowerCase(); return employees.filter((employee) => (filters.department === "all" || employee.department === filters.department) && (filters.status === "all" || (employee.payrollDetails?.status || "Active") === filters.status) && (!term || [employee.name, employee.employeeId].join(" ").toLowerCase().includes(term))); }
function filterPayslips(payslips, filters) { const term = filters.query.trim().toLowerCase(); const [year, month] = String(filters.month || "").split("-"); return payslips.filter((item) => (!month || Number(item.month) === Number(month)) && (!year || Number(item.year) === Number(year)) && (filters.department === "all" || item.employee?.department === filters.department) && (!term || [item.employee?.name, item.employee?.employeeId].join(" ").toLowerCase().includes(term))); }
function buildEmployeePayrollPreview(employee = {}, month, year) { const details = employee.payrollDetails || {}; const basicSalary = Number(details.basicSalary || employee.salary || 0); const hra = Number(details.hra || Math.round(basicSalary * 0.4)); const allowances = Number(details.specialAllowance || 0); const deductions = Math.round(basicSalary * (Number(details.pfContribution ?? 12) / 100)); return { _preview: true, employee, month, year, basicSalary, hra, allowances, deductions, taxDeduction: 0, netSalary: Math.max(0, basicSalary + hra + allowances - deductions), status: "preview" }; }
function gross(item = {}) { return Number(item.basicSalary || 0) + Number(item.hra || 0) + Number(item.allowances || 0) + Number(item.bonus || 0) + Number(item.overtimeAmount || 0); }
function maskBank(bank = "Bank", account = "") { return `${bank || "Bank"} ••••${String(account || "0000").slice(-4)}`; }
function maskPan(pan = "") { const value = String(pan || "ABCPX0000F"); return `${value.slice(0, 5)}••••${value.slice(-1)}`; }
function labelize(value) { return String(value).replace(/([A-Z])/g, " $1").replace(/^./, (char) => char.toUpperCase()); }
function initials(name = "Employee") { return String(name).split(" ").filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "EM"; }
function setPayrollCurrency(value) { if (typeof window !== "undefined") window.localStorage.setItem("payrollCurrency", value || "INR"); }
function currency(value) { const code = typeof window === "undefined" ? "INR" : window.localStorage.getItem("payrollCurrency") || "INR"; return new Intl.NumberFormat("en-IN", { style: "currency", currency: code }).format(Number(value || 0)); }
function shortDate(value) { if (!value) return "--"; return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric" }); }
function fullDate(year, month, day) { return new Date(year, month - 1, day).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }); }
function monthName(month) { return new Date(2026, Number(month) - 1, 1).toLocaleDateString("en-US", { month: "long" }); }
function dateKey(value) { return new Date(value).toISOString().slice(0, 10); }
