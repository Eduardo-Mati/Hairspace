import { Router } from "express";
import {
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  listBookingMessages,
  postBookingMessage,
} from "../controllers/communication.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";

const router = Router();

router.get("/notifications", requireAuth, listNotifications);
router.patch("/notifications/read-all", requireAuth, markAllNotificationsRead);
router.patch("/notifications/:id/read", requireAuth, markNotificationRead);
router.get("/bookings/:bookingId/messages", requireAuth, listBookingMessages);
router.post("/bookings/:bookingId/messages", requireAuth, postBookingMessage);

export default router;
