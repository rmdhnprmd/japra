# =============================================================================
# JapraERP Frontend Dockerfile — @japra/web-erp (L2-OPS-01)
# Next.js Standalone Non-Root Multi-Stage Build (serves app, admin, & public)
# =============================================================================

FROM node:24-alpine AS base
RUN corepack enable && corepack prepare pnpm@10.12.1 --activate
ENV PNPM_HOME=/pnpm
ENV PATH="${PNPM_HOME}:${PATH}"
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
WORKDIR /app

COPY frontend/package.json frontend/pnpm-lock.yaml frontend/pnpm-workspace.yaml frontend/turbo.json ./
COPY frontend/apps/web-erp/package.json ./apps/web-erp/package.json
COPY frontend/apps/web-pos/package.json ./apps/web-pos/package.json
COPY frontend/packages/api-contract/package.json ./packages/api-contract/package.json
COPY frontend/packages/i18n/package.json ./packages/i18n/package.json
COPY frontend/packages/shared/package.json ./packages/shared/package.json
COPY frontend/packages/ui/package.json ./packages/ui/package.json

RUN pnpm install --frozen-lockfile

FROM base AS builder
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/web-erp/node_modules ./apps/web-erp/node_modules
COPY --from=deps /app/packages ./packages
COPY frontend/ ./

ARG NEXT_PUBLIC_API_URL=""
ARG NEXT_PUBLIC_API_PROXY="false"
ARG NEXT_PUBLIC_SITE_URL="https://japra.com"
ARG NEXT_PUBLIC_REVERB_APP_KEY=""
ARG NEXT_PUBLIC_REVERB_HOST="ws.japra.com"
ARG NEXT_PUBLIC_REVERB_PORT="443"
ARG NEXT_PUBLIC_REVERB_SCHEME="https"
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY=""
ARG NEXT_PUBLIC_SENTRY_DSN=""
ARG NEXT_PUBLIC_SENTRY_ENVIRONMENT="production"
ARG NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE="0.1"
ARG NEXT_PUBLIC_SENTRY_RELEASE=""

ENV NODE_ENV=production \
    NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL} \
    NEXT_PUBLIC_API_PROXY=${NEXT_PUBLIC_API_PROXY} \
    NEXT_PUBLIC_SITE_URL=${NEXT_PUBLIC_SITE_URL} \
    NEXT_PUBLIC_REVERB_APP_KEY=${NEXT_PUBLIC_REVERB_APP_KEY} \
    NEXT_PUBLIC_REVERB_HOST=${NEXT_PUBLIC_REVERB_HOST} \
    NEXT_PUBLIC_REVERB_PORT=${NEXT_PUBLIC_REVERB_PORT} \
    NEXT_PUBLIC_REVERB_SCHEME=${NEXT_PUBLIC_REVERB_SCHEME} \
    NEXT_PUBLIC_TURNSTILE_SITE_KEY=${NEXT_PUBLIC_TURNSTILE_SITE_KEY} \
    NEXT_PUBLIC_SENTRY_DSN=${NEXT_PUBLIC_SENTRY_DSN} \
    NEXT_PUBLIC_SENTRY_ENVIRONMENT=${NEXT_PUBLIC_SENTRY_ENVIRONMENT} \
    NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE=${NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE} \
    NEXT_PUBLIC_SENTRY_RELEASE=${NEXT_PUBLIC_SENTRY_RELEASE}

RUN pnpm --filter @japra/web-erp build

FROM node:24-alpine AS runner
WORKDIR /app

RUN addgroup -g 10001 -S nextjs \
    && adduser -S -D -H -u 10001 -G nextjs nextjs

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

COPY --from=builder --chown=nextjs:nextjs /app/apps/web-erp/.next/standalone ./
COPY --from=builder --chown=nextjs:nextjs /app/apps/web-erp/.next/static ./apps/web-erp/.next/static
COPY --from=builder --chown=nextjs:nextjs /app/apps/web-erp/public ./apps/web-erp/public

USER nextjs

EXPOSE 3000

STOPSIGNAL SIGTERM

CMD ["node", "apps/web-erp/server.js"]
