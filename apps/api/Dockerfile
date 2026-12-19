# syntax=docker/dockerfile:1
# Build from the repository root:
#   docker build -f apps/api/Dockerfile -t fina-api --build-arg GIT_COMMIT=$(git rev-parse HEAD) .
# One image runs three commands:
#   node dist/server.js   (default) the HTTP API
#   node dist/worker.js   pg-boss worker
#   node dist/migrate.js  one-off migrations, as fina_owner
#   node dist/bootstrap-db.js  once per database: creates the two roles

ARG NODE_VERSION=22

FROM node:${NODE_VERSION}-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable
WORKDIR /repo

FROM base AS build
COPY . .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
RUN pnpm --filter @fina/api build
# Production dependencies of @fina/api only, without the workspace symlinks.
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm --filter @fina/api deploy --prod --legacy /out \
 && cp -r apps/api/dist /out/dist \
 && cp -r packages/db/migrations /out/migrations \
 && cp -r packages/db/sql /out/sql

FROM node:${NODE_VERSION}-bookworm-slim AS runtime
# RDS certificate authorities, so connections can use sslmode=verify-full.
ADD --chmod=644 https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem /etc/ssl/certs/rds-global-bundle.pem
ARG GIT_COMMIT=dev
ARG APP_VERSION=0.0.0
ENV NODE_ENV=production \
    GIT_COMMIT=${GIT_COMMIT} \
    APP_VERSION=${APP_VERSION} \
    MIGRATIONS_DIR=/app/migrations \
    ROLES_SQL=/app/sql/roles.sql \
    NODE_EXTRA_CA_CERTS=/etc/ssl/certs/rds-global-bundle.pem \
    PORT=3000
WORKDIR /app
COPY --from=build --chown=node:node /out/package.json ./package.json
COPY --from=build --chown=node:node /out/node_modules ./node_modules
COPY --from=build --chown=node:node /out/dist ./dist
COPY --from=build --chown=node:node /out/migrations ./migrations
COPY --from=build --chown=node:node /out/sql ./sql
USER node
EXPOSE 3000
CMD ["node", "--enable-source-maps", "dist/server.js"]
