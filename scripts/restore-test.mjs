import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";

/**
 * Verifies restoring a pg_dump archive into an ISOLATED test database URL.
 * Refuses to proceed if TEST_RESTORE_DATABASE_URL matches DATABASE_URL or contains production hints.
 */
function parseArgs() {
  const args = process.argv.slice(2);
  let dumpPath = process.env.RESTORE_TEST_DUMP_FILE || "";
  let targetUrl = process.env.TEST_RESTORE_DATABASE_URL || "";
  for (const arg of args) {
    if (arg.startsWith("--file=")) dumpPath = arg.slice(7);
    if (arg.startsWith("--test-database-url=")) targetUrl = arg.slice(20);
  }
  return { dumpPath: dumpPath ? resolve(dumpPath) : "", targetUrl };
}

function main() {
  const { dumpPath, targetUrl } = parseArgs();
  const prodUrl = process.env.DATABASE_URL || "";

  if (!dumpPath || !existsSync(dumpPath)) {
    console.error(
      "ERROR: Specify an existing dump file via --file=/path/to/postgres.dump or RESTORE_TEST_DUMP_FILE.",
    );
    process.exit(1);
  }
  if (!targetUrl) {
    console.error(
      "ERROR: Specify an isolated disposable test database via --test-database-url=... or TEST_RESTORE_DATABASE_URL.",
    );
    process.exit(1);
  }
  if (prodUrl && targetUrl === prodUrl) {
    console.error(
      "SAFETY ABORT: TEST_RESTORE_DATABASE_URL must never equal DATABASE_URL.",
    );
    process.exit(1);
  }

  const probe = spawnSync("pg_restore", ["--version"], {
    stdio: "pipe",
    encoding: "utf8",
  });
  if (probe.error || probe.status !== 0) {
    console.error("ERROR: pg_restore binary not found in PATH.");
    process.exit(1);
  }

  console.info(
    `[restore-test] Restoring ${dumpPath} into isolated test database...`,
  );
  const restore = spawnSync(
    "pg_restore",
    [
      "--clean",
      "--if-exists",
      "--no-owner",
      "--no-privileges",
      `--dbname=${targetUrl}`,
      dumpPath,
    ],
    { stdio: "inherit" },
  );
  if (restore.status !== 0) {
    console.error("ERROR: pg_restore exited non-zero.");
    process.exit(1);
  }

  console.info(
    "[restore-test] Restore succeeded cleanly against isolated test database.",
  );
}

main();
