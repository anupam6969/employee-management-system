import BiometricDevice from "../models/BiometricDevice.js";
import Attendance from "../models/Attendance.js";
import User from "../models/User.js";
import { recordAttendance } from "../services/attendanceService.js";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse
} from "@simplewebauthn/server";
import { getWebAuthnConfig } from "../utils/webAuthn.js";
import { setAccessCookie, setRefreshCookie } from "../utils/authCookies.js";

const serializeWebAuthnUser = (user) => {
  const safeUser = user.toObject ? user.toObject() : { ...user };
  delete safeUser.password;
  delete safeUser.refreshTokenHash;
  delete safeUser.webAuthnChallenge;
  delete safeUser.webAuthnCredentials;
  return safeUser;
};

const signWebAuthnAccessToken = (user) =>
  jwt.sign(
    { id: user._id, role: String(user.role || "employee").toLowerCase(), email: user.email, name: user.name },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "15m" }
  );

const signWebAuthnRefreshToken = (user) =>
  jwt.sign(
    { id: user._id, tokenVersion: user.updatedAt?.getTime?.() || Date.now() },
    process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "7d" }
  );

export const getWebAuthnRegistrationOptions = async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) return res.status(404).json({ message: "User not found" });

  const { rpName, rpID } = getWebAuthnConfig();
  const options = await generateRegistrationOptions({
    rpName,
    rpID,
    userName: user.email,
    userDisplayName: user.name,
    excludeCredentials: user.webAuthnCredentials.map((credential) => ({
      id: credential.credentialId,
      transports: credential.transports
    })),
    authenticatorSelection: {
      residentKey: "preferred",
      userVerification: "preferred"
    }
  });

  user.webAuthnChallenge = options.challenge;
  await user.save();
  res.json(options);
};

export const verifyWebAuthnRegistration = async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) return res.status(404).json({ message: "User not found" });

  const { rpID, origin } = getWebAuthnConfig();
  const verification = await verifyRegistrationResponse({
    response: req.body,
    expectedChallenge: user.webAuthnChallenge,
    expectedOrigin: origin,
    expectedRPID: rpID
  });

  if (!verification.verified || !verification.registrationInfo?.credential) {
    return res.status(400).json({ message: "Biometric device registration failed" });
  }

  const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
  user.webAuthnCredentials.push({
    credentialId: credential.id,
    publicKey: Buffer.from(credential.publicKey),
    counter: credential.counter,
    deviceType: credentialDeviceType,
    backedUp: credentialBackedUp,
    transports: req.body.response?.transports || []
  });
  user.webAuthnChallenge = "";
  await user.save();

  res.status(201).json({ message: "Biometric login enabled" });
};

export const getWebAuthnAuthenticationOptions = async (req, res) => {
  const user = await User.findOne({ email: req.body.email });
  if (!user || !user.webAuthnCredentials.length) {
    return res.status(404).json({ message: "No biometric credential is registered for this account" });
  }

  const { rpID } = getWebAuthnConfig();
  const options = await generateAuthenticationOptions({
    rpID,
    allowCredentials: user.webAuthnCredentials.map((credential) => ({
      id: credential.credentialId,
      transports: credential.transports
    })),
    userVerification: "preferred"
  });

  user.webAuthnChallenge = options.challenge;
  await user.save();
  res.json(options);
};

export const verifyWebAuthnAuthentication = async (req, res) => {
  const { email, response } = req.body;
  const user = await User.findOne({ email });
  if (!user) return res.status(404).json({ message: "User not found" });

  const credential = user.webAuthnCredentials.find((item) => item.credentialId === response?.id);
  if (!credential) return res.status(404).json({ message: "Biometric credential not found" });

  const { rpID, origin } = getWebAuthnConfig();
  const verification = await verifyAuthenticationResponse({
    response,
    expectedChallenge: user.webAuthnChallenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    credential: {
      id: credential.credentialId,
      publicKey: credential.publicKey,
      counter: credential.counter,
      transports: credential.transports
    }
  });

  if (!verification.verified) {
    return res.status(401).json({ message: "Biometric authentication failed" });
  }

  credential.counter = verification.authenticationInfo.newCounter;
  credential.lastUsedAt = new Date();
  user.webAuthnChallenge = "";
  user.lastSeenAt = new Date();
  const refreshToken = signWebAuthnRefreshToken(user);
  user.refreshTokenHash = await bcrypt.hash(refreshToken, 10);
  await user.save();

  const token = signWebAuthnAccessToken(user);
  setAccessCookie(res, token);
  setRefreshCookie(res, refreshToken);
  res.json({ user: serializeWebAuthnUser(user) });
};

/**
 * Register new biometric device
 */
