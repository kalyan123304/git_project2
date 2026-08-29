# NEXUSDIST - Unified Cluster Image
FROM node:18-alpine

WORKDIR /usr/src/app

COPY package*.json ./
COPY shared/ ./shared/
COPY database/ ./database/
COPY frontend/ ./frontend/
COPY services/ ./services/
COPY scripts/ ./scripts/

EXPOSE 3000 3001 3002 3003 3004 3005 3006

ENV NODE_ENV=production

CMD ["node", "scripts/start-all.js"]
