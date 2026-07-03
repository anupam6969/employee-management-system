import User from "../models/User.js";
import bcrypt from "bcryptjs";
import { sanitizeEmployeePayload, serializeEmployee } from "../utils/employeeProfile.js";
import { ensureEmployeesMonthlyLeaveAccrual } from "../services/leaveAccrualService.js";

const EMPLOYEE_ID_PREFIX = "CM";

const generateEmployeeId = async () => {
  const year = new Date().getFullYear();
  const prefix = `${EMPLOYEE_ID_PREFIX}-${year}-`;
  const latestEmployee = await User.findOne({ employeeId: { $regex: `^${prefix}\\d+$` } })
    .sort({ employeeId: -1 })
    .select("employeeId");
  const latestNumber = Number(String(latestEmployee?.employeeId || "").split("-").pop()) || 0;

  for (let nextNumber = latestNumber + 1; nextNumber < latestNumber + 1000; nextNumber += 1) {
    const employeeId = `${prefix}${String(nextNumber).padStart(4, "0")}`;
    const exists = await User.exists({ employeeId });
    if (!exists) return employeeId;
  }

  return `${prefix}${Date.now().toString().slice(-6)}`;
};

export const getEmployees = async (req, res) => {
  const role = String(req.query.role || "").trim().toLowerCase();
  const query = ["admin", "employee"].includes(role) ? { role } : {};
  const employeeIds = await User.find({ ...query, role: "employee" }).distinct("_id");
  await ensureEmployeesMonthlyLeaveAccrual(employeeIds);
  const employees = await User.find(query).select("-password").sort({ createdAt: -1 });
  res.json(employees.map(serializeEmployee));
};

export const createEmployee = async (req, res) => {
  const payload = sanitizeEmployeePayload(req.body);
  delete payload.leaveBalance;
  delete payload.leaveAccrual;
  const employeeId = await generateEmployeeId();

  payload.employeeId = employeeId;
  payload.password = await bcrypt.hash(employeeId, 10);

  const employee = await User.create(payload);
  const safeEmployee = await User.findById(employee._id).select("-password");
  res.status(201).json(serializeEmployee(safeEmployee));
};

export const updateEmployee = async (req, res) => {
  const canManageEmployee = req.user.role === "admin";

  if (!canManageEmployee && req.user.id !== req.params.id) {
    return res.status(403).json({ message: "Access denied" });
  }

  const payload = sanitizeEmployeePayload(req.body);
  delete payload.leaveBalance;
  delete payload.leaveAccrual;

  if (!canManageEmployee) {
    delete payload.role;
    delete payload.status;
  }

  if (payload.password) {
    payload.password = await bcrypt.hash(payload.password, 10);
  }

  const employee = await User.findByIdAndUpdate(req.params.id, payload, {
    returnDocument: "after",
    runValidators: true
  }).select("-password");

  if (!employee) {
    return res.status(404).json({ message: "Employee not found" });
  }

  res.json(serializeEmployee(employee));
};

export const deleteEmployee = async (req, res) => {
  const employee = await User.findByIdAndDelete(req.params.id);

  if (!employee) {
    return res.status(404).json({ message: "Employee not found" });
  }

  res.json({ message: "Employee deleted successfully" });
};
