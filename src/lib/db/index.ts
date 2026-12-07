import "server-only";

import { Kysely, PostgresDialect, sql, type Transaction } from "kysely";
import pg from "pg";
import type { DB } from "./tipos";

export type { DB };
/** Conexão recebida em `comUsuario` (transação como app_usuario). */
export type Banco = Transaction<DB>;

// Tipos devolvidos no mesmo formato que o JSON do Postgres (e que os módulos esperam):
//   bigint (centavos, count) -> number    | numeric (quantidade) -> number
//   date -> "AAAA-MM-DD" (nunca vira Date) | timestamptz -> ISO "2026-10-20T13:00:00+00:00"
// Valores em centavos ficam muito abaixo de 2^53, então number é seguro.
pg.types.setTypeParser(pg.types.builtins.INT8, (v) => Number(v));
pg.types.setTypeParser(pg.types.builtins.NUMERIC, (v) => Number(v));
pg.types.setTypeParser(pg.types.builtins.DATE, (v) => v);
pg.types.setTypeParser(pg.types.builtins.TIMESTAMPTZ, (v) => v.replace(" ", "T").replace(/([+-]\d\d)$/, "$1:00"));

// Um pool por processo (no `next dev` o módulo é recarregado: reaproveita o pool).
const global_ = globalThis as typeof globalThis & { __poolEstetica?: pg.Pool };

function pool(): pg.Pool {
  if (!global_.__poolEstetica) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("Defina DATABASE_URL (veja .env.example).");
    global_.__poolEstetica = new pg.Pool({
      connectionString: url,
      max: Number(process.env.DATABASE_POOL_MAX ?? 10),
      // Sessão em UTC: o fuso de exibição (America/Sao_Paulo) é aplicado explicitamente no app/SQL.
      options: "-c TimeZone=UTC",
    });
  }
  return global_.__poolEstetica;
}

/**
 * Conexão do DONO do banco: IGNORA a RLS. Só para o que acontece fora do contexto de uma
 * usuária — login, sessões, limite de tentativas, health check e rotinas do sistema.
 * Telas, server actions e rotas usam SEMPRE `comUsuario`.
 */
export const dbSistema = new Kysely<DB>({
  dialect: new PostgresDialect({ pool: async () => pool() }),
});

/**
 * Executa `fn` numa transação como a usuária logada: troca para o papel `app_usuario`
 * (sem BYPASSRLS) e grava `app.user_id` (lido por `app.uid()` nas policies, views e
 * travas). As duas configurações valem só até o fim da transação, então a conexão volta
 * limpa para o pool. Erro em `fn` desfaz tudo (rollback).
 *
 * Não chame `redirect()` dentro de `fn` (ele lança uma exceção e desfaz a transação).
 *
 *   const pacientes = await comUsuario(ctx.usuario.id, (db) =>
 *     db.selectFrom("pacientes").select(["id", "nome"]).where("clinica_id", "=", ctx.clinica.id).execute(),
 *   );
 */
export async function comUsuario<T>(usuarioId: string, fn: (db: Banco) => Promise<T>): Promise<T> {
  if (!usuarioId) throw new Error("comUsuario: usuária não informada.");
  return dbSistema.transaction().execute(async (trx) => {
    await sql`select set_config('role', 'app_usuario', true), set_config('app.user_id', ${usuarioId}, true)`.execute(
      trx,
    );
    return fn(trx);
  });
}
