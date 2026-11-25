import path from "node:path";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./config/env.js";
import { errorHandler } from "./middlewares/error-handler.js";
import { notFoundHandler } from "./middlewares/not-found.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { bakeryActivityLogRouter } from "./modules/bakery-activity-logs/bakery-activity-log.routes.js";
import { bakeryReportsRouter } from "./modules/bakery-reports/bakery-reports.routes.js";
import { categoryRouter } from "./modules/categories/category.routes.js";
import { healthRouter } from "./modules/health/health.routes.js";
import { inventoryRouter } from "./modules/inventory/inventory.routes.js";
import { productRouter } from "./modules/products/product.routes.js";
import { productionRouter } from "./modules/productions/production.routes.js";
import { purchaseRouter } from "./modules/purchases/purchase.routes.js";
import { recipeRouter } from "./modules/recipes/recipe.routes.js";
import { saleRouter } from "./modules/sales/sale.routes.js";
import { storeSettingRouter } from "./modules/store-settings/store-setting.routes.js";
import { supplierRouter } from "./modules/suppliers/supplier.routes.js";
import { userRouter } from "./modules/users/user.routes.js";
import { apiRouter } from "./routes/index.js";

const app = express();

app.disable("x-powered-by");
// Konfigurasi trust proxy berdasarkan jumlah hop reverse proxy eksplisit (default 0).
// Jangan pernah gunakan boolean `true` agar header X-Forwarded-For tidak dapat di-spoof.
app.set("trust proxy", env.TRUST_PROXY_HOPS);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  }),
);

const allowedCorsOrigins = new Set(env.corsOrigins);
app.use(
  cors({
    origin(origin, callback) {
      // Request tanpa header Origin (health check server-to-server, curl, CLI) diizinkan.
      if (!origin) {
        callback(null, true);
        return;
      }

      if (allowedCorsOrigins.has(origin)) {
        callback(null, true);
        return;
      }

      callback(null, false);
    },
    credentials: true,
  }),
);
app.use(express.json({ limit: "4mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(
  "/uploads",
  express.static(path.resolve(process.cwd(), "uploads"), {
    maxAge: "7d",
    fallthrough: true,
  }),
);

if (env.NODE_ENV !== "test") {
  app.use(morgan(env.NODE_ENV === "production" ? "combined" : "dev"));
}

app.get("/", (_req, res) => {
  res.json({
    success: true,
    message: "GANZU BAKERY POS API",
    data: {
      store: "GANZU BAKERY",
      version: "v1",
      health: "/api/health",
      databaseHealth: "/api/v1/health/database",
      auth: "/api/auth",
      login: "/api/auth/login",
      profile: "/api/auth/me",
      users: "/api/users",
      categories: "/api/categories",
      products: "/api/products",
      suppliers: "/api/suppliers",
      purchases: "/api/purchases",
      recipes: "/api/recipes",
      productions: "/api/productions",
      inventory: "/api/inventory",
      sales: "/api/sales",
      storeSettings: "/api/store-settings",
      bakeryReports: "/api/bakery-reports",
      bakeryActivityLogs: "/api/bakery-activity-logs",
      ...(env.enableLegacyHotelRoutes
        ? {
            dashboard: "/api/dashboard",
            activityLogs: "/api/activity-logs",
            reports: "/api/reports",
          }
        : {}),
    },
  });
});

// Endpoint GANZU BAKERY POS tersedia di /api/* dan /api/v1/*.
app.use("/api/health", healthRouter);
app.use("/api/auth", authRouter);
app.use("/api/users", userRouter);
app.use("/api/categories", categoryRouter);
app.use("/api/products", productRouter);
app.use("/api/suppliers", supplierRouter);
app.use("/api/purchases", purchaseRouter);
app.use("/api/recipes", recipeRouter);
app.use("/api/productions", productionRouter);
app.use("/api/inventory", inventoryRouter);
app.use("/api/sales", saleRouter);
app.use("/api/store-settings", storeSettingRouter);
app.use("/api/bakery-reports", bakeryReportsRouter);
app.use("/api/bakery-activity-logs", bakeryActivityLogRouter);

// Route legacy Hotel dinonaktifkan secara default pada runtime GANZU BAKERY (ENABLE_LEGACY_HOTEL_ROUTES=false)
// dan hanya di-import secara dinamis jika diaktifkan eksplisit, agar modul Hotel maupun pool
// koneksi DATABASE_URL (Hotel) tidak pernah dimuat pada runtime GANZU BAKERY.
if (env.enableLegacyHotelRoutes) {
  const [
    { roomRouter },
    { roomTypeRouter },
    { guestRouter },
    { reservationRouter },
    { paymentRouter },
    { invoiceRouter },
    { checkInRouter, checkOutRouter },
    { dashboardRouter },
    { activityLogRouter },
    { reportsRouter },
  ] = await Promise.all([
    import("./modules/rooms/room.routes.js"),
    import("./modules/room-types/room-type.routes.js"),
    import("./modules/guests/guest.routes.js"),
    import("./modules/reservations/reservation.routes.js"),
    import("./modules/payments/payment.routes.js"),
    import("./modules/invoices/invoice.routes.js"),
    import("./modules/check-in-out/check-in-out.routes.js"),
    import("./modules/dashboard/dashboard.routes.js"),
    import("./modules/activity-logs/activity-log.routes.js"),
    import("./modules/reports/reports.routes.js"),
  ]);

  app.use("/api/rooms", roomRouter);
  app.use("/api/room-types", roomTypeRouter);
  app.use("/api/guests", guestRouter);
  app.use("/api/reservations", reservationRouter);
  app.use("/api/payments", paymentRouter);
  app.use("/api/invoices", invoiceRouter);
  app.use("/api/check-in", checkInRouter);
  app.use("/api/check-out", checkOutRouter);
  app.use("/api/dashboard", dashboardRouter);
  app.use("/api/activity-logs", activityLogRouter);
  app.use("/api/reports", reportsRouter);
}

app.use("/api/v1", apiRouter);
app.use(notFoundHandler);
app.use(errorHandler);

export { app };
