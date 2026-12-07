<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Convenções do projeto

Antes de qualquer alteração, leia **docs/CONVENCOES.md** (estrutura de pastas por módulo, regras de
dinheiro em centavos / percentuais em basis points, datas no fuso America/Sao_Paulo, RLS e papéis,
migrations novas como `<timestamp>_<modulo>_<descricao>.sql`, nunca excluir atendimento, nunca sugerir preços).

Banco: PostgreSQL 17 puro (sem Supabase), Kysely + `pg`. Todo acesso de telas/actions/rotas passa por
`comUsuario(ctx.usuario.id, (db) => ...)` (`src/lib/db`), que roda como o papel `app_usuario` com a RLS
valendo; `dbSistema` (ignora a RLS) é só para login/sessões/rotinas do sistema. Migrations em
`db/migrations/`, testes pgTAP em `db/tests/` (`npm run test:db`), login próprio em `src/lib/auth/`.
