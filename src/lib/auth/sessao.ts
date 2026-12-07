import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { sql } from "kysely";
import { cookies } from "next/headers";
import { cache } from "react";
import { dbSistema } from "@/lib/db";
import { COOKIE_SESSAO, DURACAO_SESSAO_S, opcoesCookieSessao, tokenValido } from "./cookie";

export type UsuarioSessao = { id: string; email: string; nome: string | null };

/** Renova a validade no banco no máximo uma vez por hora (deslizante, sem gravar a cada clique). */
const RENOVAR_APOS_S = 60 * 60;

const validadeNova = () => sql<string>`now() + make_interval(secs => ${DURACAO_SESSAO_S})`;

function hashDoToken(token: string): Buffer {
  return createHash("sha256").update(token).digest();
}

/** Cria a sessão no banco e grava o cookie. Só em server actions / route handlers. */
export async function criarSessao(usuarioId: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  await dbSistema
    .insertInto("sessoes")
    .values({ token_hash: hashDoToken(token), usuario_id: usuarioId, expira_em: validadeNova() })
    .execute();
  // limpeza oportunista: sessões vencidas desta usuária
  await dbSistema
    .deleteFrom("sessoes")
    .where("usuario_id", "=", usuarioId)
    .where("expira_em", "<=", sql<string>`now()`)
    .execute();
  (await cookies()).set(COOKIE_SESSAO, token, opcoesCookieSessao());
}

/**
 * Usuária da sessão atual, validada no banco (token existente e não vencido), ou null.
 * Memoizado por requisição. A validade no banco volta a ser de 30 dias a cada uso; o
 * cookie é renovado pelo src/proxy.ts a cada navegação.
 */
export const getSessao = cache(async (): Promise<UsuarioSessao | null> => {
  const token = (await cookies()).get(COOKIE_SESSAO)?.value;
  if (!tokenValido(token)) return null;
  const hash = hashDoToken(token);

  const linha = await dbSistema
    .selectFrom("sessoes as s")
    .innerJoin("usuarios as u", "u.id", "s.usuario_id")
    .select([
      "u.id",
      "u.email",
      "u.nome",
      sql<boolean>`s.expira_em < now() + make_interval(secs => ${DURACAO_SESSAO_S - RENOVAR_APOS_S})`.as("renovar"),
    ])
    .where("s.token_hash", "=", hash)
    .where("s.expira_em", ">", sql<string>`now()`)
    .executeTakeFirst();
  if (!linha) return null;

  if (linha.renovar) {
    await dbSistema.updateTable("sessoes").set({ expira_em: validadeNova() }).where("token_hash", "=", hash).execute();
  }
  return { id: linha.id, email: linha.email, nome: linha.nome };
});

/** Encerra a sessão atual: apaga a linha no banco e o cookie. Só em server actions / route handlers. */
export async function encerrarSessao(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE_SESSAO)?.value;
  if (tokenValido(token)) {
    await dbSistema.deleteFrom("sessoes").where("token_hash", "=", hashDoToken(token)).execute();
  }
  jar.delete(COOKIE_SESSAO);
}
