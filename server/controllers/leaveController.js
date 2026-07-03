import Leave from "../models/Leave.js";
import User from "../models/User.js";
import { calculateLeaveDays } from "../utils/leaveUtils.js";
import { ensureMonthlyLeaveAccrual, serializeMonthlyLeaveBalance } from "../services/leaveAccrualService.js";

const ALLOWED_EMPLOYEE_LEAVE_TYPES = ["casual", "medical", "emergency"];

const POPULATE_EMPLOYEE = {
  path: "employee",
  select: "employeeId name email department designation role leaveBalance phone profileImage"
};

const ensureDateRange = (startDate, endDate) => {
  const start = new Date(startDate);
  const end = new Date(endDate);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return { error: "Invalid leave dates" };
  }

  if (start > end) {
    return { error: "Start date must be before end date" };
  }

  return { start, end };
};

const getBalanceKey = (leaveType) => {
  if (leaveType === "medical") return "sick";
  if (leaveType === "casual") return "casual";
  return null;
};

const getLegacyBalanceKey = (leaveType) => {
  if (leaveType === "earned" || leaveType === "paid") return "paid";
  if (leaveType === "medical" || leaveType === "sick") return "sick";
  if (leaveType === "emergency" || leaveType === "casual") return "casual";
  return null;
};

const applyBalanceDeduction = async (employeeId, leaveType, days) => {
  if (days <= 0) return null;

  const balanceKey = getBalanceKey(leaveType);
  if (!balanceKey) return { balanceKey: "", deductedDays: 0 };
  await ensureMonthlyLeaveAccrual(employeeId);
  const employee = await User.findOneAndUpdate(
    { _id: employeeId, [`leaveBalance.${balanceKey}`]: { $gte: days } },
    { $inc: { [`leaveBalance.${balanceKey}`]: -days } },
    { returnDocument: "after" }
  );

  if (!employee) {
    return { error: `Insufficient ${leaveType} leave balance` };
  }

  return { leaveBalance: employee.leaveBalance, balanceKey, deductedDays: days };
};

const restoreBalance = async (employeeId, balanceKey, days) => {
  if (days <= 0) return;
  if (!balanceKey) return;

  await User.findByIdAndUpdate(employeeId, {
    $inc: {
      [`leaveBalance.${balanceKey}`]: days
    }
  });
};

const emitLeaveAttendanceEvent = (req, leave) => {
  const io = req.app.get("io");
  if (!io || !leave) return;

  const employee = leave.employee || {};
  const payload = {
    type: leave.status === "approved" ? "on_leave" : "leave_updated",
    leave,
    employee,
    message: `${employee.name || "Employee"} ${leave.status === "approved" ? "is on leave" : `leave ${leave.status}`}`,
    timestamp: new Date().toISOString()
  };

  io.emit("leave:updated", payload);
  io.emit("attendance:updated", {
    ...payload,
    leave,
    employee
  });
};

export const getLeaveRequests = async (req, res) => {
  const query = buildLeaveQuery(req, req.user.role === "admin" ? {} : { employee: req.user.id });
  let leaves = await Leave.find(query)
    .populate(POPULATE_EMPLOYEE)
    .populate({ path: "approvedBy", select: "name email" })
    .sort({ createdAt: -1 });

  leaves = filterLeavesByDepartment(leaves, req.query.department);
  res.json(leaves);
};

export const getLeaveBalance = async (req, res) => {
  const employeeId =
    req.user.role === "admin" && req.query.userId ? req.query.userId : req.user.id;
  await ensureMonthlyLeaveAccrual(employeeId);
  const employee = await User.findById(employeeId).select("name leaveBalance leaveAccrual");

  if (!employee) {
    return res.status(404).json({ message: "Employee not found" });
  }

  const leaveBalance = serializeMonthlyLeaveBalance(employee.leaveBalance);

  res.json({
    employeeId,
    employeeName: employee.name,
    leaveBalance,
    totalLeaveBalance: leaveBalance.casual + leaveBalance.medical,
    lastAccruedMonth: employee.leaveAccrual?.lastAccruedMonth || ""
  });
};

