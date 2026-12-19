import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export type Database = NodePgDatabase<typeof schema>;

// Kept on globalThis so hot reload in development reuses one pool.
const globalForDb = globalThis as typeof globalThis & { swapyxDb?: Database };

/**
 * Connects on first use, so builds do not need a database.
 * In production DATABASE_URL must be Neon's pooled connection string: each
 * serverless instance keeps a few connections and Neon's pooler shares them.
 */
export function getDb(): Database {
  if (globalForDb.swapyxDb) return globalForDb.swapyxDb;

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set. See apps/web/.env.example.");
  }

  const pool = new Pool({
    connectionString,
    max: 5,
    idleTimeoutMillis: 5_000,
    connectionTimeoutMillis: 10_000,
  });
  // Without a listener, a dropped idle connection would crash the process.
  pool.on("error", (error) => {
    console.error(
      JSON.stringify({ event: "db.pool_error", message: error.message }),
    );
  });

  globalForDb.swapyxDb = drizzle(pool, { schema });
  return globalForDb.swapyxDb;
}
