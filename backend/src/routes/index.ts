import { Router } from "express";
import { env } from "../config/env.js";
import { authRouter } from "../modules/auth/auth.routes.js";
import { bakeryActivityLogRouter } from "../modules/bakery-activity-logs/bakery-activity-log.routes.js";
import { bakeryReportsRouter } from "../modules/bakery-reports/bakery-reports.routes.js";
import { categoryRouter } from "../modules/categories/category.routes.js";
import { healthRouter } from "../modules/health/health.routes.js";
import { inventoryRouter } from "../modules/inventory/inventory.routes.js";
import { productRouter } from "../modules/products/product.routes.js";
import { productionRouter } from "../modules/productions/production.routes.js";
import { purchaseRouter } from "../modules/purchases/purchase.routes.js";
import { recipeRouter } from "../modules/recipes/recipe.routes.js";
import { saleRouter } from "../modules/sales/sale.routes.js";
import { storeSettingRouter } from "../modules/store-settings/store-setting.routes.js";
import { supplierRouter } from "../modules/suppliers/supplier.routes.js";
import { userRouter } from "../modules/users/user.routes.js";

export const apiRouter = Router();

apiRouter.use("/health", healthRouter);
apiRouter.use("/auth", authRouter);
apiRouter.use("/users", userRouter);
apiRouter.use("/categories", categoryRouter);
apiRouter.use("/products", productRouter);
apiRouter.use("/suppliers", supplierRouter);
apiRouter.use("/purchases", purchaseRouter);
apiRouter.use("/recipes", recipeRouter);
apiRouter.use("/productions", productionRouter);
apiRouter.use("/inventory", inventoryRouter);
apiRouter.use("/sales", saleRouter);
apiRouter.use("/store-settings", storeSettingRouter);
apiRouter.use("/bakery-reports", bakeryReportsRouter);
apiRouter.use("/bakery-activity-logs", bakeryActivityLogRouter);

// Route legacy Hotel dinonaktifkan secara default pada runtime GANZU BAKERY
// dan hanya di-import secara dinamis jika ENABLE_LEGACY_HOTEL_ROUTES=true.
if (env.enableLegacyHotelRoutes) {
  const [
    { adminRouter },
    { dashboardRouter },
    { activityLogRouter },
    { reportsRouter },
    { reservationRouter },
    { paymentRouter },
    { invoiceRouter },
    { checkInRouter, checkOutRouter },
    { roomRouter },
    { roomTypeRouter },
    { guestRouter },
  ] = await Promise.all([
    import("../modules/admin/admin.routes.js"),
    import("../modules/dashboard/dashboard.routes.js"),
    import("../modules/activity-logs/activity-log.routes.js"),
    import("../modules/reports/reports.routes.js"),
    import("../modules/reservations/reservation.routes.js"),
    import("../modules/payments/payment.routes.js"),
    import("../modules/invoices/invoice.routes.js"),
    import("../modules/check-in-out/check-in-out.routes.js"),
    import("../modules/rooms/room.routes.js"),
    import("../modules/room-types/room-type.routes.js"),
    import("../modules/guests/guest.routes.js"),
  ]);

  apiRouter.use("/admin", adminRouter);
  apiRouter.use("/dashboard", dashboardRouter);
  apiRouter.use("/activity-logs", activityLogRouter);
  apiRouter.use("/reports", reportsRouter);
  apiRouter.use("/reservations", reservationRouter);
  apiRouter.use("/payments", paymentRouter);
  apiRouter.use("/invoices", invoiceRouter);
  apiRouter.use("/check-in", checkInRouter);
  apiRouter.use("/check-out", checkOutRouter);
  apiRouter.use("/rooms", roomRouter);
  apiRouter.use("/room-types", roomTypeRouter);
  apiRouter.use("/guests", guestRouter);
}
