import {
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { resolve, join } from "node:path";
import { spawnSync } from "node:child_process";

function checkBinary(cmd) {
  const probe = spawnSync(cmd, ["--version"], {
    stdio: "pipe",
    encoding: "utf8",
  });
  return !probe.error && probe.status === 0;
}

export function pruneOldBackupDirs(
  backupRoot,
  retentionDays,
  nowMs = Date.now(),
) {
  if (!existsSync(backupRoot)) return 0;
  const maxAgeMs = Math.max(1, retentionDays) * 86_400_000;
  let pruned = 0;
  for (const entry of readdirSync(backupRoot)) {
    const fullPath = join(backupRoot, entry);
    const st = statSync(fullPath);
    if (!st.isDirectory()) continue;
    if (nowMs - st.mtimeMs > maxAgeMs) {
      rmSync(fullPath, { recursive: true, force: true });
      pruned += 1;
    }
  }
  return pruned;
}

function main() {
  const databaseUrl = process.env.DATABASE_URL;
  const backupRoot = resolve(process.env.BACKUP_DIR || "./backups");
  const retentionDays = Number(process.env.BACKUP_RETENTION_DAYS || 14);
  const privateDir = resolve(
    process.env.PRIVATE_STORAGE_DIR || "./storage/private",
  );
  const quotationDir = resolve(
    process.env.QUOTATION_STORAGE_DIR || "./storage/quotations",
  );
  const offsiteTarget = process.env.BACKUP_OFFSITE_TARGET || "";

  if (!databaseUrl) {
    console.error("ERROR: DATABASE_URL is required.");
    process.exit(1);
  }
  if (!checkBinary("pg_dump")) {
    console.error(
      "ERROR: pg_dump binary was not found in PATH. Run inside PostgreSQL/worker container or install postgresql-client.",
    );
    process.exit(1);
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const targetDir = join(backupRoot, stamp);
  mkdirSync(targetDir, { recursive: true });

  const dumpFile = join(targetDir, "postgres.dump");
  const pgRes = spawnSync(
    "pg_dump",
    [
      "--format=custom",
      "--no-owner",
      "--no-privileges",
      `--dbname=${databaseUrl}`,
      `--file=${dumpFile}`,
    ],
    { stdio: "inherit" },
  );
  if (pgRes.status !== 0) {
    console.error("ERROR: pg_dump failed.");
    process.exit(1);
  }

  const pathsToArchive = [privateDir, quotationDir].filter((p) =>
    existsSync(p),
  );
  if (pathsToArchive.length > 0 && checkBinary("tar")) {
    const tarFile = join(targetDir, "private-storage.tar.gz");
    const tarRes = spawnSync("tar", ["-czf", tarFile, ...pathsToArchive], {
      stdio: "inherit",
    });
    if (tarRes.status !== 0) {
      console.error("ERROR: Failed to archive private file storage.");
      process.exit(1);
    }
  }

  if (process.env.BACKUP_ENCRYPTION_PASSPHRASE) {
    if (!checkBinary("openssl")) {
      console.error(
        "ERROR: BACKUP_ENCRYPTION_PASSPHRASE is set but openssl is unavailable.",
      );
      process.exit(1);
    }
    const encOut = `${dumpFile}.enc`;
    const encRes = spawnSync(
      "openssl",
      [
        "enc",
        "-aes-256-cbc",
        "-salt",
        "-pbkdf2",
        "-pass",
        "env:BACKUP_ENCRYPTION_PASSPHRASE",
        "-in",
        dumpFile,
        "-out",
        encOut,
      ],
      { stdio: "inherit", env: process.env },
    );
    if (encRes.status !== 0) {
      console.error("ERROR: OpenSSL encryption failed.");
      process.exit(1);
    }
    rmSync(dumpFile, { force: true });
  }

  if (offsiteTarget) {
    if (!checkBinary("rclone")) {
      console.error(
        "ERROR: BACKUP_OFFSITE_TARGET is configured but rclone is missing.",
      );
      process.exit(1);
    }
    const syncRes = spawnSync(
      "rclone",
      ["copy", targetDir, `${offsiteTarget}/${stamp}`],
      { stdio: "inherit" },
    );
    if (syncRes.status !== 0) {
      console.error("ERROR: Off-server rclone sync failed.");
      process.exit(1);
    }
  } else {
    console.warn(
      "NOTICE: BACKUP_OFFSITE_TARGET is not configured. Off-server replication is required to protect against full VPS loss.",
    );
  }

  writeFileSync(
    join(targetDir, "manifest.json"),
    JSON.stringify(
      {
        createdAt: new Date().toISOString(),
        encrypted: Boolean(process.env.BACKUP_ENCRYPTION_PASSPHRASE),
        offsiteSynced: Boolean(offsiteTarget),
        retentionDays,
      },
      null,
      2,
    ),
  );

  const pruned = pruneOldBackupDirs(backupRoot, retentionDays);
  console.info(
    `Backup complete: ${targetDir} (pruned ${pruned} expired folders).`,
  );
}

if (
  import.meta.url === `file://${process.argv[1]}` ||
  process.argv[1]?.endsWith("backup-db.mjs")
) {
  main();
}
