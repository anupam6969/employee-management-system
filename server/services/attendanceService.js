import Attendance from "../models/Attendance.js";
import User from "../models/User.js";
import { getLateMinutes, getShiftBoundsForDay, getShiftDayRange, getShiftTiming, isWithinShiftWindow } from "../utils/attendanceShift.js";
import { isOfficialHolidayDate } from "../controllers/holidayController.js";
import { isPayrollPeriodLocked } from "./payrollSettingsService.js";
import { formatBusinessTime, getBusinessDayRange, getBusinessWeekday } from "../utils/timezone.js";

const DUPLICATE_INTERVAL_MS = Number(process.env.ATTENDANCE_DUPLICATE_INTERVAL_MS || 300000);
const LATE_GRACE_MINUTES = Number(process.env.ATTENDANCE_LATE_GRACE_MINUTES || 15);

export const calculateWorkMinutes = (checkIn, checkOut) => {
  if (!checkIn || !checkOut) return 0;
  const diff = new Date(checkOut) - new Date(checkIn);
  return diff > 0 ? Math.floor(diff / 60000) : 0;
};

export const getDayRange = (value = new Date()) => {
  // Query boundaries represent midnight-to-midnight in Asia/Kolkata, not on the Render host.
  return getBusinessDayRange(value);
};

export const getTodayQuery = (userId, value = new Date(), shiftDetails = "") => {
  const { start, end } = getShiftDayRange(value, shiftDetails);
  return { userId, date: { $gte: start, $lt: end } };
};

export const deriveStatus = (date = new Date(), shiftDetails = "") =>
  getLateMinutes(date, shiftDetails) > LATE_GRACE_MINUTES ? "Late" : "Present";

export const normalizeAttendanceLocation = (location) => {
  if (!location || typeof location !== "object") return null;

  const latitude = Number(location.latitude);
  const longitude = Number(location.longitude);
  const accuracy = location.accuracy === undefined || location.accuracy === null || location.accuracy === ""
    ? null
    : Number(location.accuracy);

  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) return null;
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) return null;
  if (accuracy !== null && (!Number.isFinite(accuracy) || accuracy < 0)) return null;

  return {
    latitude,
    longitude,
    accuracy,
    capturedAt: new Date()
  };
};

export const hydrateAttendanceRecord = (id) => Attendance.findById(id)
  .populate("userId", "employeeId name email department designation role status shiftDetails")
  .lean();

export const buildAttendanceMessage = (name = "Employee", eventName, record) => {
  const time = record.checkOut || record.checkIn || record.checkInRequestedAt || record.updatedAt || new Date();
  const formattedTime = formatBusinessTime(time);

  if (eventName === "approval_requested") return `${name} requested clock-in approval at ${formattedTime}`;
  if (eventName === "approval_rejected") return `${name}'s clock-in request was rejected`;
  if (eventName === "approval_approved") return `${name}'s clock-in request was approved`;
  if (eventName === "checked_out") return `${name} checked out at ${formattedTime}`;
  if (eventName === "absent") return `${name} marked absent`;
  if (eventName === "on_leave") return `${name} is on leave`;
  if (eventName === "remote") return `${name} is working remotely`;
  return `${name} checked in at ${formattedTime}`;
};

export const emitAttendanceEvent = async (req, record, actionType) => {
  const io = req.app?.get("io");
  if (!io || !record?._id) return;

  const hydrated = await hydrateAttendanceRecord(record._id);
  if (!hydrated) return;

  const employee = hydrated.userId || {};
  const normalizedStatus = String(hydrated.status || "").toLowerCase();
  let eventName = actionType === "checkout" || hydrated.checkOut ? "checked_out" : "checked_in";

  if (hydrated.approvalStatus === "pending") eventName = "approval_requested";
  if (actionType === "approve") eventName = "approval_approved";
  if (hydrated.approvalStatus === "rejected" || actionType === "reject") eventName = "approval_rejected";

  if (normalizedStatus.includes("absent")) eventName = "absent";
  if (normalizedStatus.includes("leave")) eventName = "on_leave";
  if (normalizedStatus.includes("remote")) eventName = "remote";

  io.emit("attendance:updated", {
    type: eventName,
    record: hydrated,
    employee,
    message: buildAttendanceMessage(employee.name, eventName, hydrated),
    timestamp: new Date().toISOString()
  });
};

