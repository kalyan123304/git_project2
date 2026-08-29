# NEXUSDIST - Auth Service Dockerfile
FROM node:18-alpine

WORKDIR /usr/src/app

COPY package*.json ./
COPY shared/ ./shared/
COPY database/ ./database/
COPY services/auth-service/ ./services/auth-service/

EXPOSE 3001

ENV NODE_ENV=production
ENV PORT=3001

CMD ["node", "services/auth-service/server.js"]
