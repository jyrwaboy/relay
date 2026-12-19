# syntax=docker/dockerfile:1
FROM node:24-alpine AS base
RUN corepack enable && corepack prepare pnpm@10.26.0 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml ./
COPY prisma.config.ts ./
COPY src/shared/database/prisma ./src/shared/database/prisma
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY . .
RUN pnpm build

FROM base AS prod-deps
COPY package.json pnpm-lock.yaml ./
COPY prisma.config.ts ./
COPY src/shared/database/prisma ./src/shared/database/prisma
RUN pnpm install --prod --frozen-lockfile

FROM node:24-alpine AS runner
ENV NODE_ENV=production PORT=3000
WORKDIR /app
# Prisma's migration engine needs OpenSSL on Alpine.
RUN apk add --no-cache openssl \
    && addgroup -S nodejs && adduser -S nodejs -G nodejs
COPY --from=prod-deps --chown=nodejs:nodejs /app/node_modules ./node_modules
COPY --from=build --chown=nodejs:nodejs /app/dist ./dist
COPY --from=build --chown=nodejs:nodejs /app/package.json ./
COPY --from=build --chown=nodejs:nodejs /app/prisma.config.ts ./
COPY --from=build --chown=nodejs:nodejs /app/src/shared/database/prisma ./src/shared/database/prisma
USER nodejs
EXPOSE 3000
CMD ["sh", "-c", "./node_modules/.bin/prisma migrate deploy && node dist/server.js"]
