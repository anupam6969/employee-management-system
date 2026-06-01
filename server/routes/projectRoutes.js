import express from "express";
import {
  assignEmployees,
  completeOwnAssignment,
  createProject,
  deleteProject,
  getProjects,
  removeEmployeeFromProject,
  updateProject
} from "../controllers/projectController.js";
import { verifyToken } from "../middleware/authMiddleware.js";
import { isAdmin } from "../middleware/roleMiddleware.js";

const router = express.Router();

router.use(verifyToken);
router.get("/", getProjects);
router.patch("/:id/complete", completeOwnAssignment);
router.use(isAdmin);
router.post("/", createProject);
router.put("/:id", updateProject);
router.post("/:id/assign", assignEmployees);
router.delete("/:id/employees/:employeeId", removeEmployeeFromProject);
router.delete("/:id", deleteProject);

export default router;
