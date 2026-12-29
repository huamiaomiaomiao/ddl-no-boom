FROM node:24-alpine

WORKDIR /app
COPY package.json ./
COPY server.mjs ./
RUN mkdir -p /app/data && chown -R node:node /app

ENV NODE_ENV=production
ENV PORT=8787
ENV SERVE_STATIC=false
ENV COMMUNITY_DATA_FILE=/app/data/community.json
ENV COMMUNITY_TIME_ZONE=Asia/Shanghai

USER node
EXPOSE 8787

HEALTHCHECK --interval=30s --timeout=4s --start-period=8s \
  CMD wget -q -O /dev/null http://127.0.0.1:8787/api/community/health || exit 1

CMD ["node", "server.mjs"]
