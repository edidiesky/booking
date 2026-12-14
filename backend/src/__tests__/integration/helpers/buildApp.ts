import express from "express";
import helmet from "helmet";
import cors from "cors";
import bookingRoutes from "../../../domains/booking/booking.routes";
import propertyRoutes from "../../../domains/property/property.routes";
import authRoutes from "../../../domains/auth/auth.routes";
import tenantRoutes from "../../../domains/tenant/tenant.routes";
import payoutRoutes from "../../../domains/payout/payout.routes";
import { tenantMiddleware } from "../../../middleware/contextMiddleware";
import { rlsMiddleware } from "../../../middleware/rlsMiddleware";
import { errorHandler } from "../../../middleware/error-handler";

export default function buildApp() {
  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: "1mb" }));

  app.use("/api/v1/bookings", bookingRoutes);
  app.use("/api/v1/properties", propertyRoutes);
  app.use("/api/v1/auth", authRoutes);
  app.use("/api/v1/tenants", tenantMiddleware, rlsMiddleware, tenantRoutes);
  app.use("/api/v1/payouts", tenantMiddleware, rlsMiddleware, payoutRoutes);

  app.use(errorHandler);
  return app;
}