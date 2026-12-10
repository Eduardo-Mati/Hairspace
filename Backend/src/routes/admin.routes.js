import { Router } from "express";
import { requireAuth, requireRole } from "../middlewares/auth.middleware.js";
import {
  getAdminBarbershop,
  getAdminEarnings,
  listAdminBookings,
  patchAdminBarbershop,
  patchAdminBookingStatus,
} from "../controllers/admin.controller.js";
import {
  createAdminProfessional,
  listAdminProfessionals,
} from "../controllers/professionals.controller.js";

const router = Router();

router.use(requireAuth, requireRole("admin"));
router.get("/barbershop", getAdminBarbershop);
router.patch("/barbershop", patchAdminBarbershop);
router.get("/bookings", listAdminBookings);
router.get("/earnings", getAdminEarnings);
router.patch("/bookings/:id/status", patchAdminBookingStatus);
router.get("/professionals", listAdminProfessionals);
router.post("/professionals", createAdminProfessional);

export default router;
