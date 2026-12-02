# Single-container Cloud Run image (Hono + Bun API + built TanStack Router web app).
# Build from livingplus-app/:
#   docker build -t livingplus-app .
FROM oven/bun:1 AS builder
WORKDIR /app

COPY . .
RUN bun install --frozen-lockfile

ARG VITE_SERVER_URL=""
ENV VITE_SERVER_URL=${VITE_SERVER_URL}
ENV NODE_ENV=production

RUN cd apps/web && bun run build
RUN cd apps/server && bun run build

FROM oven/bun:1 AS runner
WORKDIR /app

ENV NODE_ENV=production \
    PORT=8080 \
    FRONTEND_DIST_DIR=/app/apps/web/dist

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/bun.lock ./bun.lock
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/apps/server ./apps/server
COPY --from=builder /app/apps/web/dist ./apps/web/dist
COPY --from=builder /app/packages ./packages

EXPOSE 8080

USER bun
CMD ["sh", "-c", "bun run --cwd packages/db db:migrate:deploy && bun run --cwd apps/server start"]
