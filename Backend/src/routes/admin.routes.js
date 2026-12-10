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
  createAdminPortfolioPhoto,
  createAdminProduct,
  createAdminService,
  deleteAdminPortfolioPhoto,
  listAdminPortfolio,
  listAdminPortfolioProfessionals,
  listAdminProducts,
  listAdminServices,
  patchAdminPortfolioPhoto,
  patchAdminProduct,
  patchAdminService,
} from "../controllers/admin-catalog.controller.js";
import {
  createAdminProfessional,
  listAdminProfessionals,
  patchAdminProfessional,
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
router.patch("/professionals/:id", patchAdminProfessional);
router.get("/services", listAdminServices);
router.post("/services", createAdminService);
router.patch("/services/:id", patchAdminService);
router.get("/products", listAdminProducts);
router.post("/products", createAdminProduct);
router.patch("/products/:id", patchAdminProduct);
router.get("/portfolio", listAdminPortfolio);
router.get("/portfolio-professionals", listAdminPortfolioProfessionals);
router.post("/portfolio", createAdminPortfolioPhoto);
router.patch("/portfolio/:id", patchAdminPortfolioPhoto);
router.delete("/portfolio/:id", deleteAdminPortfolioPhoto);

export default router;
