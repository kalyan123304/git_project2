# NEXUSDIST - Task Service Dockerfile
FROM node:18-alpine

WORKDIR /usr/src/app

COPY package*.json ./
COPY shared/ ./shared/
COPY database/ ./database/
COPY services/task-service/ ./services/task-service/

EXPOSE 3003

ENV NODE_ENV=production
ENV PORT=3003

CMD ["node", "services/task-service/server.js"]
