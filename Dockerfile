FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=4000

COPY package*.json ./
RUN npm ci --only=production

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server/assets ./server/assets

# Create persistent storage directories
RUN mkdir -p data storage/templates storage/certificates storage/previews

EXPOSE 4000

CMD ["node", "dist/server/server/index.js"]
