# VPS Production Deployment & Update Strategy (`sales.arclivolabs.com`)

This guide covers full production deployment on a Linux VPS (Ubuntu 24.04 LTS recommended) using Docker, Docker Compose, and a TLS-terminating reverse proxy (Caddy or Nginx).

> **Important:** Verify DNS, firewall rules, environment secrets, backups, and health endpoints against your actual VPS before directing live traffic to `sales.arclivolabs.com`.

---

## 1. Linux Server Preparation

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y git curl ca-certificates gnupg ufw openssl postgresql-client
```

Create a non-root deploy user if needed, and ensure the server time synchronization service (`systemd-timesyncd` or `chrony`) is active so UTC timestamps and cron jobs match accurate time.

---

## 2. Docker & Compose Installation

Install official Docker Engine + `docker compose` plugin (Debian/Ubuntu):

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"
newgrp docker
docker --version
docker compose version
```

---

## 3. Repository Cloning

```bash
sudo mkdir -p /opt/arclivolabs-sales
sudo chown "$USER":"$USER" /opt/arclivolabs-sales
git clone <YOUR_PRIVATE_REPO_URL> /opt/arclivolabs-sales
cd /opt/arclivolabs-sales
```

---

## 4. Environment Configuration & Secret Generation

```bash
cp .env.example .env
chmod 600 .env
```

Generate cryptographically strong secrets (NEVER commit `.env` or reuse sample secrets):

```bash
# AUTH_SECRET
openssl rand -base64 32

# ENCRYPTION_KEY (64 hex chars / 32 bytes for AES-256-GCM bank encryption)
openssl rand -hex 32

# Optional Web Push VAPID keys
pnpm dlx web-push generate-vapid-keys
```

Set in `/opt/arclivolabs-sales/.env`:

- `POSTGRES_PASSWORD=<strong-db-password>`
- `DATABASE_URL=postgresql://postgres:<strong-db-password>@postgres:5432/arclivo_sales`
- `AUTH_SECRET=<generated-base64>`
- `ENCRYPTION_KEY=<generated-hex>`
- `APP_BASE_URL=https://sales.arclivolabs.com`
- `BUSINESS_TIMEZONE=Asia/Kolkata`
- `ADMIN_EMAIL=<owner-admin-email>`
- `ADMIN_INITIAL_PASSWORD=<strong-min-12-char-password>`
- Optional `SMTP_*`, `VAPID_*`, `BACKUP_OFFSITE_TARGET`, `BACKUP_ENCRYPTION_PASSPHRASE`, `SCHOOL_ERP_API_*`

---

## 5. PostgreSQL Setup & Startup

Start PostgreSQL inside the isolated `arclivo_internal` Docker network (PostgreSQL port `5432` is NOT exposed publicly):

```bash
docker compose up -d postgres
docker compose ps
```

Wait until `postgres` reports `(healthy)`.

---

## 6. Database Migrations

Run non-destructive schema migrations:

```bash
docker compose --profile migrate run --rm migrate
```

Never run `prisma migrate reset` or `--force-reset` against production.

---

## 7. Initial Administrator Creation

Run idempotent seed inside the worker/migrator context (or build worker image first):

```bash
docker compose --profile app build
docker compose --profile app run --rm worker pnpm db:seed
```

This creates the initial administrator using `ADMIN_EMAIL` and `ADMIN_INITIAL_PASSWORD` plus default suggested commission rules (`30%`/`15%`/`5%`) and 10 training modules if none exist yet. Remove `ADMIN_INITIAL_PASSWORD` from `.env` or rotate the password immediately after your first login.

---

## 8. Application Startup (`web`) & 9. Worker Startup (`worker`)

```bash
docker compose --profile app up -d web worker
docker compose --profile app ps
```

Both `web` (on `127.0.0.1:3000`) and `worker` share persistent volumes (`private_storage`, `quotations_storage`, `postgres_data`, `backup_storage`) and restart automatically unless stopped.

---

## 10. Reverse Proxy Configuration (HTTPS Required)

Only expose `127.0.0.1:3000` locally and reverse-proxy via TLS from port `443`.

### Option A: Caddy (Recommended — Automatic Let's Encrypt HTTPS)

