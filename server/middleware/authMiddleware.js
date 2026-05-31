import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { accessCookieName } from "../utils/authCookies.js";
import { normalizeRole } from "../utils/employeeProfile.js";

export const verifyToken = async (req, res, next) => {
  const authHeader = req.headers.authorization || "";
  const headerToken = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7)
    : authHeader;
  const token = req.cookies?.[accessCookieName] || headerToken;

  if (!token) return res.status(401).json({ message: "No token provided" });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select("_id role email name");

    if (!user) {
      return res.status(401).json({ message: "Invalid token user" });
    }

    req.user = {
      ...decoded,
      id: String(user._id),
      role: normalizeRole(user.role),
      email: user.email,
      name: user.name
    };

    next();
  } catch {
    res.status(401).json({ message: "Invalid token" });
  }
};
