import Attendance from "../models/Attendance.js";
import User from "../models/User.js";
import Notification from "../models/Notification.js";
import { cosineSimilarity, hasBasicLiveness } from "../utils/faceMatch.js";
import { calculateWorkMinutes, deriveStatus, emitAttendanceEvent, getDayRange, getTodayQuery, normalizeAttendanceLocation, recordAttendance } from "../services/attendanceService.js";
import { getLateMinutes } from "../utils/attendanceShift.js";
import { isPayrollPeriodLocked } from "../services/payrollSettingsService.js";
import mongoose from "mongoose";
import { getBusinessMonthRange, getCurrentBusinessMonth, parseBusinessDate } from "../utils/timezone.js";

const FACE_MATCH_THRESHOLD = Number(process.env.FACE_MATCH_THRESHOLD || 0.86);
const VOICE_COMMANDS = ["mark my attendance", "मेरी उपस्थिति दर्ज करें", "marquer ma présence", "marcar mi asistencia"];

const isAdmin = (req) => String(req.user?.role || "").toLowerCase() === "admin";

const getScopedUserId = (req, source = {}) => {
  const requestedUserId = source.userId || source.employeeId;

  if (isAdmin(req)) {
    return requestedUserId || null;
  }

  if (requestedUserId && String(requestedUserId) !== String(req.user.id)) {
    const error = new Error("Access denied: employees can only access their own attendance");
    error.statusCode = 403;
    throw error;
  }

  return req.user.id;
};

const assertValidObjectId = (value, field = "userId") => {
  if (value && !mongoose.Types.ObjectId.isValid(value)) {
    const error = new Error(`Invalid ${field}`);
    error.statusCode = 400;
    throw error;
  }
};

export const enrollFace = async (req, res) => {
  const employeeId = getScopedUserId(req, { employeeId: req.body.employeeId }) || req.user.id;
  const { embedding, model = "face-api.js" } = req.body;
  assertValidObjectId(employeeId, "employeeId");

  if (!Array.isArray(embedding) || embedding.length < 32) {
    return res.status(400).json({ message: "A valid face embedding is required" });
  }

  const user = await User.findByIdAndUpdate(
    employeeId,
    {
      faceProfile: {
        embedding,
        model,
        enrolledAt: new Date(),
        updatedAt: new Date()
      }
    },
    { returnDocument: "after" }
  ).select("-password -refreshTokenHash");

  if (!user) {
    return res.status(404).json({ message: "Employee not found" });
  }

  res.json({ message: "Face profile enrolled", faceProfile: user.faceProfile });
};

export const markAttendance = async (req, res) => {
  const { action, status, faceEmbedding, liveness = {}, location, method = "manual" } = req.body;
  const normalizedAction = String(action || "checkin").toLowerCase();
  const normalizedLocation = normalizeAttendanceLocation(location);
  const isFaceRecognition = method === "face_recognition" || Boolean(faceEmbedding);
  const userId = getScopedUserId(req, req.body) || req.user.id;
  assertValidObjectId(userId);

  if (normalizedAction !== "checkout" && !normalizedLocation) {
    return res.status(400).json({ message: "A valid check-in location with latitude and longitude is required." });
  }

  let faceVerified = false;
  let faceMatchScore = null;

  if (normalizedAction !== "checkout" && isFaceRecognition) {
    const employee = await User.findById(userId).select("faceProfile");
    const storedEmbedding = employee?.faceProfile?.embedding || [];

    if (storedEmbedding.length) {
      if (!Array.isArray(faceEmbedding) || faceEmbedding.length < 32) {
        return res.status(400).json({ message: "A valid face embedding is required for verification" });
      }

      if (!hasBasicLiveness(liveness)) {
        return res.status(400).json({ message: "Liveness check failed. Blink or move your head and try again." });
      }

      faceMatchScore = cosineSimilarity(storedEmbedding, faceEmbedding);
      faceVerified = faceMatchScore >= FACE_MATCH_THRESHOLD;

      if (!faceVerified) {
        return res.status(403).json({ message: "Face verification failed", faceMatchScore });
      }
    }
  }

  const record = await recordAttendance({
    req,
    userId,
    action,
    method: isFaceRecognition ? "face_recognition" : "manual",
    status,
    location: normalizedAction === "checkout" ? location : normalizedLocation,
    faceVerified,
    faceMatchScore,
    liveness,
    requiresApproval: !isAdmin(req) && normalizedAction !== "checkout",
    allowOutsideShiftWindow: isAdmin(req),
    faceData: faceEmbedding ? {
      embedding: faceEmbedding,
      matchScore: faceMatchScore,
      livenessDetected: hasBasicLiveness(liveness)
    } : undefined
  });

  if (record.approvalStatus === "pending") {
    await notifyAdminsForClockInRequest(req, record);
    return res.status(202).json({
      message: "Clock-in request sent for admin approval.",
      record
    });
  }

  res.json(record);
};

