import express from "express";
import { getConversationSummaries, getMessages, markConversationSeen, sendMessage } from "../controllers/messageController.js";
import { verifyToken } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(verifyToken);
router.get("/summaries", getConversationSummaries);
router.get("/", getMessages);
router.post("/send", sendMessage);
router.patch("/seen/:teammateId", markConversationSeen);

export default router;
