FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --include=dev --no-audit --no-fund
COPY . .
ARG SITE_URL
RUN test -n "$SITE_URL" && npm run build && npm prune --omit=dev --no-audit --no-fund

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
RUN mkdir -p var /var/lib/hrmeet/data /var/lib/hrmeet/erasures && chown node:node var /var/lib/hrmeet/data /var/lib/hrmeet/erasures
COPY --from=build /app/dist ./dist
COPY --from=build /app/node_modules ./node_modules
COPY server ./server
COPY resumeCatalog.js workplace.js inn.js data.js fairness.js vacancyIdentity.js legal.mjs package.json ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD ["node","-e","fetch('http://127.0.0.1:3000/api/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "server/main.mjs"]
