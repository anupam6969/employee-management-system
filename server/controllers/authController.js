import User from "../models/User.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { normalizeRole, serializeEmployee } from "../utils/employeeProfile.js";
import { clearAuthCookies, refreshCookieName, setAccessCookie, setRefreshCookie } from "../utils/authCookies.js";

const allowedRoles = ["admin", "employee"];
const signAccessToken = (user) =>
  jwt.sign(
    { id: user._id, role: String(user.role || "employee").toLowerCase(), email: user.email, name: user.name },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "15m" }
  );

const signRefreshToken = (user) =>
  jwt.sign(
    { id: user._id, tokenVersion: user.updatedAt?.getTime?.() || Date.now() },
    process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "7d" }
  );

const persistRefreshToken = async (user) => {
  user.role = normalizeRole(user.role);
  const refreshToken = signRefreshToken(user);
  user.refreshTokenHash = await bcrypt.hash(refreshToken, 10);
  await user.save();
  return refreshToken;
};

export const register = async (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password || String(password).length < 8) {
    return res.status(400).json({ message: "Name, email, and an 8+ character password are required" });
  }

  const existingUser = await User.findOne({ email: req.body.email });

  if (existingUser) {
    return res.status(400).json({ message: "User already exists" });
  }

  const hash = await bcrypt.hash(req.body.password, 10);
  const normalizedRole = String(req.body.role || "employee").toLowerCase();
  if (!allowedRoles.includes(normalizedRole)) {
    return res.status(400).json({ message: "Invalid role" });
  }
  const user = await User.create({ ...req.body, password: hash, lastSeenAt: new Date(), role: normalizedRole });
  const refreshToken = await persistRefreshToken(user);
  const safeUser = await User.findById(user._id).select("-password -refreshTokenHash");
  const serializedUser = serializeEmployee(safeUser);
  const token = signAccessToken(safeUser);

  setAccessCookie(res, token);
  setRefreshCookie(res, refreshToken);
  res.status(201).json({ user: serializedUser });
};

export const login = async (req, res) => {
  const identifier = String(req.body.employeeId || req.body.email || "").trim();
  const requestedRole = String(req.body.role || "").trim().toLowerCase();

  if (!identifier || !req.body.password) {
    return res.status(400).json({ message: "Employee ID and password are required" });
  }

  if (requestedRole && !allowedRoles.includes(requestedRole)) {
    return res.status(400).json({ message: "Invalid login portal" });
  }

  const user = await User.findOne({
    $or: [
      { employeeId: identifier },
      { employeeId: identifier.toUpperCase() },
      { email: identifier.toLowerCase() }
    ]
  });

  if (!user) {
    return res.status(400).json({ message: "Invalid employee ID or password" });
  }

  if (requestedRole && normalizeRole(user.role) !== requestedRole) {
    return res.status(403).json({
      message: requestedRole === "admin"
        ? "This ID does not have admin access"
        : "Please use the admin login option for this ID"
    });
  }

  const match = await bcrypt.compare(req.body.password, user.password);
  if (!match) {
    return res.status(400).json({ message: "Invalid employee ID or password" });
  }

  user.lastSeenAt = new Date();
  const refreshToken = await persistRefreshToken(user);
  const token = signAccessToken(user);

  const safeUser = user.toObject();
  delete safeUser.password;
  delete safeUser.refreshTokenHash;

  setAccessCookie(res, token);
  setRefreshCookie(res, refreshToken);
  res.json({ user: serializeEmployee(safeUser) });
};

export const refresh = async (req, res) => {
  const refreshToken = req.cookies?.[refreshCookieName];

  if (!refreshToken) {
    return res.status(400).json({ message: "Refresh token is required" });
  }

  const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET);
  const user = await User.findById(decoded.id);

  if (!user?.refreshTokenHash) {
    return res.status(401).json({ message: "Invalid refresh token" });
  }

  const matches = await bcrypt.compare(refreshToken, user.refreshTokenHash);

  if (!matches) {
    return res.status(401).json({ message: "Invalid refresh token" });
  }

  user.role = normalizeRole(user.role);
  await user.save();
  const token = signAccessToken(user);
  setAccessCookie(res, token);
  res.json({ user: serializeEmployee(user) });
};

export const logout = async (req, res) => {
  await User.findByIdAndUpdate(req.user.id, { refreshTokenHash: "" });
  clearAuthCookies(res);
  res.json({ message: "Logged out successfully" });
};

export const changePassword = async (req, res) => {
  const currentPassword = String(req.body.currentPassword || "");
  const newPassword = String(req.body.newPassword || "");
  const confirmPassword = String(req.body.confirmPassword || "");

  if (!currentPassword || !newPassword || !confirmPassword) {
    return res.status(400).json({ message: "Current password, new password, and confirm password are required" });
  }

  if (newPassword.length < 8) {
    return res.status(400).json({ message: "New password must be at least 8 characters" });
  }

  if (newPassword !== confirmPassword) {
    return res.status(400).json({ message: "New password and confirm password do not match" });
  }

  const user = await User.findById(req.user.id).select("password");

  if (!user) {
    return res.status(404).json({ message: "User not found" });
  }

  const matches = await bcrypt.compare(currentPassword, user.password);

  if (!matches) {
    return res.status(400).json({ message: "Current password is incorrect" });
  }

  user.password = await bcrypt.hash(newPassword, 10);
  await user.save();

  res.json({ message: "Password changed successfully" });
};

export const getCurrentUser = async (req, res) => {
  const user = await User.findByIdAndUpdate(
    req.user.id,
    { lastSeenAt: new Date() },
    { returnDocument: "after" }
  ).select("-password -refreshTokenHash");

  if (!user) {
    return res.status(404).json({ message: "User not found" });
  }

  res.json(serializeEmployee(user));
};