export const markVoiceAttendance = async (req, res) => {
  const { transcript = "", language = "en-US", confidence = null, attempts = 1, action = "checkin", location } = req.body;
  const normalized = String(transcript).trim().toLowerCase();
  const normalizedAction = String(action || "checkin").toLowerCase();
  const normalizedLocation = normalizeAttendanceLocation(location);
  const valid = VOICE_COMMANDS.some((phrase) => normalized.includes(phrase.toLowerCase()));

  if (!valid) {
    return res.status(400).json({
      message: "Voice command not recognized. Please say: Mark my attendance",
      transcript,
      expectedPhrase: "Mark my attendance"
    });
  }

  if (normalizedAction !== "checkout" && !normalizedLocation) {
    return res.status(400).json({ message: "A valid check-in location with latitude and longitude is required." });
  }

  const record = await recordAttendance({
    req,
    userId: req.user.id,
    action,
    method: "voice_recognition",
    location: normalizedAction === "checkout" ? location : normalizedLocation,
    requiresApproval: normalizedAction !== "checkout",
    voiceData: {
      phrase: "Mark my attendance",
      transcript,
      language,
      confidence,
      attempts
    }
  });

  if (record.approvalStatus === "pending") {
    await notifyAdminsForClockInRequest(req, record);
    return res.status(202).json({
      message: "Voice clock-in request sent for admin approval.",
      attendance: record
    });
  }

  res.status(201).json({ message: "Voice attendance marked successfully", attendance: record });
};

export const reviewClockInRequest = async (req, res) => {
  if (!isAdmin(req)) {
    return res.status(403).json({ message: "Access denied" });
  }

  const { decision, reason = "" } = req.body;
  const normalizedDecision = String(decision || "").toLowerCase();

  if (!["approved", "rejected"].includes(normalizedDecision)) {
    return res.status(400).json({ message: "Decision must be approved or rejected" });
  }

  const record = await Attendance.findById(req.params.id);

  if (!record) {
    return res.status(404).json({ message: "Attendance request not found" });
  }

  if (await isPayrollPeriodLocked(record.date)) {
    return res.status(409).json({ message: "Attendance is locked because payroll has already been processed for this month." });
  }

  if (record.approvalStatus !== "pending") {
    return res.status(409).json({ message: "Clock-in request has already been reviewed" });
  }

  const actionAt = new Date();

  if (normalizedDecision === "approved") {
    const checkInTime = record.checkInRequestedAt || actionAt;
    const employee = await User.findById(record.userId).select("shiftDetails");
    record.checkIn = checkInTime;
    record.approvalStatus = "approved";
    record.approvedBy = req.user.id;
    record.rejectedBy = null;
    record.rejectionReason = "";
    record.approvalActionAt = actionAt;
    record.status = deriveStatus(checkInTime, employee?.shiftDetails);
    record.isLate = record.status === "Late";
    record.lateMinutes = getLateMinutes(checkInTime, employee?.shiftDetails);
  } else {
    record.approvalStatus = "rejected";
    record.rejectedBy = req.user.id;
    record.approvedBy = null;
    record.rejectionReason = reason;
    record.approvalActionAt = actionAt;
    record.checkIn = null;
    record.checkOut = null;
    record.workMinutes = 0;
    record.workHours = 0;
  }

  await record.save();
  await Notification.create({
    recipient: record.userId,
    sender: req.user.id,
    type: "attendance",
    title: normalizedDecision === "approved" ? "Clock-in approved" : "Clock-in rejected",
    message: normalizedDecision === "approved"
      ? "Your clock-in request was approved."
      : reason || "Your clock-in request was rejected.",
    link: "/attendance"
  });
  await emitAttendanceEvent(req, record, normalizedDecision === "approved" ? "approve" : "reject");

  const populated = await Attendance.findById(record._id)
    .populate("userId", "employeeId name email department designation role status shiftDetails")
    .populate("approvedBy", "name email")
    .populate("rejectedBy", "name email");

  res.json(populated);
};

