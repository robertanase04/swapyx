// A local Postgres for development, in a folder (no Docker, no install):
// PGlite (Postgres compiled to WebAssembly) served on port 5433 with the
// extensions the migrations need. Start it with `pnpm db:local`.
import { mkdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { unaccent } from "@electric-sql/pglite/contrib/unaccent";
import { postgis } from "@electric-sql/pglite-postgis";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const dataDir =
  process.env.PGLITE_DATA_DIR ??
  path.resolve(import.meta.dirname, "../../../.data/postgres");
const port = Number(process.env.PORT ?? 5433);
mkdirSync(dataDir, { recursive: true });

const db = await PGlite.create(dataDir, {
  extensions: { btree_gist, pg_trgm, unaccent, postgis },
});
const server = new PGLiteSocketServer({
  db,
  port,
  host: "127.0.0.1",
  maxConnections: 10,
});
await server.start();
console.log(
  `Local Postgres ready: postgresql://postgres:postgres@127.0.0.1:${port}/postgres`,
);
console.log(`Data in ${dataDir}. Stop with Ctrl+C.`);

const stop = async () => {
  await server.stop();
  await db.close();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
