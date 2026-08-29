# NEXUSDIST - User Service Dockerfile
FROM node:18-alpine

WORKDIR /usr/src/app

COPY package*.json ./
COPY shared/ ./shared/
COPY database/ ./database/
COPY services/user-service/ ./services/user-service/

EXPOSE 3002

ENV NODE_ENV=production
ENV PORT=3002

CMD ["node", "services/user-service/server.js"]
