FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --silent || npm install --silent
COPY . ./
EXPOSE 8080
CMD ["npm", "start"]
