# Postgres 17 para desenvolvimento e testes: imagem oficial + pgTAP (npm run test:db).
# Em produção basta a imagem oficial postgres:17 (pgTAP não é necessário).
FROM postgres:17
RUN apt-get update \
  && apt-get install -y --no-install-recommends postgresql-17-pgtap \
  && rm -rf /var/lib/apt/lists/*
