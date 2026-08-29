# NEXUSDIST - Monitoring Service Dockerfile
FROM node:18-alpine

WORKDIR /usr/src/app

COPY package*.json ./
COPY shared/ ./shared/
COPY database/ ./database/
COPY services/monitoring-service/ ./services/monitoring-service/

EXPOSE 3006

ENV NODE_ENV=production
ENV PORT=3006

CMD ["node", "services/monitoring-service/server.js"]
