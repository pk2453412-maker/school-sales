#!/usr/bin/env bash
set -euo pipefail

# Daily PostgreSQL + Private Storage Backup Script (Linux / Docker VPS)
# Requires: pg_dump, tar, gzip (optional: openssl for AES-256 encryption, rclone/rsync for off-server sync)

BACKUP_ROOT="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
STORAGE_DIR="${PRIVATE_STORAGE_DIR:-./storage/private}"
QUOTATION_DIR="${QUOTATION_STORAGE_DIR:-./storage/quotations}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
TARGET_DIR="${BACKUP_ROOT}/${TIMESTAMP}"

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: DATABASE_URL is required." >&2
  exit 1
fi

mkdir -p "${TARGET_DIR}"

echo "[backup] Dumping PostgreSQL database..."
pg_dump --format=custom --no-owner --no-privileges --dbname="${DATABASE_URL}" --file="${TARGET_DIR}/postgres.dump"

echo "[backup] Archiving private file storage..."
ARCHIVE_PATHS=()
[[ -d "${STORAGE_DIR}" ]] && ARCHIVE_PATHS+=("${STORAGE_DIR}")
[[ -d "${QUOTATION_DIR}" ]] && ARCHIVE_PATHS+=("${QUOTATION_DIR}")

if [[ ${#ARCHIVE_PATHS[@]} -gt 0 ]]; then
  tar -czf "${TARGET_DIR}/private-storage.tar.gz" "${ARCHIVE_PATHS[@]}"
fi

if [[ -n "${BACKUP_ENCRYPTION_PASSPHRASE:-}" ]]; then
  echo "[backup] Encrypting artifacts with AES-256-CBC (PBKDF2)..."
  openssl enc -aes-256-cbc -salt -pbkdf2 -pass env:BACKUP_ENCRYPTION_PASSPHRASE \
    -in "${TARGET_DIR}/postgres.dump" -out "${TARGET_DIR}/postgres.dump.enc"
  rm -f "${TARGET_DIR}/postgres.dump"
  if [[ -f "${TARGET_DIR}/private-storage.tar.gz" ]]; then
    openssl enc -aes-256-cbc -salt -pbkdf2 -pass env:BACKUP_ENCRYPTION_PASSPHRASE \
      -in "${TARGET_DIR}/private-storage.tar.gz" -out "${TARGET_DIR}/private-storage.tar.gz.enc"
    rm -f "${TARGET_DIR}/private-storage.tar.gz"
  fi
fi

if [[ -n "${BACKUP_OFFSITE_TARGET:-}" ]]; then
  if command -v rclone >/dev/null 2>&1; then
    echo "[backup] Syncing to off-server destination..."
    rclone copy "${TARGET_DIR}" "${BACKUP_OFFSITE_TARGET}/${TIMESTAMP}"
  else
    echo "WARNING: BACKUP_OFFSITE_TARGET is set but rclone is not installed." >&2
    exit 1
  fi
else
  echo "NOTICE: BACKUP_OFFSITE_TARGET is unset. Local VPS backups alone do not protect against complete server loss." >&2
fi

echo "[backup] Pruning backups older than ${RETENTION_DAYS} days..."
find "${BACKUP_ROOT}" -mindepth 1 -maxdepth 1 -type d -mtime "+${RETENTION_DAYS}" -exec rm -rf {} +

echo "[backup] Completed successfully at ${TARGET_DIR}."
