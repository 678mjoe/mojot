FROM oven/bun:1-alpine AS builder
WORKDIR /app

COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile || bun install

COPY . .
ENV BUILD_TARGET=local
RUN bun run build:local

FROM oven/bun:1-alpine AS runner
WORKDIR /app

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/build ./build
COPY --from=builder /app/drizzle ./drizzle
COPY --from=builder /app/scripts ./scripts
COPY --from=builder /app/src/lib/server/db ./src/lib/server/db

ENV NODE_ENV=production
ENV DATABASE_PATH=/app/data/local.db
ENV PORT=3000

RUN mkdir -p /app/data
EXPOSE 3000

CMD ["sh", "-c", "bun run db:migrate && bun ./build/index.js"]
