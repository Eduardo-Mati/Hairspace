import { Router } from "express";
import {
  createManagedBarbershop,
  listAdminCandidates,
  listManagedBarbershops,
  patchManagedBarbershop,
} from "../controllers/general-manager.controller.js";
import { requireAuth, requireRole } from "../middlewares/auth.middleware.js";

const router = Router();

router.use(requireAuth, requireRole("general_manager"));
router.get("/barbershops", listManagedBarbershops);
router.get("/admin-candidates", listAdminCandidates);
router.post("/barbershops", createManagedBarbershop);
router.patch("/barbershops/:id", patchManagedBarbershop);

export default router;
