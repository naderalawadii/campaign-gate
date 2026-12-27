# QR worker image. Build from the project root: docker build -f worker/Dockerfile .
FROM node:24-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends chromium chromium-sandbox ca-certificates tini \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY worker/package*.json worker/.npmrc ./worker/
RUN cd worker && npm ci --omit=optional --ignore-scripts
COPY src ./src
COPY worker/*.js ./worker/
RUN mkdir -p /sessions && chown node:node /sessions
USER node
ENV NODE_ENV=production TINI_SUBREAPER=1 CHROME_PATH=/usr/bin/chromium LINKED_DIR=/sessions SESSION_STORE=database LINKED_CAPACITY=2
ENTRYPOINT ["tini","--"]
CMD ["node","worker/index.js"]
