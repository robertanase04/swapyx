import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

// Share the web app's local env file so the URL lives in one place.
const envFile = "../../apps/web/.env.local";
if (existsSync(envFile)) process.loadEnvFile(envFile);

// Migrations need a direct connection; Neon's pooled one does not suit them.
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema/index.ts",
  out: "./migrations",
  dbCredentials: { url: url ?? "" },
  strict: true,
});
