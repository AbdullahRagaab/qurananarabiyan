# syntax=docker/dockerfile:1
# Frontend: Vite builds static files, nginx serves them and proxies /api. The API URL is a build-time value
# because Vite inlines import.meta.env into the bundle.
FROM node:20-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci && npm cache clean --force

COPY . .
# Vite inlines this at build time. Empty is the right value for this image: nginx serves the
# app and forwards /api to the API container, so the browser only ever talks to one origin.
# Set it only when the API runs on another host.
ARG VITE_API_URL=
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

FROM nginx:1.27-alpine AS runtime

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ > /dev/null || exit 1

CMD ["nginx", "-g", "daemon off;"]
