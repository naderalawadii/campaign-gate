FROM node:24-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
RUN mkdir -p data && chown node:node /app data
USER node
ENV HOST=0.0.0.0
EXPOSE 3000
CMD ["node", "src/server.js"]
