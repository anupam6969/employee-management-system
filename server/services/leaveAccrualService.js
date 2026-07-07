import User from "../models/User.js";
import { getCurrentBusinessMonth } from "../utils/timezone.js";

const monthKey = (value = new Date()) => {
  const { year, month } = getCurrentBusinessMonth(value);
  return `${year}-${String(month).padStart(2, "0")}`;
};

const monthIndex = (key) => {
  const [year, month] = String(key || "").split("-").map(Number);
  return Number.isFinite(year) && month >= 1 && month <= 12 ? year * 12 + month - 1 : null;
};

export const getAccruedMonthCount = (fromKey, toKey) => {
  const from = monthIndex(fromKey);
  const to = monthIndex(toKey);
  return from === null || to === null ? 0 : Math.max(0, to - from);
};

export const ensureMonthlyLeaveAccrual = async (employeeId, now = new Date()) => {
  const currentMonth = monthKey(now);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const employee = await User.findById(employeeId).select("leaveBalance leaveAccrual");
    if (!employee) return null;

    const lastMonth = employee.leaveAccrual?.lastAccruedMonth || "";
    if (!lastMonth) {
      const initialized = await User.findOneAndUpdate(
        { _id: employeeId, $or: [{ "leaveAccrual.lastAccruedMonth": "" }, { "leaveAccrual.lastAccruedMonth": { $exists: false } }] },
        {
          $set: {
            "leaveBalance.paid": 0,
            "leaveBalance.casual": 1,
            "leaveBalance.sick": 1,
            "leaveAccrual.lastAccruedMonth": currentMonth,
            "leaveAccrual.initializedAt": now
          }
        },
        { returnDocument: "after" }
      ).select("leaveBalance leaveAccrual");
      if (initialized) return initialized;
      continue;
    }

    const monthsToAccrue = getAccruedMonthCount(lastMonth, currentMonth);
    if (!monthsToAccrue) return employee;

    const accrued = await User.findOneAndUpdate(
      { _id: employeeId, "leaveAccrual.lastAccruedMonth": lastMonth },
      {
        $inc: {
          "leaveBalance.casual": monthsToAccrue,
          "leaveBalance.sick": monthsToAccrue
        },
        $set: { "leaveAccrual.lastAccruedMonth": currentMonth }
      },
      { returnDocument: "after" }
    ).select("leaveBalance leaveAccrual");
    if (accrued) return accrued;
  }

  return User.findById(employeeId).select("leaveBalance leaveAccrual");
};

export const ensureEmployeesMonthlyLeaveAccrual = async (employeeIds = [], now = new Date()) => {
  await Promise.all(employeeIds.map((employeeId) => ensureMonthlyLeaveAccrual(employeeId, now)));
};

export const accrueAllEmployeeLeaveBalances = async (now = new Date()) => {
  const employeeIds = await User.find({ role: "employee", status: { $ne: "Inactive" } }).distinct("_id");
  await ensureEmployeesMonthlyLeaveAccrual(employeeIds, now);
  return employeeIds.length;
};

export const startMonthlyLeaveAccrual = () => {
  const run = () => accrueAllEmployeeLeaveBalances().catch((error) => {
    console.error("Monthly leave accrual failed:", error.message);
  });
  const initialTimer = setTimeout(run, 10000);
  const interval = setInterval(run, 24 * 60 * 60 * 1000);
  initialTimer.unref?.();
  interval.unref?.();
  return { initialTimer, interval };
};

export const serializeMonthlyLeaveBalance = (source = {}) => ({
  casual: Number(source?.casual || 0),
  medical: Number(source?.sick ?? source?.medical ?? 0)
});
