FROM node:22-bookworm-slim AS deps
ENV CHECKPOINT_DISABLE=1

WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci --no-fund --no-audit

FROM node:22-bookworm-slim AS builder
ENV CHECKPOINT_DISABLE=1
ENV NEXT_TELEMETRY_DISABLED=1
ARG NEXT_PUBLIC_SELF_HOSTED_TILES=false
ARG NEXT_PUBLIC_NEARBY_METERS=45
ARG NEXT_PUBLIC_NEARBY_DAYS=90

WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY --from=deps /app/node_modules ./node_modules
COPY . .

RUN npm run prisma:generate
RUN npm run build
RUN npm prune --omit=dev --ignore-scripts --no-audit --no-fund \
  && node -e "require.resolve('prisma'); require('@prisma/client')" \
  && rm -rf .next/cache

FROM node:22-bookworm-slim AS runner
ENV CHECKPOINT_DISABLE=1
ENV NPM_CONFIG_UPDATE_NOTIFIER=false

WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/package-lock.json ./package-lock.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/scripts ./scripts
COPY --from=builder /app/src/lib/*.mjs ./src/lib/
COPY --from=builder /app/next.config.mjs ./next.config.mjs
COPY --from=builder /app/jsconfig.json ./jsconfig.json

EXPOSE 3000

USER node
CMD ["npm","start"]
