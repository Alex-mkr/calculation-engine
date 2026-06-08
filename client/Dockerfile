# syntax=docker/dockerfile:1.7

# ─── Base ───────────────────────────────────────────────────────────────────
FROM node:22-alpine AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# ─── Deps (cached) ──────────────────────────────────────────────────────────
FROM base AS deps
COPY package.json package-lock.json* ./
RUN npm ci

# ─── Dev (hot reload, source mounted in compose) ────────────────────────────
FROM base AS dev
COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json* ./
EXPOSE 3000
CMD ["npm", "run", "dev"]

# ─── Build (prod) ───────────────────────────────────────────────────────────
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NODE_ENV=production
RUN npm run build

# ─── Prod runtime ───────────────────────────────────────────────────────────
# Note: if you enable `output: 'standalone'` in next.config.ts you can switch this
# stage to copy only the standalone bundle. For now we ship the full build output.
FROM node:22-alpine AS prod
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000

RUN addgroup -g 1001 -S nodejs && adduser -S nextjs -u 1001
COPY --from=builder --chown=nextjs:nodejs /app/.next ./.next
COPY --from=builder --chown=nextjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/package.json ./package.json
COPY --from=builder --chown=nextjs:nodejs /app/next.config.ts ./next.config.ts

USER nextjs
EXPOSE 3000
CMD ["npm", "run", "start"]
