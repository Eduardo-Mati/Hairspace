import { Router } from "express";
import { login, registerClient } from "../controllers/auth.controller.js";

const router = Router();

router.post("/register", registerClient);
router.post("/login", login);

export default router;
