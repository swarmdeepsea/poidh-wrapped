FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY lib ./lib
COPY server ./server
COPY scripts ./scripts
COPY public ./public
COPY data ./data
RUN node scripts/prerender.mjs
ENV PORT=8080 DATA_DIR=/tmp/poidh-data
EXPOSE 8080
CMD ["node", "server/index.mjs"]
