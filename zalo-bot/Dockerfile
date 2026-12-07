FROM node:20-alpine

RUN addgroup -S bot && adduser -S bot -G bot \
  && mkdir -p /data/platform \
  && chown -R bot:bot /data

WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install --omit=dev && npm cache clean --force
COPY src ./src
RUN chown -R bot:bot /app

USER bot
ENV PORT=3010
EXPOSE 3010

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:3010/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "src/index.js"]
