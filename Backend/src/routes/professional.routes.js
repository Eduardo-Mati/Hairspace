import { Router } from 'express';
import {
  getProfessionalEarnings,
  listProfessionalBookings,
  listProfessionalUnavailability,
  createProfessionalUnavailability,
  deleteProfessionalUnavailability,
  patchProfessionalBooking,
} from '../controllers/professionals.controller.js';
import { requireAuth, requireRole } from '../middlewares/auth.middleware.js';

const router = Router();

router.use(requireAuth, requireRole('professional'));
router.get('/bookings', listProfessionalBookings);
router.get('/earnings', getProfessionalEarnings);
router.patch('/bookings/:id', patchProfessionalBooking);
router.get('/unavailability', listProfessionalUnavailability);
router.post('/unavailability', createProfessionalUnavailability);
router.delete('/unavailability/:id', deleteProfessionalUnavailability);

export default router;
