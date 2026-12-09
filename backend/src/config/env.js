import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const databaseUrl = process.env.DATABASE_URL || "";
const isLocalDb =
  databaseUrl.includes("localhost") || databaseUrl.includes("127.0.0.1");

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT || 5000),
  corsOrigin: process.env.CORS_ORIGIN || "http://localhost:5173",
  databaseUrl,
  databaseSsl:
    process.env.DATABASE_SSL === "true" ||
    (!isLocalDb && process.env.DATABASE_SSL !== "false"),
  jwtAccessSecret:
    process.env.JWT_ACCESS_SECRET || "dev-access-secret-change-in-production",
  jwtRefreshSecret:
    process.env.JWT_REFRESH_SECRET || "dev-refresh-secret-change-in-production",
};