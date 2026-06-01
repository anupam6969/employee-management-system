import express from "express";
import {
  createMeeting,
  deleteMeeting,
  getMeetings,
  updateParticipantAttendance,
  updateRsvp,
  updateMeeting
} from "../controllers/meetingController.js";
import { verifyToken } from "../middleware/authMiddleware.js";
import { isAdminOnly } from "../middleware/roleMiddleware.js";

const router = express.Router();

router.use(verifyToken);
router.get("/", getMeetings);
router.post("/", isAdminOnly, createMeeting);
router.patch("/:id/rsvp", updateRsvp);
router.patch("/:id/participants/:employeeId/attendance", isAdminOnly, updateParticipantAttendance);
router.put("/:id", isAdminOnly, updateMeeting);
router.delete("/:id", isAdminOnly, deleteMeeting);

export default router;
