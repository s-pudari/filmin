FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8080 DB_FILE=/app/data/filmin.sqlite
RUN mkdir data && chown node:node data
COPY server.mjs database.mjs package.json ./
COPY public ./public
USER node
VOLUME /app/data
EXPOSE 8080
CMD ["node", "server.mjs"]