export const applyLeave = async (req, res) => {
  if (req.user.role === "admin") {
    return res.status(403).json({
      message: "Admins cannot apply for leave. They can only approve or reject employee leave requests."
    });
  }

  const { leaveType, startDate, endDate, reason = "", emergencyContact = "", medicalDocuments = [] } = req.body;
  const normalizedLeaveType = String(leaveType || "").trim().toLowerCase();
  if (!ALLOWED_EMPLOYEE_LEAVE_TYPES.includes(normalizedLeaveType)) {
    return res.status(400).json({ message: "Leave type must be Casual Leave, Medical Leave, or Emergency Leave" });
  }
  const range = ensureDateRange(startDate, endDate);

  if (range.error) {
    return res.status(400).json({ message: range.error });
  }

  await ensureMonthlyLeaveAccrual(req.user.id);
  const employee = await User.findById(req.user.id).select("leaveBalance");

  if (!employee) {
    return res.status(404).json({ message: "Employee not found" });
  }

  const { days, holidayDates } = await calculateLeaveDays(range.start, range.end);
  const autoApproved = days === 0;

  if (!autoApproved) {
    const balanceKey = getBalanceKey(normalizedLeaveType);
    const available = balanceKey ? employee.leaveBalance?.[balanceKey] ?? 0 : Number.POSITIVE_INFINITY;

    if (available < days) {
      return res.status(400).json({
        message: `Only ${available} ${normalizedLeaveType} leave day(s) available`
      });
    }
  }

  const leave = await Leave.create({
    employee: req.user.id,
    leaveType: normalizedLeaveType,
    startDate: range.start,
    endDate: range.end,
    reason,
    emergencyContact,
    medicalDocuments,
    days,
    holidayDates,
    status: autoApproved ? "approved" : "pending",
    autoApproved,
    approvedBy: autoApproved ? req.user.id : null,
    approvedAt: autoApproved ? new Date() : null,
    balancePolicyVersion: 2,
    adminComment: autoApproved ? "Automatically approved because selected dates are holidays." : ""
  });

  if (autoApproved) {
    const hydrated = await Leave.findById(leave._id).populate(POPULATE_EMPLOYEE);
    emitLeaveAttendanceEvent(req, hydrated);
    return res.status(201).json(hydrated);
  }

  const hydrated = await Leave.findById(leave._id).populate(POPULATE_EMPLOYEE);
  emitLeaveAttendanceEvent(req, hydrated);
  res.status(201).json(hydrated);
};

export const updateLeaveStatus = async (req, res) => {
  const { status, adminComment = "", rejectionReason = "" } = req.body;

  if (!["approved", "rejected"].includes(status)) {
    return res.status(400).json({ message: "Invalid leave status" });
  }

  const leave = await Leave.findById(req.params.id);

  if (!leave) {
    return res.status(404).json({ message: "Leave request not found" });
  }

  if (leave.status === "cancelled") {
    return res.status(409).json({ message: "Cancelled leave requests cannot be reviewed" });
  }

  if (leave.status === status) {
    const hydrated = await Leave.findById(leave._id)
      .populate(POPULATE_EMPLOYEE)
      .populate({ path: "approvedBy", select: "name email" });
    return res.json(hydrated);
  }

  if (leave.status === "approved" && status === "rejected") {
    const balanceKey = leave.balancePolicyVersion >= 2 ? leave.balanceDeductedFrom : getLegacyBalanceKey(leave.leaveType);
    const deductedDays = leave.balancePolicyVersion >= 2 ? leave.balanceDeductedDays : leave.days;
    await restoreBalance(leave.employee, balanceKey, deductedDays);
    leave.balanceDeductedFrom = "";
    leave.balanceDeductedDays = 0;
  }

  if (leave.status !== "approved" && status === "approved") {
    const deductionResult = await applyBalanceDeduction(leave.employee, leave.leaveType, leave.days);

    if (deductionResult?.error) {
      return res.status(400).json({ message: deductionResult.error });
    }
    leave.balancePolicyVersion = 2;
    leave.balanceDeductedFrom = deductionResult?.balanceKey || "";
    leave.balanceDeductedDays = deductionResult?.deductedDays || 0;
  }

  leave.status = status;
  leave.adminComment = status === "rejected" ? rejectionReason || adminComment : adminComment;
  leave.approvedBy = req.user.id;
  leave.approvedAt = req.body.approvedAt ? new Date(req.body.approvedAt) : new Date();
  await leave.save();

  const hydrated = await Leave.findById(leave._id)
    .populate(POPULATE_EMPLOYEE)
    .populate({ path: "approvedBy", select: "name email" });
  emitLeaveAttendanceEvent(req, hydrated);
  res.json(hydrated);
};

