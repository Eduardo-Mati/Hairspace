import { Router } from "express";
import {
  getBooking,
  postBooking,
  getAvailableSlots,
  listClientBookings,
  patchClientBooking,
  postClientRescheduleResponse,
  postHomeEstimate,
} from "../controllers/bookings.controller.js";
import { requireAuth, requireRole } from "../middlewares/auth.middleware.js";

const router = Router();

// Público — usado pelo app do cliente.
router.get("/available", getAvailableSlots);
router.post("/home-estimate", requireAuth, requireRole("client"), postHomeEstimate);
router.get("/mine", requireAuth, requireRole("client"), listClientBookings);
router.patch("/:id/cancel", requireAuth, requireRole("client"), patchClientBooking);
router.post(
  "/:id/reschedule-response",
  requireAuth,
  requireRole("client"),
  postClientRescheduleResponse,
);
router.post("/", requireAuth, requireRole("client"), postBooking);
router.get("/:id", getBooking);

export default router;
