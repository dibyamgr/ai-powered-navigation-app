# Build from the repository root: docker build -f apps/web/Dockerfile .
FROM node:24-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/contracts/package.json packages/contracts/
RUN npm ci --workspace @app/web --workspace @app/contracts
COPY tsconfig.base.json ./
COPY packages/contracts packages/contracts
COPY apps/web apps/web
# Public values only: everything passed here is readable in the browser bundle.
ARG VITE_GOOGLE_MAPS_BROWSER_KEY=""
ARG VITE_GOOGLE_MAP_ID=""
RUN VITE_GOOGLE_MAPS_BROWSER_KEY="$VITE_GOOGLE_MAPS_BROWSER_KEY" \
    VITE_GOOGLE_MAP_ID="$VITE_GOOGLE_MAP_ID" \
    npm run build --workspace @app/web

FROM nginx:alpine
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 80
