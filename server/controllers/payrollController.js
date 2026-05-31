import Payroll from "../models/Payroll.js";
import User from "../models/User.js";
import Attendance from "../models/Attendance.js";
import Leave from "../models/Leave.js";

let payrollSettings = {
  processingDay: 28,
  disbursementDay: 30,
  currency: "INR",
  financialYearStartMonth: 4,
  autoCalculatePF: true,
  autoCalculateESI: true,
  autoCalculateTDS: true,
  professionalTaxByState: true,
  pfRate: 12,
  esiRate: 3.25,
  components: [
    { name: "Basic", type: "Earning", calculation: "Fixed", value: 0 },
    { name: "HRA", type: "Earning", calculation: "% of Basic", value: 40 },
    { name: "Special Allowance", type: "Earning", calculation: "Fixed", value: 0 },
    { name: "PF", type: "Deduction", calculation: "% of Basic", value: 12 },
    { name: "ESI", type: "Deduction", calculation: "% of Basic", value: 3.25 },
    { name: "TDS", type: "Deduction", calculation: "Fixed", value: 0 },
    { name: "Professional Tax", type: "Deduction", calculation: "Fixed", value: 200 }
  ]
};

const withNetSalary = (payload) => {
  const basicSalary = Number(payload.basicSalary || 0);
  const hra = Number(payload.hra || 0);
  const allowances = Number(payload.allowances || 0);
  const bonus = Number(payload.bonus || 0);
  const overtimeAmount = Number(payload.overtimeAmount || 0);
  const taxDeduction = Number(payload.taxDeduction || 0);
  const leaveDeduction = Number(payload.leaveDeduction || 0);
  const deductions = Number(payload.deductions || 0) + taxDeduction + leaveDeduction;

  return {
    ...payload,
    basicSalary,
    hra,
    allowances,
    bonus,
    overtimeAmount,
    taxDeduction,
    leaveDeduction,
    deductions,
    netSalary: Math.max(0, basicSalary + hra + allowances + bonus + overtimeAmount - deductions)
  };
};

const emitPayrollEvent = (req, payroll, type = "updated") => {
  const io = req.app.get("io");
  if (!io || !payroll) return;

  io.emit("payroll:updated", {
    type,
    payroll,
    employee: payroll.employee,
    message: `${payroll.employee?.name || "Employee"} payroll ${type}`,
    timestamp: new Date().toISOString()
  });
};

const buildPayslipPdf = (payroll) => {
  const employeeName = payroll.employee?.name || "Employee";
  const lines = [
    "Employee Management System - Payslip",
    `Employee: ${employeeName}`,
    `Department: ${payroll.employee?.department || "N/A"}`,
    `Period: ${payroll.month}/${payroll.year}`,
    `Basic: ${payroll.basicSalary}`,
    `HRA: ${payroll.hra}`,
    `Allowances: ${payroll.allowances}`,
    `Bonus: ${payroll.bonus}`,
    `Overtime: ${payroll.overtimeAmount || 0}`,
    `Tax Deduction: ${payroll.taxDeduction || 0}`,
    `Leave Deduction: ${payroll.leaveDeduction || 0}`,
    `Deductions: ${payroll.deductions}`,
    `Net Salary: ${payroll.netSalary}`
  ];
  const content = lines.map((line, index) => `${index ? "0 -24 Td " : ""}(${line}) Tj`).join("\n");
  const stream = [
    "%PDF-1.4",
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj",
    `4 0 obj << /Length ${content.length + 40} >> stream`,
    "BT /F1 14 Tf 72 730 Td",
    content,
    "ET",
    "endstream endobj",
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
    "xref\n0 6\n0000000000 65535 f \ntrailer << /Root 1 0 R /Size 6 >>",
    "startxref\n0\n%%EOF"
  ].join("\n");

  return Buffer.from(stream);
};