export const cancelLeave = async (req, res) => {
  const leave = await Leave.findById(req.params.id);
  if (!leave) return res.status(404).json({ message: "Leave request not found" });

  const isAdmin = req.user.role === "admin";
  if (!isAdmin && String(leave.employee) !== String(req.user.id)) {
    return res.status(403).json({ message: "Access denied" });
  }
  if (leave.status === "cancelled") return res.status(409).json({ message: "Leave request is already cancelled" });

  if (leave.status === "approved") {
    const balanceKey = leave.balancePolicyVersion >= 2 ? leave.balanceDeductedFrom : getLegacyBalanceKey(leave.leaveType);
    const deductedDays = leave.balancePolicyVersion >= 2 ? leave.balanceDeductedDays : leave.days;
    await restoreBalance(leave.employee, balanceKey, deductedDays);
  }

  leave.status = "cancelled";
  leave.balanceDeductedFrom = "";
  leave.balanceDeductedDays = 0;
  leave.adminComment = req.body.reason || "Leave request cancelled";
  await leave.save();

  const hydrated = await Leave.findById(leave._id)
    .populate(POPULATE_EMPLOYEE)
    .populate({ path: "approvedBy", select: "name email" });
  emitLeaveAttendanceEvent(req, hydrated);
  res.json(hydrated);
};

export const getAdminLeaveRequests = async (req, res) => {
  if (req.user.role !== "admin") {
    return res.status(403).json({ message: "Access denied" });
  }

  const query = buildLeaveQuery(req);
  let leaves = await Leave.find(query)
    .populate(POPULATE_EMPLOYEE)
    .populate({ path: "approvedBy", select: "name email" })
    .sort({ createdAt: -1 });

  leaves = filterLeavesByDepartment(leaves, req.query.department);
  res.json(leaves);
};

export const patchAdminLeaveRequest = async (req, res) => {
  if (req.user.role !== "admin") {
    return res.status(403).json({ message: "Access denied" });
  }

  return updateLeaveStatus(req, res);
};

const buildLeaveQuery = (req, base = {}) => {
  const query = { ...base };
  const status = String(req.query.status || "").trim().toLowerCase();
  const type = normalizeLeaveType(req.query.type || req.query.leaveType);

  if (["pending", "approved", "rejected", "cancelled"].includes(status)) query.status = status;
  if (type) query.leaveType = type === "earned" ? { $in: ["earned", "paid"] } : type;

  if (req.query.from || req.query.to) {
    query.startDate = {};
    if (req.query.from) query.startDate.$gte = startOfDate(req.query.from);
    if (req.query.to) query.startDate.$lte = endOfDate(req.query.to);
  }

  return query;
};

const filterLeavesByDepartment = (leaves = [], department = "") => {
  const target = String(department || "").trim().toLowerCase();
  if (!target) return leaves;
  return leaves.filter((leave) => String(leave.employee?.department || "").trim().toLowerCase() === target);
};

const normalizeLeaveType = (value = "") => {
  const normalized = String(value).trim().toLowerCase();
  if (!normalized || normalized === "all") return "";
  if (normalized === "earned") return "earned";
  if (normalized === "unpaid") return "unpaid";
  if (normalized === "paid") return "paid";
  return normalized;
};

const startOfDate = (value) => {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
};

const endOfDate = (value) => {
  const date = new Date(value);
  date.setHours(23, 59, 59, 999);
  return date;
};
