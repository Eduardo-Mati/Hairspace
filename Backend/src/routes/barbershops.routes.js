import { Router } from "express";
import {
  getBarbershop,
  listBarbershops,
} from "../controllers/barbershops.controller.js";
import { listBarbershopProfessionals } from "../controllers/professionals.controller.js";

const router = Router();

router.get("/", listBarbershops);
router.get("/:id/professionals", listBarbershopProfessionals);
router.get("/:id", getBarbershop);

export default router;
