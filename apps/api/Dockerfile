# ===== Build stage =====
FROM node:22-alpine AS builder
WORKDIR /app

# Native build deps for argon2 / tesseract / etc. + OpenSSL for Prisma engine
RUN apk add --no-cache python3 make g++ libc6-compat openssl openssl-dev ca-certificates

COPY package*.json ./
COPY prisma ./prisma
# `npm ci` when a lockfile is present (reproducible), else fall back to
# `npm install` so the first build works without a pre-generated lockfile.
RUN if [ -f package-lock.json ]; then \
        npm ci --no-audit --no-fund ; \
    else \
        npm install --no-audit --no-fund ; \
    fi

COPY tsconfig*.json ./
COPY src ./src
RUN npx prisma generate
RUN npm run build

# Prune dev deps so we can copy a smaller node_modules to the runtime stage.
RUN npm prune --omit=dev

# ===== Runtime stage =====
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

# argon2 + tesseract.js need libc6-compat; Prisma query engine needs libssl.so.3
RUN apk add --no-cache libc6-compat tini openssl ca-certificates

COPY --from=builder /app/package*.json ./
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist

EXPOSE 3000

# `tini` reaps zombies and forwards signals to Node, which BullMQ needs for
# graceful shutdown. The shim dispatches between API and worker on $WORKER.
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["sh", "-c", "if [ \"$WORKER\" = \"true\" ]; then node dist/worker.js; else node dist/server.js; fi"]
