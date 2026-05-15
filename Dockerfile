# Build a Docker image for the API service in the monorepo
FROM node:20-bullseye-slim AS base
WORKDIR /app

# Install dependencies first from package metadata to leverage caching
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/tsconfig.json ./apps/api/
COPY apps/web/package.json apps/web/tsconfig.json ./apps/web/
COPY packages/db/package.json packages/db/tsconfig.json ./packages/db/
COPY packages/analysis/package.json packages/analysis/tsconfig.json ./packages/analysis/

RUN npm install

# Copy the repo and keep workspace layout
COPY . .

# Build only if you want a compiled output (optional). The service runs via tsx.
# RUN npm run --workspaces build

EXPOSE 8787
ENV PORT=8787

CMD ["./node_modules/.bin/tsx", "apps/api/src/server.ts"]
