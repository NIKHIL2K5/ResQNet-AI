FROM node:22-bookworm-slim AS builder
WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/shared-contracts/package.json packages/shared-contracts/package.json
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json

RUN npm ci --workspace=packages/shared-contracts --workspace=backend --include-workspace-root

COPY packages/shared-contracts packages/shared-contracts
COPY backend backend

RUN npm run build:contracts
WORKDIR /app/backend
RUN npx prisma generate
RUN npm run build
RUN npm prune --omit=dev --workspace=packages/shared-contracts --workspace=backend --include-workspace-root

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --chown=node:node --from=builder /app/node_modules ./node_modules
COPY --chown=node:node --from=builder /app/packages/shared-contracts/dist ./packages/shared-contracts/dist
COPY --chown=node:node --from=builder /app/packages/shared-contracts/package.json ./packages/shared-contracts/package.json
COPY --chown=node:node --from=builder /app/backend/dist ./backend/dist
COPY --chown=node:node --from=builder /app/backend/package.json ./backend/package.json

WORKDIR /app/backend
EXPOSE 4000
USER node
CMD ["node", "dist/server.js"]
