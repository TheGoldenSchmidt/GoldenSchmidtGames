# The slow part first: packs Unity and the models as small as possible. Docker keeps this stage until public/ changes.
FROM node:24-alpine AS packed
WORKDIR /app
COPY scripts/compress-static.mjs ./scripts/
COPY public ./public
RUN node scripts/compress-static.mjs public packed

FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm run build:server
COPY --from=packed /app/packed ./dist-server/static
RUN node scripts/compress-static.mjs dist dist-server/static

# What runs: the bundled server, the built app and the packages the server still loads (database access).
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV NODE_COMPILE_CACHE=/app/.compile-cache
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY --from=build /app/dist-server ./dist-server
# Loads the server once without starting it, so that its compiled code is part of the image.
RUN node -e "import('./dist-server/index.js')"
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O - http://127.0.0.1:3000/api/health || exit 1

CMD ["node", "dist-server/index.js"]
