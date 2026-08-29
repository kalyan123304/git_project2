# NEXUSDIST - Notification Service Dockerfile
FROM node:18-alpine

WORKDIR /usr/src/app

COPY package*.json ./
COPY shared/ ./shared/
COPY database/ ./database/
COPY services/notification-service/ ./services/notification-service/

EXPOSE 3004

ENV NODE_ENV=production
ENV PORT=3004

CMD ["node", "services/notification-service/server.js"]
