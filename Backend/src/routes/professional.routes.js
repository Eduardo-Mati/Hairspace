import { Router } from 'express';
import {
  getProfessionalEarnings,
  listProfessionalBookings,
  patchProfessionalBooking,
} from '../controllers/professionals.controller.js';
import { requireAuth, requireRole } from '../middlewares/auth.middleware.js';

const router = Router();

router.use(requireAuth, requireRole('professional'));
router.get('/bookings', listProfessionalBookings);
router.get('/earnings', getProfessionalEarnings);
router.patch('/bookings/:id', patchProfessionalBooking);

export default router;
