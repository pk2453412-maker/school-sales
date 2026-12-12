FROM node:22-bookworm-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable
WORKDIR /app

FROM base AS deps
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM deps AS migrator
COPY prisma ./prisma
CMD ["pnpm", "exec", "prisma", "migrate", "deploy"]

FROM deps AS builder
COPY . .
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build"
ENV AUTH_SECRET="build-only-secret-that-is-never-used-at-runtime"
ENV APP_BASE_URL="https://build.invalid"
RUN pnpm db:generate
RUN pnpm build

FROM base AS worker
ENV NODE_ENV="production"
RUN groupadd --system --gid 1001 nodejs \
  && useradd --system --uid 1001 --gid nodejs nextjs
RUN apt-get update \
  && apt-get install -y --no-install-recommends libstdc++6 postgresql-client \
  && rm -rf /var/lib/apt/lists/*
COPY --from=builder --chown=nextjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nextjs:nodejs /app/package.json ./package.json
COPY --from=builder --chown=nextjs:nodejs /app/tsconfig.json ./tsconfig.json
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
COPY --from=builder --chown=nextjs:nodejs /app/src ./src
COPY --from=builder --chown=nextjs:nodejs /app/scripts ./scripts
RUN mkdir -p /app/storage/private/payment-evidence \
  /app/storage/private/resources \
  /app/storage/private/support-attachments \
  /app/storage/private/profile-images \
  /app/storage/private/commission-statements \
  /app/storage/quotations \
  /app/backups \
  && chown -R nextjs:nodejs /app/storage /app/backups
USER nextjs
CMD ["pnpm", "exec", "tsx", "src/worker/index.ts"]

FROM base AS runner
ENV NODE_ENV="production"
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
RUN groupadd --system --gid 1001 nodejs \
  && useradd --system --uid 1001 --gid nodejs nextjs
RUN apt-get update \
  && apt-get install -y --no-install-recommends libstdc++6 \
  && rm -rf /var/lib/apt/lists/*
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
RUN mkdir -p /app/storage/private/payment-evidence \
  /app/storage/private/resources \
  /app/storage/private/support-attachments \
  /app/storage/private/profile-images \
  /app/storage/private/commission-statements \
  /app/storage/quotations \
  && chown -R nextjs:nodejs /app/storage
USER nextjs
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "server.js"]
