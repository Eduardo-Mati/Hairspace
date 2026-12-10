import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import servicesRoutes from "./routes/services.routes.js";
import portfolioRoutes from "./routes/portfolio.routes.js";
import productsRoutes from "./routes/products.routes.js";
import bookingsRoutes from "./routes/bookings.routes.js";
import authRoutes from "./routes/auth.routes.js";
import barbershopsRoutes from "./routes/barbershops.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import professionalRoutes from "./routes/professional.routes.js";
import communicationRoutes from "./routes/communication.routes.js";
import generalManagerRoutes from "./routes/general-manager.routes.js";
import { errorHandler } from "./middlewares/errorHandler.middleware.js";

dotenv.config();

const app = express();

app.use(cors({ origin: process.env.CORS_ORIGIN || "http://localhost:5173" }));
app.use(express.json());

app.get("/health", (req, res) => res.json({ status: "ok" }));

app.use("/services", servicesRoutes);
app.use("/portfolio", portfolioRoutes);
app.use("/products", productsRoutes);
app.use("/bookings", bookingsRoutes);
app.use("/auth", authRoutes);
app.use("/barbershops", barbershopsRoutes);
app.use("/admin", adminRoutes);
app.use("/professional", professionalRoutes);
app.use("/communication", communicationRoutes);
app.use("/general-manager", generalManagerRoutes);

app.use(errorHandler);

export default app;
