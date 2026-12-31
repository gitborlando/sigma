FROM node:24-alpine AS base
WORKDIR /sigma
RUN corepack enable
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/server/package.json apps/server/
COPY packages/doc-core/package.json packages/doc-core/
COPY packages/y-plain/package.json packages/y-plain/

FROM base AS web
COPY tsconfig.base.json ./
COPY types types
COPY apps/web apps/web
COPY packages packages
RUN pnpm install --frozen-lockfile --ignore-scripts && pnpm build:web

FROM base AS dependencies
RUN pnpm --filter @sigma/server... install --prod --frozen-lockfile --ignore-scripts \
    && ln -s ../apps/server/node_modules/yjs node_modules/yjs

FROM node:24-alpine
WORKDIR /sigma
COPY --from=dependencies /sigma ./
COPY apps/server/src apps/server/src
COPY apps/server/drizzle apps/server/drizzle
COPY packages/doc-core/src packages/doc-core/src
COPY packages/y-plain/src packages/y-plain/src
COPY --from=web /sigma/apps/web/dist apps/web/dist
WORKDIR /sigma/apps/server
ENV NODE_ENV=production WEB_DIST_PATH=../web/dist
EXPOSE 3000
CMD ["sh", "-c", "node src/db/migrate.ts && exec node src/main.ts"]
