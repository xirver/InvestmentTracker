FROM node:20-alpine

WORKDIR /app

# Installa dipendenze server
COPY package*.json ./
RUN npm install --omit=dev

# Installa dipendenze client e builda
COPY client/package*.json ./client/
RUN npm install --prefix client

COPY client/ ./client/
RUN npm run build --prefix client

# Copia il server
COPY server/ ./server/

# Cartella dati (sarà montata come volume)
RUN mkdir -p /app/data

ENV NODE_ENV=production
ENV PORT=3001

EXPOSE 3001

CMD ["node", "server/index.js"]
