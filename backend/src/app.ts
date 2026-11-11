import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./config/env.js";
import { errorHandler } from "./middlewares/error-handler.js";
import { notFoundHandler } from "./middlewares/not-found.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { roomTypeRouter } from "./modules/room-types/room-type.routes.js";
import { roomRouter } from "./modules/rooms/room.routes.js";
import { apiRouter } from "./routes/index.js";

const app = express();

app.disable("x-powered-by");
app.use(helmet());
app.use(
  cors({
    origin: env.corsOrigins,
    credentials: true,
  }),
);
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

if (env.NODE_ENV !== "test") {
  app.use(morgan(env.NODE_ENV === "production" ? "combined" : "dev"));
}

app.get("/", (_req, res) => {
  res.json({
    success: true,
    message: "Pohon Inn Hotel Management API",
    data: {
      version: "v1",
      health: "/api/v1/health",
      databaseHealth: "/api/v1/health/database",
      auth: "/api/auth",
      login: "/api/auth/login",
      profile: "/api/auth/me",
      rooms: "/api/rooms",
      roomTypes: "/api/room-types",
    },
  });
});

// Endpoint autentikasi tersedia pada path yang diminta (/api/auth) dan
// tetap konsisten dengan versi API lain (/api/v1/auth).
app.use("/api/auth", authRouter);
app.use("/api/rooms", roomRouter);
app.use("/api/room-types", roomTypeRouter);
app.use("/api/v1", apiRouter);
app.use(notFoundHandler);
app.use(errorHandler);

export { app };
