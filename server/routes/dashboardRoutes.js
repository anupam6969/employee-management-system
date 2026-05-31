import express from "express";
import {
  getDashboardSummary,
  getEmployeeDashboardSummary
} from "../controllers/dashboardController.js";
import { verifyToken } from "../middleware/authMiddleware.js";
import { isAdminOnly } from "../middleware/roleMiddleware.js";

const router = express.Router();

router.get("/summary", verifyToken, isAdminOnly, getDashboardSummary);
router.get("/employee-summary", verifyToken, getEmployeeDashboardSummary);

export default router;