export const getAttendance = async (req, res) => {
  const filter = {};
  const userId = getScopedUserId(req, req.query);

  if (userId) {
    assertValidObjectId(userId);
    filter.userId = userId;
  }

  if (String(req.query.today || "").toLowerCase() === "true") {
    if (userId) {
      const employee = await User.findById(userId).select("shiftDetails");
      filter.date = getTodayQuery(userId, new Date(), employee?.shiftDetails).date;
    } else {
      const { start, end } = getDayRange(new Date());
      filter.date = { $gte: start, $lt: end };
    }
  } else if (req.query.date) {
    const { start, end } = getDayRange(parseBusinessDate(req.query.date));
    filter.date = { $gte: start, $lt: end };
  }

  const requestedStatus = String(req.query.status || "").trim();
  if (requestedStatus) {
    filter.status = new RegExp(`^${escapeRegExp(requestedStatus)}$`, "i");
  }

  let data = await Attendance.find(filter)
    .populate("userId", "employeeId name email department designation role status shiftDetails")
    .sort({ createdAt: -1 });

  const department = String(req.query.department || "").trim().toLowerCase();
  if (department) {
    data = data.filter((record) => String(record.userId?.department || "").trim().toLowerCase() === department);
  }

  res.json(data);
};

export const patchAttendanceRecord = async (req, res) => {
  if (!isAdmin(req)) {
    return res.status(403).json({ message: "Access denied" });
  }

  const status = normalizeAttendanceStatus(req.body.status);
  if (!status) {
    return res.status(400).json({ message: "Status must be Present, Absent, or On Leave" });
  }

  const { start } = getDayRange(req.body.date ? parseBusinessDate(req.body.date) : new Date());
  if (await isPayrollPeriodLocked(start)) {
    return res.status(409).json({ message: "Attendance is locked because payroll has already been processed for this month." });
  }
  const update = {
    status,
    method: "manual",
    attendanceType: "manual",
    isEdited: true,
    editedBy: req.user.id,
    editedAt: new Date()
  };

  if (status === "Present") {
    update.checkIn = req.body.checkIn ? new Date(req.body.checkIn) : new Date();
    update.approvalStatus = "not_required";
  }

  if (status === "Absent" || status === "On Leave") {
    update.checkIn = null;
    update.checkOut = null;
    update.workMinutes = 0;
    update.workHours = 0;
    update.approvalStatus = "not_required";
  }

  let record = null;

  if (mongoose.Types.ObjectId.isValid(req.params.id)) {
    record = await Attendance.findById(req.params.id);
  }

  if (record) {
    Object.assign(record, update);
  } else {
    assertValidObjectId(req.params.id, "employeeId");
    record = await Attendance.findOneAndUpdate(
      { userId: req.params.id, date: start },
      { $set: update, $setOnInsert: { userId: req.params.id, date: start } },
      { new: true, upsert: true, runValidators: true }
    );
  }

  await record.save?.();

  const populated = await Attendance.findById(record._id)
    .populate("userId", "employeeId name email department designation role status shiftDetails")
    .populate("editedBy", "name email");

  res.json(populated);
};

export const getCheckInApprovalRequests = async (req, res) => {
  if (!isAdmin(req)) {
    return res.status(403).json({ message: "Access denied" });
  }

  const filter = { approvalStatus: { $in: ["pending", "approved", "rejected"] } };
  const status = String(req.query.status || "").trim().toLowerCase();

  if (["pending", "approved", "rejected"].includes(status)) {
    filter.approvalStatus = status;
  }

  if (req.query.from || req.query.to) {
    filter.date = {};
    if (req.query.from) filter.date.$gte = getDayRange(parseBusinessDate(req.query.from)).start;
    if (req.query.to) filter.date.$lt = getDayRange(parseBusinessDate(req.query.to)).end;
  }

  let requests = await Attendance.find(filter)
    .populate("userId", "employeeId name email department designation role status profileImage shiftDetails")
    .populate("approvedBy", "name email")
    .populate("rejectedBy", "name email")
    .sort({ createdAt: -1 });

  const department = String(req.query.department || "").trim().toLowerCase();
  if (department) {
    requests = requests.filter((record) => String(record.userId?.department || "").trim().toLowerCase() === department);
  }

  res.json(requests);
};

