import express from "express";
import { verifyToken } from "../middleware/authMiddleware.js";
import { isAdminOnly } from "../middleware/roleMiddleware.js";
import {
  registerDevice,
  updateDeviceStatus,
  getDevices,
  getDeviceDetails,
  updateDeviceConfig,
  assignEmployeesToDevice,
  recordBiometricAttendance,
  getDeviceAttendanceLogs,
  getWebAuthnAuthenticationOptions,
  getWebAuthnRegistrationOptions,
  verifyWebAuthnAuthentication,
  verifyWebAuthnRegistration
} from "../controllers/biometricController.js";

const router = express.Router();

router.post("/webauthn/register/options", verifyToken, getWebAuthnRegistrationOptions);
router.post("/webauthn/register/verify", verifyToken, verifyWebAuthnRegistration);
router.post("/webauthn/login/options", getWebAuthnAuthenticationOptions);
router.post("/webauthn/login/verify", verifyWebAuthnAuthentication);

// Register new device
router.post("/devices", verifyToken, isAdminOnly, registerDevice);

// Update device status (called by device service)
router.put("/devices/:deviceId/status", updateDeviceStatus);

// Get all devices
router.get("/devices", verifyToken, getDevices);

// Get device details
router.get("/devices/:deviceId", verifyToken, getDeviceDetails);

// Update device configuration
router.put("/devices/:deviceId", verifyToken, isAdminOnly, updateDeviceConfig);

// Assign employees to device
router.post("/devices/:deviceId/assign", verifyToken, isAdminOnly, assignEmployeesToDevice);

// Record biometric attendance
router.post("/attendance", verifyToken, recordBiometricAttendance);

// Get device attendance logs
router.get("/devices/:deviceId/logs", verifyToken, getDeviceAttendanceLogs);

export default router;