const calculatePayrollPayload = async (payload, generatedBy) => {
  const employee = await User.findById(payload.employee).select("salary");

  if (!employee) {
    const error = new Error("Employee not found");
    error.statusCode = 404;
    throw error;
  }

  const month = Number(payload.month);
  const year = Number(payload.year);
  const monthStart = new Date(year, month - 1, 1);
  const monthEnd = new Date(year, month, 0, 23, 59, 59, 999);
  const [attendanceRecords, approvedLeaves] = await Promise.all([
    Attendance.find({
      userId: payload.employee,
      checkIn: { $ne: null },
      createdAt: { $gte: monthStart, $lte: monthEnd }
    }).select("checkIn checkOut workMinutes status isLate"),
    Leave.find({
      employee: payload.employee,
      status: "approved",
      startDate: { $lte: monthEnd },
      endDate: { $gte: monthStart }
    }).select("days")
  ]);

  const monthlySalary = Number(payload.basicSalary || employee.salary || 0);
  const workingDays = 22;
  const attendanceDays = attendanceRecords.length;
  const lateEntries = attendanceRecords.filter((record) => record.isLate || String(record.status || "").toLowerCase().includes("late")).length;
  const unpaidLeaveDays = approvedLeaves.reduce((total, leave) => total + Number(leave.days || 0), 0);
  const attendancePercentage = Math.min(100, Math.round((attendanceDays / workingDays) * 100));
  const overtimeHours = attendanceRecords.reduce((total, record) => total + Math.max(0, Number(record.workMinutes || 0) / 60 - 8), 0);
  const overtimeAmount = payload.overtimeAmount !== undefined
    ? Number(payload.overtimeAmount || 0)
    : Math.round((monthlySalary / workingDays / 8) * overtimeHours * 1.5);
  const leaveDeduction = Math.round((monthlySalary / workingDays) * Math.max(unpaidLeaveDays, 0));
  const attendanceDeduction = attendanceDays ? 0 : Math.round(monthlySalary / workingDays);
  const lateDeduction = Math.round((monthlySalary / workingDays) * (lateEntries * 0.1));
  const taxDeduction = payload.taxDeduction !== undefined
    ? Number(payload.taxDeduction || 0)
    : Math.round(monthlySalary * 0.1);

  return withNetSalary({
    ...payload,
    basicSalary: monthlySalary,
    attendancePercentage,
    overtimeHours: Number(overtimeHours.toFixed(1)),
    overtimeAmount,
    taxDeduction,
    leaveDeduction,
    deductions: Number(payload.deductions || 0) + attendanceDeduction + lateDeduction,
    notes: payload.notes || `Auto calculated: ${attendanceDays} attendance day(s), ${lateEntries} late entrie(s), ${unpaidLeaveDays} leave day(s).`,
    generatedBy
  });
};

export const getPayrolls = async (req, res) => {
  const query = {};

  if (req.query.employeeId) {
    query.employee = req.query.employeeId;
  }

  const payrolls = await Payroll.find(query)
    .populate({ path: "employee", select: "employeeId name email department designation salary" })
    .populate({ path: "generatedBy", select: "name role" })
    .sort({ year: -1, month: -1, createdAt: -1 });

  res.json(payrolls);
};

export const getMyPayrolls = async (req, res) => {
  const payrolls = await Payroll.find({ employee: req.user.id })
    .populate({ path: "employee", select: "employeeId name email department designation salary" })
    .populate({ path: "generatedBy", select: "name role" })
    .sort({ year: -1, month: -1, createdAt: -1 });

  res.json(payrolls);
};

export const createPayroll = async (req, res) => {
  const payload = await calculatePayrollPayload(req.body, req.user.id);
  const payroll = await Payroll.create(payload);

  const populated = await Payroll.findById(payroll._id)
    .populate({ path: "employee", select: "employeeId name email department designation salary" })
    .populate({ path: "generatedBy", select: "name role" });

  emitPayrollEvent(req, populated, "generated");
  res.status(201).json(populated);
};

export const updatePayroll = async (req, res) => {
  const payload = withNetSalary(req.body);

  if (payload.status === "paid" && !payload.paidAt) {
    payload.paidAt = new Date();
  }

  const payroll = await Payroll.findByIdAndUpdate(req.params.id, payload, {
    returnDocument: "after",
    runValidators: true
  })
    .populate({ path: "employee", select: "employeeId name email department designation salary" })
    .populate({ path: "generatedBy", select: "name role" });

  if (!payroll) {
    return res.status(404).json({ message: "Payroll not found" });
  }

  emitPayrollEvent(req, payroll, payload.status === "approved" ? "approved" : "updated");
  res.json(payroll);
};

export const downloadPayslip = async (req, res) => {
  const query = { _id: req.params.id };

  const payroll = await Payroll.findOne(query).populate({ path: "employee", select: "employeeId name email department designation" });

  if (!payroll) {
    return res.status(404).json({ message: "Payroll not found" });
  }

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename=payslip-${payroll.month}-${payroll.year}.pdf`);
  res.send(buildPayslipPdf(payroll));
};

export const downloadMyPayslip = async (req, res) => {
  const payroll = await Payroll.findOne({ _id: req.params.id, employee: req.user.id })
    .populate({ path: "employee", select: "employeeId name email department designation" });

  if (!payroll) {
    return res.status(404).json({ message: "Payslip not found" });
  }

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename=payslip-${payroll.month}-${payroll.year}.pdf`);
  res.send(buildPayslipPdf(payroll));
};

