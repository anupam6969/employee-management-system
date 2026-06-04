import express from "express";
import { login, getCurrentUser, logout, refresh, changePassword } from "../controllers/authController.js";
import { verifyToken } from "../middleware/authMiddleware.js";
import { authLimiter } from "../middleware/securityMiddleware.js";

const router = express.Router();

router.post("/register", authLimiter, (req, res) => {
  res.status(403).json({ message: "Direct registration is disabled. Please contact admin." });
});
router.post("/login", authLimiter, login);
router.post("/refresh", refresh);
router.post("/logout", verifyToken, logout);
router.put("/change-password", verifyToken, changePassword);
router.get("/me", verifyToken, getCurrentUser);

export default router;
