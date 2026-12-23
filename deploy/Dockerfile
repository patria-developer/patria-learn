# The app image: the site, plus ops.mjs, which the release command uses to migrate and check.
FROM node:24.24.0-alpine AS build
COPY --from=oven/bun:1.4.3-alpine /usr/local/bin/bun /usr/local/bin/bun
RUN ln -s bun /usr/local/bin/bunx
WORKDIR /repo
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json bun.lock ./
COPY packages/platform-kit/package.json packages/platform-kit/
COPY packages/web/package.json packages/web/
RUN --mount=type=cache,target=/root/.bun/install/cache bun install --frozen-lockfile --ignore-scripts
COPY packages packages
RUN bun run --cwd packages/web build

FROM node:24.24.0-alpine
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build /repo/packages/web/.next/standalone ./
COPY --from=build /repo/packages/web/.next/static packages/web/.next/static
COPY --from=build /repo/packages/web/dist/ops.mjs ./
COPY --from=build /repo/packages/web/drizzle drizzle
# Last, so a new version number doesn't rebuild anything.
ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION
USER node
CMD ["node", "packages/web/server.js"]
