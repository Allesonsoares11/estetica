# Imagem de produção: Next.js standalone (Node 22) + migrations na subida.
#   docker build -t estetica .
#   docker run -p 3000:3000 -e DATABASE_URL=postgres://... estetica
# Variáveis: DATABASE_URL (obrigatória), SEMEAR_DEMO=1 (opcional, dados de demonstração),
# COOKIE_SECURE=false (só se servir sem HTTPS), DATABASE_POOL_MAX (padrão 10). Ver README.

FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
# Servidor mínimo gerado pelo build (inclui só os node_modules usados, entre eles o pg)
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
# Migrations, seed e scripts de subida
COPY --from=build --chown=node:node /app/db/migrations ./db/migrations
COPY --from=build --chown=node:node /app/db/seed.sql ./db/seed.sql
COPY --from=build --chown=node:node /app/scripts/iniciar.mjs /app/scripts/migrar.mjs /app/scripts/semear.mjs ./scripts/
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "scripts/iniciar.mjs"]
