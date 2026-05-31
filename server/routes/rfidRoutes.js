import express from "express";
import { verifyToken } from "../middleware/authMiddleware.js";
import { isAdminOnly } from "../middleware/roleMiddleware.js";
import {
  issueCard,
  scanCard,
  getAllCards,
  getEmployeeCard,
  updateCardStatus,
  reportCardLost,
  replaceCard,
  getCardUsageHistory
} from "../controllers/rfidController.js";

const router = express.Router();

const verifyRfidService = (req, res, next) => {
  const expectedToken = process.env.RFID_SERVICE_TOKEN;
  const providedToken = req.headers["x-rfid-service-token"];

  if (!expectedToken || providedToken !== expectedToken) {
    return res.status(401).json({ message: "Invalid RFID service token" });
  }

  next();
};

// Issue new card (admin only)
router.post("/cards", verifyToken, isAdminOnly, issueCard);

// Scan card and mark attendance
router.post("/scan", verifyToken, scanCard);
router.post("/scan/device", verifyRfidService, scanCard);

// Get all cards
router.get("/cards", verifyToken, getAllCards);
router.put("/cards/:cardId/status", verifyToken, isAdminOnly, updateCardStatus);

// Get employee's card
router.get("/cards/employee/:employeeId", verifyToken, getEmployeeCard);

// Get employee's own card
router.get("/my-card", verifyToken, (req, res, next) => {
  req.params.employeeId = req.user.id;
  getEmployeeCard(req, res);
});

// Report card as lost
router.put("/cards/:cardId/lost", verifyToken, reportCardLost);

// Replace lost card
router.post("/cards/:cardId/replace", verifyToken, isAdminOnly, replaceCard);

// Get card usage history
router.get("/cards/:cardId/history", verifyToken, getCardUsageHistory);

export default router;