export const getPayrollSummary = async (req, res) => {
  const now = new Date();
  const month = Number(req.query.month || now.getMonth() + 1);
  const year = Number(req.query.year || now.getFullYear());
  const records = await Payroll.find({ month, year }).populate({ path: "employee", select: "employeeId name department designation salary payrollDetails" });
  const employees = await User.countDocuments({ role: "employee" });
  const totals = records.reduce((acc, item) => {
    acc.basicSalary += Number(item.basicSalary || 0);
    acc.hra += Number(item.hra || 0);
    acc.allowances += Number(item.allowances || 0) + Number(item.bonus || 0) + Number(item.overtimeAmount || 0);
    acc.deductions += Number(item.deductions || 0);
    acc.netPayable += Number(item.netSalary || 0);
    return acc;
  }, { basicSalary: 0, hra: 0, allowances: 0, deductions: 0, netPayable: 0 });

  res.json({
    month,
    year,
    stats: {
      totalPayrollThisMonth: totals.basicSalary + totals.hra + totals.allowances,
      totalEmployeesPaid: new Set(records.filter((item) => ["paid", "approved"].includes(item.status)).map((item) => String(item.employee?._id || item.employee))).size,
      pendingApprovals: records.filter((item) => ["pending", "draft", "processed"].includes(item.status)).length,
      onHold: Math.max(0, employees - records.length),
      netSalaryDisbursed: records.filter((item) => item.status === "paid").reduce((sum, item) => sum + Number(item.netSalary || 0), 0),
      nextPayrollDate: new Date(year, month - 1, payrollSettings.processingDay)
    },
    breakdown: {
      ...totals,
      grossSalary: totals.basicSalary + totals.hra + totals.allowances
    },
    schedule: {
      processingDay: payrollSettings.processingDay,
      disbursementDay: payrollSettings.disbursementDay
    }
  });
};

export const getPayrollEmployees = async (req, res) => {
  const employees = await User.find({ role: "employee" }).select("employeeId name email department designation salary status profileImage payrollDetails").sort({ name: 1 });
  res.json(employees);
};

export const updatePayrollEmployee = async (req, res) => {
  const employee = await User.findByIdAndUpdate(
    req.params.id,
    {
      salary: Number(req.body.basicSalary || req.body.salary || 0),
      payrollDetails: {
        basicSalary: Number(req.body.basicSalary || 0),
        hra: Number(req.body.hra || 0),
        specialAllowance: Number(req.body.specialAllowance || 0),
        pfContribution: Number(req.body.pfContribution || 12),
        bankName: req.body.bankName || "",
        bankAccount: req.body.bankAccount || "",
        pan: req.body.pan || "",
        status: req.body.status || "Active"
      }
    },
    { returnDocument: "after", runValidators: true }
  ).select("employeeId name email department designation salary status profileImage payrollDetails");

  if (!employee) return res.status(404).json({ message: "Employee not found" });
  res.json(employee);
};

export const getPayrollRuns = async (req, res) => {
  const records = await Payroll.find({}).sort({ year: -1, month: -1 }).populate({ path: "employee", select: "name" });
  const map = new Map();
  records.forEach((item) => {
    const key = `${item.year}-${item.month}`;
    const row = map.get(key) || { _id: key, month: item.month, year: item.year, employeeCount: 0, grossAmount: 0, deductions: 0, netDisbursed: 0, status: "Completed", records: [] };
    row.employeeCount += 1;
    row.grossAmount += Number(item.basicSalary || 0) + Number(item.hra || 0) + Number(item.allowances || 0) + Number(item.bonus || 0);
    row.deductions += Number(item.deductions || 0);
    row.netDisbursed += Number(item.netSalary || 0);
    row.records.push(item);
    if (item.status !== "paid" && item.status !== "approved") row.status = "Processing";
    map.set(key, row);
  });
  res.json(Array.from(map.values()));
};

export const createPayrollRun = async (req, res) => {
  const month = Number(req.body.month);
  const year = Number(req.body.year);
  const employees = await User.find({ role: "employee" }).select("salary payrollDetails");
  const created = [];

  for (const employee of employees) {
    const exists = await Payroll.findOne({ employee: employee._id, month, year });
    if (exists) continue;
    const basicSalary = Number(employee.payrollDetails?.basicSalary || employee.salary || 0);
    const payload = withNetSalary({
      employee: employee._id,
      month,
      year,
      basicSalary,
      hra: Number(employee.payrollDetails?.hra || Math.round(basicSalary * 0.4)),
      allowances: Number(employee.payrollDetails?.specialAllowance || 0),
      deductions: Math.round(basicSalary * ((employee.payrollDetails?.pfContribution ?? 12) / 100)),
      status: "processed",
      generatedBy: req.user.id
    });
    created.push(await Payroll.create(payload));
  }

  res.status(201).json({ month, year, created: created.length });
};

export const getPayslips = async (req, res) => {
  const filter = {};
  if (req.query.month) filter.month = Number(req.query.month);
  if (req.query.year) filter.year = Number(req.query.year);
  if (req.query.employeeId) filter.employee = req.query.employeeId;
  let rows = await Payroll.find(filter).populate({ path: "employee", select: "employeeId name email department designation salary payrollDetails profileImage" }).sort({ year: -1, month: -1 });
  if (req.query.department) rows = rows.filter((item) => item.employee?.department === req.query.department);
  res.json(rows);
};

export const getPayrollSettings = async (req, res) => {
  res.json(payrollSettings);
};

export const updatePayrollSettings = async (req, res) => {
  payrollSettings = { ...payrollSettings, ...req.body };
  res.json(payrollSettings);
};
