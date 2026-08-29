# NEXUSDIST - API Gateway & Static Frontend Dockerfile
FROM node:18-alpine

WORKDIR /usr/src/app

COPY package*.json ./
COPY shared/ ./shared/
COPY database/ ./database/
COPY frontend/ ./frontend/
COPY services/api-gateway/ ./services/api-gateway/

EXPOSE 3000

ENV NODE_ENV=production
ENV PORT=3000

CMD ["node", "services/api-gateway/server.js"]