export const registerDevice = async (req, res) => {
  try {
    const role = String(req.user.role || "").toLowerCase();
    if (role !== "admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    const { deviceId, deviceName, deviceType, manufacturer, model, serialNumber, location } = req.body;

    // Validate required fields
    if (!deviceId || !deviceName || !deviceType) {
      return res.status(400).json({ message: "Missing required fields: deviceId, deviceName, deviceType" });
    }

    // Check if device already registered
    const existing = await BiometricDevice.findOne({ deviceId });
    if (existing) {
      return res.status(409).json({ message: "Device with this ID already registered" });
    }

    const device = new BiometricDevice({
      deviceId,
      deviceName,
      deviceType,
      manufacturer,
      model,
      serialNumber,
      location: location || {},
      createdBy: req.user.id
    });

    await device.save();
    res.status(201).json({
      message: "Biometric device registered successfully",
      device
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      message: error.message,
      ...(error.details || {})
    });
  }
};

/**
 * Update device connection status (called by device service)
 */
export const updateDeviceStatus = async (req, res) => {
  try {
    const { deviceId } = req.params;
    const { status, isOnline, ipAddress, macAddress } = req.body;

    const device = await BiometricDevice.findOneAndUpdate(
      { deviceId },
      {
        status: status || "active",
        isOnline: isOnline !== undefined ? isOnline : true,
        lastConnected: new Date(),
        ...(ipAddress && { ipAddress }),
        ...(macAddress && { macAddress })
      },
      { returnDocument: "after" }
    );

    if (!device) {
      return res.status(404).json({ message: "Device not found" });
    }

    res.json({
      message: "Device status updated",
      device
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      message: error.message,
      ...(error.details || {})
    });
  }
};

/**
 * Get all registered devices
 */
export const getDevices = async (req, res) => {
  try {
    const role = String(req.user.role || "").toLowerCase();
    if (role !== "admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    const devices = await BiometricDevice.find()
      .populate("createdBy", "name email")
      .sort({ createdAt: -1 });

    res.json(devices);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Get single device details
 */
export const getDeviceDetails = async (req, res) => {
  try {
    const { deviceId } = req.params;
    const device = await BiometricDevice.findOne({ deviceId })
      .populate("createdBy", "name email")
      .populate("assignedEmployees", "name email department");

    if (!device) {
      return res.status(404).json({ message: "Device not found" });
    }

    res.json(device);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Update device configuration
 */
export const updateDeviceConfig = async (req, res) => {
  try {
    const role = String(req.user.role || "").toLowerCase();
    if (role !== "admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    const { deviceId } = req.params;
    const { deviceName, location, attendanceDelay, verificationThreshold, maxRetries, notes } = req.body;

    const device = await BiometricDevice.findOneAndUpdate(
      { deviceId },
      {
        ...(deviceName && { deviceName }),
        ...(location && { location }),
        ...(attendanceDelay !== undefined && { attendanceDelay }),
        ...(verificationThreshold !== undefined && { verificationThreshold }),
        ...(maxRetries !== undefined && { maxRetries }),
        ...(notes !== undefined && { notes })
      },
      { returnDocument: "after" }
    );

    if (!device) {
      return res.status(404).json({ message: "Device not found" });
    }

    res.json({
      message: "Device configuration updated",
      device
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Assign employees to device
 */
export const assignEmployeesToDevice = async (req, res) => {
  try {
    const role = String(req.user.role || "").toLowerCase();
    if (role !== "admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    const { deviceId } = req.params;
    const { employeeIds } = req.body;

    if (!Array.isArray(employeeIds) || employeeIds.length === 0) {
      return res.status(400).json({ message: "Please provide employee IDs array" });
    }

    // Validate all employees exist
    const employees = await User.find({ _id: { $in: employeeIds }, role: "employee" });
    if (employees.length !== employeeIds.length) {
      return res.status(404).json({ message: "Some employees not found" });
    }

    const device = await BiometricDevice.findOneAndUpdate(
      { deviceId },
      { assignedEmployees: employeeIds },
      { returnDocument: "after" }
    ).populate("assignedEmployees", "name email department");

    if (!device) {
      return res.status(404).json({ message: "Device not found" });
    }

    res.json({
      message: "Employees assigned to device",
      device
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Record biometric attendance
 */
export const recordBiometricAttendance = async (req, res) => {
  try {
    const { deviceId, employeeId, scanQuality, action = "checkin" } = req.body;

    // Validate device
    const device = await BiometricDevice.findOne({ deviceId });
    if (!device) {
      return res.status(404).json({ message: "Device not found" });
    }

    // Validate employee is assigned to this device
    if (!device.assignedEmployees.map(String).includes(String(employeeId))) {
      return res.status(403).json({ message: "Employee not assigned to this device" });
    }

    // Validate employee exists
    const employee = await User.findById(employeeId);
    if (!employee) {
      return res.status(404).json({ message: "Employee not found" });
    }

    const attendance = await recordAttendance({
      req,
      userId: employeeId,
      action,
      method: "biometric",
      requiresApproval: String(req.user.role || "").toLowerCase() !== "admin" && action === "checkin",
      biometricData: {
        deviceId,
        scanQuality: scanQuality || 100
      },
      duplicateIntervalMs: device.attendanceDelay || 300000
    });

    res.status(attendance.approvalStatus === "pending" ? 202 : 201).json({
      message: attendance.approvalStatus === "pending"
        ? "Biometric clock-in request sent for admin approval."
        : `Attendance ${action} recorded successfully`,
      attendance
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      message: error.message,
      ...(error.details || {})
    });
  }
};

/**
 * Get device attendance logs
 */
export const getDeviceAttendanceLogs = async (req, res) => {
  try {
    const role = String(req.user.role || "").toLowerCase();
    if (role !== "admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    const { deviceId } = req.params;
    const { startDate, endDate } = req.query;

    const query = { 
      method: "biometric",
      "biometricData.deviceId": deviceId
    };

    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) query.createdAt.$lte = new Date(endDate);
    }

    const logs = await Attendance.find(query)
      .populate("userId", "name email employeeId department")
      .sort({ createdAt: -1 });

    res.json(logs);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export default {
  registerDevice,
  updateDeviceStatus,
  getDevices,
  getDeviceDetails,
  updateDeviceConfig,
  assignEmployeesToDevice,
  recordBiometricAttendance,
  getDeviceAttendanceLogs
};
