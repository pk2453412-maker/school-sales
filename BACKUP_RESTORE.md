# Backup & Disaster Recovery Procedure

## 1. Backup Scope

A complete recoverable backup includes **both**:

1. **PostgreSQL database** (`pg_dump --format=custom --no-owner --no-privileges`)
2. **Private file storage & quotation PDFs** (`PRIVATE_STORAGE_DIR`, `storage/quotations`)

Without private storage backups, database records for uploaded payment receipts, brochures, and support attachments would point to missing files after disk loss.

---

## 2. CRITICAL Off-Server Storage Warning

> **Storing backups on the same VPS disk does NOT protect against complete VPS failure, disk corruption, accidental deletion, or ransomware.**
> Always configure off-server replication (`BACKUP_OFFSITE_TARGET` using `rclone`, object storage such as S3/Backblaze B2/Cloudflare R2, or a separate storage host) and enable backup encryption (`BACKUP_ENCRYPTION_PASSPHRASE`).

---

## 3. Running Automated Backups

### Linux VPS / Docker Production (`scripts/backup-db.sh` or `pnpm backup:db`)

Ensure `.env` defines:

- `DATABASE_URL`
- `BACKUP_DIR=/var/backups/arclivolabs-sales` (or Docker `/app/backups` volume)
- `BACKUP_RETENTION_DAYS=14` (adjust as needed, e.g., 30 or 90)
- `BACKUP_ENCRYPTION_PASSPHRASE=<strong-passphrase>` (recommended)
- `BACKUP_OFFSITE_TARGET=<rclone-remote:bucket/arclivo-sales>`

Run manually inside the `worker` container (which bundles `postgresql-client`):

```bash
docker compose --profile app exec -T worker pnpm backup:db
```

Or install a daily host cron at 02:00 IST/UTC:

```cron
0 2 * * * cd /opt/arclivolabs-sales && docker compose --profile app exec -T worker bash /app/scripts/backup-db.sh || logger -t arclivo-backup "ARCLIVO BACKUP FAILED"
```

---

## 4. Backup Failure Detection

- Both `scripts/backup-db.sh` (`set -euo pipefail`) and `scripts/backup-db.mjs` exit non-zero on missing `pg_dump`, database dump errors, compression errors, encryption errors, or failed `rclone` off-server upload.
- Wrap cron jobs with healthcheck ping / alert hooks (`|| curl ...` or mail/monitoring alert) so missed or failed backups notify the administrator promptly.

---

## 5. Documented Restoration Procedure (And Safe Isolated Restore Test)

### NEVER overwrite production to test a backup!

Always validate backups against a **separate, isolated disposable database**:

```bash
# Example using a temporary PostgreSQL database
createdb -h localhost -U postgres arclivo_restore_verify

# Optional decryption if encrypted:
openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_ENCRYPTION_PASSPHRASE \
  -in /app/backups/2026.../postgres.dump.enc -out /tmp/postgres.dump

# Run safe isolated verification script (aborts if target URL == DATABASE_URL)
node scripts/restore-test.mjs \
  --file=/tmp/postgres.dump \
  --test-database-url=postgresql://postgres:PASS@localhost:5432/arclivo_restore_verify

# Inspect row counts, then drop temporary DB
psql postgresql://postgres:PASS@localhost:5432/arclivo_restore_verify -c "SELECT count(*) FROM \"User\";"
dropdb -h localhost -U postgres arclivo_restore_verify
rm -f /tmp/postgres.dump
```

### Full Production Disaster Recovery (New VPS)

1. Provision fresh server, Docker, and clone repo + restore `.env` from your password manager/vault.
2. Start PostgreSQL (`docker compose up -d postgres`).
3. Pull verified dump + `private-storage.tar.gz` from off-server backup storage (decrypt if `.enc`).
4. Restore DB:
   `pg_restore --clean --if-exists --no-owner --no-privileges --dbname="$DATABASE_URL" postgres.dump`
5. Extract `private-storage.tar.gz` into the `private_storage` and `quotations_storage` Docker volumes.
6. Run `docker compose --profile migrate run --rm migrate` to verify schema alignment, then start `web` and `worker` and check `/api/health`.
