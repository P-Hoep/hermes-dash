FROM node:22-bookworm-slim

# Install headless Chromium and fonts for show_webpage fallback snapshots & capture_display_screenshot
RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium \
    fonts-liberation \
    fonts-noto-color-emoji \
    fonts-dejavu-core \
    ca-certificates \
    curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY server/package.json ./package.json
RUN npm install --omit=dev

COPY server/src ./src
COPY server/public ./public
COPY server/seed-artifacts ./seed-artifacts

RUN mkdir -p /data/assets /data/artifacts && chown -R node:node /app /data

ENV NODE_ENV=production \
    PORT=8460 \
    DATA_DIR=/data \
    CHROMIUM_PATH=/usr/bin/chromium

USER node
EXPOSE 8460

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -fsS http://127.0.0.1:8460/health || exit 1

CMD ["node", "src/index.js"]