export const recordAttendance = async ({
  req,
  userId,
  action = "checkin",
  method = "manual",
  status,
  location,
  faceData,
  faceVerified = false,
  faceMatchScore = null,
  liveness = null,
  biometricData,
  rfidData,
  voiceData,
  notes,
  requiresApproval = false,
  allowOutsideShiftWindow = false,
  duplicateIntervalMs = DUPLICATE_INTERVAL_MS
}) => {
  const normalizedAction = String(action || "checkin").toLowerCase();
  const now = new Date();
  const weekday = getBusinessWeekday(now);
  const isWeekend = weekday === 0 || weekday === 6;
  const isHoliday = isWeekend ? false : await isOfficialHolidayDate(now);
  const normalizedLocation = normalizeAttendanceLocation(location);

  if (isWeekend || isHoliday) {
    const error = new Error("Attendance is not allowed on weekends or holidays.");
    error.statusCode = 403;
    throw error;
  }

  if (await isPayrollPeriodLocked(now)) {
    const error = new Error("Attendance is locked because payroll has already been processed for this month.");
    error.statusCode = 409;
    throw error;
  }
  const employee = await User.findById(userId).select("shiftDetails");
  const shiftDetails = employee?.shiftDetails || "";
  const { start: shiftDate } = getShiftDayRange(now, shiftDetails);
  const lateMinutes = getLateMinutes(now, shiftDetails);
  const needsApproval = requiresApproval && lateMinutes > LATE_GRACE_MINUTES;

  if (normalizedAction !== "checkout" && !allowOutsideShiftWindow && !isWithinShiftWindow(now, shiftDetails)) {
    const error = new Error(`Clock-in is only allowed during your assigned ${getShiftTiming(shiftDetails)}.`);
    error.statusCode = 403;
    throw error;
  }

  const recentDuplicate = await Attendance.findOne({
    userId,
    method,
    createdAt: { $gte: new Date(Date.now() - duplicateIntervalMs) }
  }).sort({ createdAt: -1 });

  if (recentDuplicate && normalizedAction !== "checkout") {
    const error = new Error("Attendance already recorded within the configured duplicate window.");
    error.statusCode = 409;
    error.details = {
      lastAttendance: recentDuplicate,
      timeRemaining: Math.max(1, Math.ceil((recentDuplicate.createdAt.getTime() + duplicateIntervalMs - Date.now()) / 1000))
    };
    throw error;
  }

  let record = await Attendance.findOne(getTodayQuery(userId, now, shiftDetails)).sort({ createdAt: -1 });

  if (!record && normalizedAction === "checkout") {
    const error = new Error("Cannot check out before an approved clock-in.");
    error.statusCode = 409;
    throw error;
  }

  if (!record) {
    const approvalStatus = needsApproval && normalizedAction !== "checkout" ? "pending" : "not_required";
    record = await Attendance.create({
      userId,
      date: shiftDate,
      checkIn: normalizedAction === "checkout" || approvalStatus === "pending" ? null : now,
      checkInRequestedAt: approvalStatus === "pending" ? now : null,
      checkOut: normalizedAction === "checkout" ? now : null,
      approvalStatus,
      status: status || deriveStatus(now, shiftDetails),
      method,
      attendanceType: method,
      isLate: deriveStatus(now, shiftDetails) === "Late",
      lateMinutes,
      location: normalizedLocation || location,
      faceData,
      faceVerified,
      faceMatchScore,
      liveness,
      biometricData,
      rfidData,
      voiceData,
      notes,
      ipAddress: req?.ip,
      deviceInfo: req?.headers?.["user-agent"] || ""
    });
  } else if (normalizedAction === "checkout") {
    if (record.approvalStatus === "pending") {
      const error = new Error("Clock-in is still pending admin approval.");
      error.statusCode = 409;
      throw error;
    }

    if (record.approvalStatus === "rejected" || !record.checkIn) {
      const error = new Error("Cannot check out before an approved clock-in.");
      error.statusCode = 409;
      throw error;
    }

    if (record.checkOut) {
      const error = new Error("Attendance has already been clocked out.");
      error.statusCode = 409;
      throw error;
    }

    record.checkOut = now;
    record.workMinutes = calculateWorkMinutes(record.checkIn, record.checkOut);
    record.workHours = Number((record.workMinutes / 60).toFixed(2));
    record.method = method;
    record.attendanceType = method;
    record.status = status || record.status || "Present";
    if (normalizedLocation || location) record.location = normalizedLocation || location;
    if (notes) record.notes = notes;
    await record.save();
  } else {
    if (record.approvalStatus === "pending") {
      await emitAttendanceEvent(req, record, "checkin");
      return record;
    }

    if (record.checkOut) {
      const error = new Error("Attendance for this shift is already complete.");
      error.statusCode = 409;
      throw error;
    }

    if (record.checkIn) {
      const error = new Error("Attendance has already been clocked in for this shift.");
      error.statusCode = 409;
      throw error;
    }

    if (needsApproval && record.approvalStatus === "rejected") {
      record.checkInRequestedAt = now;
      record.approvalStatus = "pending";
      record.approvalActionAt = null;
      record.rejectionReason = "";
      record.rejectedBy = null;
      record.approvedBy = null;
      record.checkIn = null;
      record.checkOut = null;
    } else {
      record.checkIn = record.checkIn || now;
      record.approvalStatus = record.approvalStatus === "not_required" ? "not_required" : "approved";
    }
    record.status = status || deriveStatus(record.checkIn || record.checkInRequestedAt || now, shiftDetails);
    record.method = method;
    record.attendanceType = method;
    record.isLate = record.status === "Late";
    if (normalizedLocation || location) record.location = normalizedLocation || location;
    if (faceData) record.faceData = faceData;
    if (typeof faceVerified === "boolean") record.faceVerified = faceVerified;
    if (faceMatchScore !== null) record.faceMatchScore = faceMatchScore;
    if (liveness) record.liveness = liveness;
    if (biometricData) record.biometricData = biometricData;
    if (rfidData) record.rfidData = rfidData;
    if (voiceData) record.voiceData = voiceData;
    if (notes) record.notes = notes;
    await record.save();
  }

  await emitAttendanceEvent(req, record, normalizedAction);
  return record;
};

