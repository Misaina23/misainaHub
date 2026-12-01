FROM node:22-alpine AS builder
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY index.html vite.config.ts tsconfig.json ./
COPY frontend ./frontend

RUN npm run build

FROM nginx:1.27-alpine AS runtime
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY frontend/start.sh /app/start.sh
COPY --from=builder /app/dist /usr/share/nginx/html

RUN chmod +x /app/start.sh

EXPOSE 80

CMD ["/app/start.sh"]
