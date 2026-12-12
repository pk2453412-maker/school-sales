// Local development Postgres via embedded-postgres (no Docker required).
// Usage: node scripts/dev-postgres.mjs  — keeps running until Ctrl+C.
import EmbeddedPostgres from "embedded-postgres";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = Number(process.env.PG_PORT || 5433);

const pg = new EmbeddedPostgres({
  databaseDir: path.join(root, ".pgdata"),
  user: "postgres",
  password: "postgres",
  port,
  persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
});

await pg.initialise();
await pg.start();
console.log(`embedded-postgres listening on 127.0.0.1:${port}`);

const shutdown = async () => {
  try {
    await pg.stop();
  } finally {
    process.exit(0);
  }
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
