import express from "express";
import {
  enrollFace,
  getAttendance,
  getAttendanceAnalytics,
  getCheckInApprovalRequests,
  getAttendanceSummary,
  markAttendance,
  markVoiceAttendance,
  patchAttendanceRecord,
  patchCheckInApprovalRequest,
  reviewClockInRequest
} from "../controllers/attendanceController.js";
import { verifyToken } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(verifyToken);
router.post("/face/enroll", enrollFace);
router.post("/voice", markVoiceAttendance);
router.post("/", markAttendance);
router.get("/approval-requests", getCheckInApprovalRequests);
router.patch("/approval-requests/:id", patchCheckInApprovalRequest);
router.patch("/:id/review", reviewClockInRequest);
router.patch("/:id", patchAttendanceRecord);
router.get("/", getAttendance);
router.get("/summary", getAttendanceSummary);
router.get("/analytics", getAttendanceAnalytics);

export default router;
