import express from "express";
import morgan from "morgan";
import cors from "cors";
import helmet from "helmet";
import { envVars } from "../config/index.js";
import { authenticateDB } from "./db/index.js";
import { errorResponse, wrongRouteResponse, redisService, rateLimiter } from "./common/index.js";
import { userRouter, messageRouter } from "./modules/index.js";

export default async function bootstrap() {
  const app = express();

  //DB connection
  await authenticateDB();

  //Redis connection
  await redisService.connect();

  //middleWares
  app.use(helmet());
  app.use(cors({
    origin: envVars.allowedOrigins,
    credentials: true
  }));
  app.use(rateLimiter(100, 60));
  if (process.env.NODE_ENV === "development") app.use(morgan("combined"));
  app.use(express.json());
  app.use("/uploads", express.static("uploads"));

  //route handling
  app.use("/user", userRouter);
  app.use("/message", messageRouter);

  //route handling error
  app.use("{/*dummy}", (req, res) => {
    wrongRouteResponse(res);
  });

  //error handling
  app.use((err, req, res, next) => {
    errorResponse({ error: err, res });
  });

  //create server
  app.listen(envVars.port, envVars.localHost, (error) => {
    if (error) return console.log("Server error ❌: ", error.message);
    console.log("Server running successfully on port 3000 🚀");
  });
}
