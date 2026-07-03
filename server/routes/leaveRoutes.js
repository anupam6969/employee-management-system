import express from "express";
import {
  applyLeave,
  cancelLeave,
  getAdminLeaveRequests,
  getLeaveBalance,
  getLeaveRequests,
  patchAdminLeaveRequest,
  updateLeaveStatus
} from "../controllers/leaveController.js";
import { verifyToken } from "../middleware/authMiddleware.js";
import { isAdmin } from "../middleware/roleMiddleware.js";

const router = express.Router();

router.use(verifyToken);
router.get("/", getLeaveRequests);
router.get("/requests", isAdmin, getAdminLeaveRequests);
router.get("/balance", getLeaveBalance);
router.post("/", applyLeave);
router.patch("/requests/:id", isAdmin, patchAdminLeaveRequest);
router.patch("/:id/cancel", cancelLeave);
router.patch("/:id/status", isAdmin, updateLeaveStatus);

export default router;
