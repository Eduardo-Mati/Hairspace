import { Router } from "express";
import {
  getMe,
  login,
  registerClient,
  updateClientProfile,
} from "../controllers/auth.controller.js";
import { requireAuth, requireRole } from "../middlewares/auth.middleware.js";

const router = Router();

router.post("/register", registerClient);
router.post("/login", login);
router.get("/me", requireAuth, getMe);
router.patch("/me", requireAuth, requireRole("client"), updateClientProfile);

export default router;