export const patchCheckInApprovalRequest = async (req, res) => {
  if (!isAdmin(req)) {
    return res.status(403).json({ message: "Access denied" });
  }

  const status = String(req.body.status || "").trim().toLowerCase();
  if (!["approved", "rejected"].includes(status)) {
    return res.status(400).json({ message: "Status must be Approved or Rejected" });
  }

  const record = await Attendance.findById(req.params.id);
  if (!record) {
    return res.status(404).json({ message: "Attendance request not found" });
  }

  if (await isPayrollPeriodLocked(record.date)) {
    return res.status(409).json({ message: "Attendance is locked because payroll has already been processed for this month." });
  }

  const actionAt = req.body.approvedAt ? new Date(req.body.approvedAt) : new Date();

  if (status === "approved") {
    const checkInTime = record.checkInRequestedAt || actionAt;
    const employee = await User.findById(record.userId).select("shiftDetails");
    record.checkIn = checkInTime;
    record.approvalStatus = "approved";
    record.approvedBy = req.user.id;
    record.rejectedBy = null;
    record.rejectionReason = "";
    record.approvalActionAt = actionAt;
    record.status = deriveStatus(checkInTime, employee?.shiftDetails);
    record.isLate = record.status === "Late";
    record.lateMinutes = getLateMinutes(checkInTime, employee?.shiftDetails);
  } else {
    record.approvalStatus = "rejected";
    record.rejectedBy = req.user.id;
    record.approvedBy = null;
    record.rejectionReason = req.body.rejectionReason || "";
    record.approvalActionAt = actionAt;
    record.checkIn = null;
    record.checkOut = null;
    record.workMinutes = 0;
    record.workHours = 0;
  }

  await record.save();

  const populated = await Attendance.findById(record._id)
    .populate("userId", "employeeId name email department designation role status profileImage shiftDetails")
    .populate("approvedBy", "name email")
    .populate("rejectedBy", "name email");

  res.json(populated);
};

export const getAttendanceSummary = async (req, res) => {
  const currentPeriod = getCurrentBusinessMonth();
  const month = Number(req.query.month ?? currentPeriod.month);
  const year = Number(req.query.year ?? currentPeriod.year);
  const userId = getScopedUserId(req, req.query);

  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year) || year < 2000 || year > 9999) {
    return res.status(400).json({ message: "A valid month and year are required" });
  }

  const { start: monthStart, end: monthEnd } = getBusinessMonthRange(year, month);
  const filter = { date: { $gte: monthStart, $lt: monthEnd } };

  if (userId) {
    assertValidObjectId(userId);
    filter.userId = userId;
  }

  const records = await Attendance.find(filter)
    .populate("userId", "employeeId name email department designation role status")
    .sort({ date: -1, createdAt: -1 });

  const presentDays = userId
    ? records.filter((record) => Boolean(record.checkIn)).length
    : new Set(records
        .filter((record) => Boolean(record.checkIn))
        .map((record) => `${record.userId?._id || record.userId}-${startOfDate(record.date || record.checkIn).toISOString()}`)).size;
  const checkedOutDays = records.filter((record) => Boolean(record.checkOut)).length;
  const totalWorkingMinutes = records.reduce((total, record) => {
    if (!record.checkIn || !record.checkOut) return total;
    return total + calculateWorkMinutes(record.checkIn, record.checkOut);
  }, 0);

  res.json({
    month,
    year,
    scope: userId ? "employee" : "organization",
    userId: userId || null,
    stats: {
      presentDays,
      checkedOutDays,
      totalRecords: records.length,
      totalWorkingHours: (totalWorkingMinutes / 60).toFixed(1)
    },
    records
  });
};

export const getAttendanceAnalytics = async (req, res) => {
  const { start, end } = getDayRange(req.query.date ? parseBusinessDate(req.query.date) : new Date());
  const filter = { date: { $gte: start, $lt: end } };
  const userId = getScopedUserId(req, req.query);

  if (userId) {
    assertValidObjectId(userId);
    filter.userId = new mongoose.Types.ObjectId(userId);
  }

  const [byMethod, byStatus, recentLogs] = await Promise.all([
    Attendance.aggregate([
      { $match: filter },
      { $group: { _id: "$method", count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]),
    Attendance.aggregate([
      { $match: filter },
      { $group: { _id: "$status", count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]),
    Attendance.find(filter)
      .populate("userId", "employeeId name email department designation")
      .sort({ createdAt: -1 })
      .limit(30)
  ]);

  res.json({ date: start, byMethod, byStatus, recentLogs });
};

const startOfDate = (value) => {
  return getDayRange(value).start;
};

const escapeRegExp = (value = "") => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const normalizeAttendanceStatus = (value = "") => {
  const normalized = String(value).trim().toLowerCase();
  if (normalized === "present") return "Present";
  if (normalized === "absent") return "Absent";
  if (["leave", "on leave", "on_leave"].includes(normalized)) return "On Leave";
  return "";
};

const notifyAdminsForClockInRequest = async (req, record) => {
  const admins = await User.find({ role: "admin" }).select("_id");

  if (!admins.length) return;

  await Notification.insertMany(admins.map((admin) => ({
    recipient: admin._id,
    sender: req.user.id,
    type: "attendance",
    title: "Clock-in approval request",
    message: `${req.user.name || "Employee"} requested clock-in approval.`,
    link: "/attendance"
  })));
};