```caddyfile
sales.arclivolabs.com {
  encode zstd gzip
  reverse_proxy 127.0.0.1:3000
}
```

### Option B: Nginx + Certbot

```nginx
server {
    listen 80;
    server_name sales.arclivolabs.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name sales.arclivolabs.com;

    ssl_certificate /etc/letsencrypt/live/sales.arclivolabs.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/sales.arclivolabs.com/privkey.pem;

    client_max_body_size 15m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

---

## 11. Domain DNS & 12. HTTPS Certificate

1. Point an `A` record (`sales.arclivolabs.com`) to your VPS public IPv4 address (and optional `AAAA` record for IPv6).
2. With Caddy: start/reload Caddy (`sudo systemctl reload caddy`); TLS provisions automatically once DNS resolves.
3. With Nginx: run `sudo certbot --nginx -d sales.arclivolabs.com` and verify auto-renewal (`certbot renew --dry-run`).

---

## 13. Firewall Configuration (UFW)

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status
```

Confirm port `3000` and `5432` are **NOT** opened publicly.

---

## 14. Daily Automated Backup Configuration

Configure daily off-server replicated backups via host cron invoking the worker container or host script (see [BACKUP_RESTORE.md](BACKUP_RESTORE.md)):

```cron
0 2 * * * cd /opt/arclivolabs-sales && docker compose --profile app exec -T worker sh -c 'pg_dump --format=custom --no-owner --no-privileges --dbname="$DATABASE_URL" --file="/app/backups/daily-$(date -u +\%Y\%m\%d).dump"' >> /var/log/arclivo-backup.log 2>&1
```

Better yet, invoke `/opt/arclivolabs-sales/scripts/backup-db.sh` with off-server `rclone` sync configured (`BACKUP_OFFSITE_TARGET`).

---

## 15. Health Verification

```bash
# Public minimal liveness/readiness endpoint (via HTTPS reverse proxy)
curl -fsS https://sales.arclivolabs.com/api/health
# Expected JSON: {"status":"ok","database":"connected","worker":"healthy",...}

# Verify worker logs
docker compose --profile app logs --tail=50 worker
```

Detailed diagnostics (encryption/SMTP/VAPID/storage checks and failed job counts) are available exclusively to signed-in administrators at `/api/admin/health` and `/admin/automation`.

---

## Deployment Update & Rollback Strategy

### Safe Routine Updates

1. **Always take a backup first** (especially before any migration):
   ```bash
   cd /opt/arclivolabs-sales
   docker compose --profile app exec -T worker bash /app/scripts/backup-db.sh
   ```
2. Pull verified release commit:
   ```bash
   git fetch origin && git checkout <release-tag-or-commit>
   ```
3. Rebuild images (`migrator`, `web`, `worker`):
   ```bash
   docker compose --profile migrate build
   docker compose --profile app build
   ```
4. Apply additive migrations cleanly:
   ```bash
   docker compose --profile migrate run --rm migrate
   ```
5. Restart `web` and `worker`:
   ```bash
   docker compose --profile app up -d web worker
   ```
6. Check `curl -fsS https://sales.arclivolabs.com/api/health` and review `/admin/automation` and `/admin/dashboard`.

### Maintenance Mode for Risky Changes

If applying major schema migrations or maintenance: temporarily point Nginx/Caddy to a 503 maintenance response, stop `worker` (`docker compose --profile app stop worker`) so no jobs mutate tables mid-migration, run backup + migration, verify, start `worker` + `web`, then restore proxy routing.

### Rollback Procedure & Limitations

- **Application-only rollback (no incompatible DB drop/alter):**
  ```bash
  git checkout <previous-tag>
  docker compose --profile app build && docker compose --profile app up -d web worker
  ```
- **Incompatible database migration rollback:** Prisma `migrate deploy` is forward-only. **Never** run destructive `migrate reset`. To roll back a breaking schema change, restore the pre-update `postgres.dump` created before the deployment (`pg_restore --clean --if-exists`), redeploy the previous git tag, and restart services. Note that transactions created _after_ the backup snapshot would be lost if a full DB restore is required — plan all schema migrations to be backward-compatible and additive whenever possible.
