FROM node:22-alpine AS base
WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev && npm install -g tsx

COPY backend ./backend
COPY .env.example ./.env.example

RUN chmod +x /app/backend/start.sh

ENV NODE_ENV=production
ENV SERVICE_NAME=gateway
ENV PORT=3000

EXPOSE 3000 4001 4002 4003 4004 4005 4006 4007 4008

CMD ["/app/backend/start.sh"]