export const autoCheckoutEndedShifts = async (app, now = new Date()) => {
  const activeRecords = await Attendance.find({
    checkIn: { $ne: null },
    checkOut: null,
    approvalStatus: { $in: ["not_required", "approved"] }
  }).populate("userId", "shiftDetails");

  let completed = 0;
  for (const record of activeRecords) {
    const shiftDetails = record.userId?.shiftDetails || "";
    const { end } = getShiftBoundsForDay(record.date, shiftDetails);
    if (end > now || end <= record.checkIn) continue;

    const workMinutes = calculateWorkMinutes(record.checkIn, end);
    const updated = await Attendance.findOneAndUpdate(
      { _id: record._id, checkOut: null, checkIn: { $ne: null } },
      {
        $set: {
          checkOut: end,
          workMinutes,
          workHours: Number((workMinutes / 60).toFixed(2))
        }
      },
      { returnDocument: "after" }
    );

    if (updated) {
      completed += 1;
      await emitAttendanceEvent({ app }, updated, "checkout");
    }
  }

  return completed;
};

export const startAttendanceAutoCheckout = (app) => {
  const intervalMs = Number(process.env.ATTENDANCE_AUTO_CHECKOUT_INTERVAL_MS || 60000);
  const timer = setInterval(() => {
    autoCheckoutEndedShifts(app).catch((error) => {
      console.error("Attendance auto checkout failed:", error.message);
    });
  }, Math.max(intervalMs, 10000));
  timer.unref?.();
  return timer;
};
