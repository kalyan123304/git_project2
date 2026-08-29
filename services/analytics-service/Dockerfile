# NEXUSDIST - Analytics Service Dockerfile
FROM node:18-alpine

WORKDIR /usr/src/app

COPY package*.json ./
COPY shared/ ./shared/
COPY database/ ./database/
COPY services/analytics-service/ ./services/analytics-service/

EXPOSE 3005

ENV NODE_ENV=production
ENV PORT=3005

CMD ["node", "services/analytics-service/server.js"]
