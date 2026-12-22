# Build from the repository root: docker build -f apps/api/Dockerfile .
FROM node:24-alpine AS manifests
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/contracts/package.json packages/contracts/

FROM manifests AS build
RUN npm ci --workspace @app/api --workspace @app/contracts
COPY packages/contracts packages/contracts
COPY apps/api apps/api
RUN npm run build --workspace @app/api

FROM manifests AS runtime
ENV NODE_ENV=production
RUN npm ci --omit=dev --workspace @app/api && npm cache clean --force
COPY --from=build /repo/apps/api/dist apps/api/dist
COPY apps/api/drizzle apps/api/drizzle
WORKDIR /repo/apps/api
USER node
EXPOSE 3000
CMD ["node", "dist/server.js"]
