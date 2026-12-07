"use server";

import { revalidatePath } from "next/cache";
import { mensagemDeErro, type ResultadoAcao } from "@/lib/acoes";
import { comUsuario, type Banco } from "@/lib/db";
import { exigirDona, lerPercentual, UUID } from "../_lib/acesso";

/**
 * Grava (ou remove, se bp = null) a regra única (clinica, membro, procedimento).
 * Faz select + update/insert para não depender de ON CONFLICT com NULLS NOT DISTINCT.
 */
async function definirRegra(
  db: Banco,
  clinicaId: string,
  membroId: string | null,
  procedimentoId: string | null,
  bp: number | null,
): Promise<void> {
  let consulta = db.selectFrom("comissoes").select("id").where("clinica_id", "=", clinicaId);
  consulta = membroId ? consulta.where("membro_id", "=", membroId) : consulta.where("membro_id", "is", null);
  consulta = procedimentoId
    ? consulta.where("procedimento_id", "=", procedimentoId)
    : consulta.where("procedimento_id", "is", null);
  const existente = await consulta.executeTakeFirst();

  if (bp === null) {
    if (!existente) return;
    await db.deleteFrom("comissoes").where("id", "=", existente.id).where("clinica_id", "=", clinicaId).execute();
    return;
  }
  if (existente) {
    await db
      .updateTable("comissoes")
      .set({ comissao_bp: bp })
      .where("id", "=", existente.id)
      .where("clinica_id", "=", clinicaId)
      .execute();
    return;
  }
  await db
    .insertInto("comissoes")
    .values({ clinica_id: clinicaId, membro_id: membroId, procedimento_id: procedimentoId, comissao_bp: bp })
    .execute();
}

/** Salva a comissão padrão de cada pessoa (campos "padrao_<membroId>"; vazio = sem comissão padrão). */
export async function salvarComissoesPadrao(formData: FormData): Promise<ResultadoAcao> {
  const { ctx, erro } = await exigirDona();
  if (erro) return erro;

  const campos: Record<string, string> = {};
  const regras: Array<{ membroId: string; bp: number | null }> = [];
  for (const [chave, valor] of formData.entries()) {
    if (!chave.startsWith("padrao_")) continue;
    const membroId = chave.slice("padrao_".length);
    if (!UUID.test(membroId)) continue;
    const bp = lerPercentual(valor);
    if (bp === "invalido") campos[chave] = "Use um número entre 0 e 100.";
    else regras.push({ membroId, bp });
  }
  if (Object.keys(campos).length > 0) return { ok: false, erro: "Confira os valores destacados.", campos };

  try {
    // todas as pessoas na mesma transação (tudo ou nada)
    await comUsuario(ctx.usuario.id, async (db) => {
      for (const r of regras) await definirRegra(db, ctx.clinica.id, r.membroId, null, r.bp);
    });
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }

  revalidatePath("/configuracoes/comissoes");
  revalidatePath("/configuracoes/equipe");
  return { ok: true, mensagem: "Comissões salvas. Valem para os próximos atendimentos realizados." };
}

/** Cria/atualiza uma exceção: pessoa + procedimento (ou "todas as pessoas" + procedimento). */
export async function salvarExcecao(formData: FormData): Promise<ResultadoAcao> {
  const { ctx, erro } = await exigirDona();
  if (erro) return erro;

  const campos: Record<string, string> = {};
  const membroTexto = String(formData.get("membro_id") ?? "");
  const membroId = membroTexto === "todas" ? null : membroTexto;
  if (membroId !== null && !UUID.test(membroId)) campos.membro_id = "Escolha a pessoa.";
  const procedimentoId = String(formData.get("procedimento_id") ?? "");
  if (!UUID.test(procedimentoId)) campos.procedimento_id = "Escolha o procedimento.";
  const bp = lerPercentual(formData.get("comissao"));
  if (bp === null) campos.comissao = "Informe a comissão.";
  else if (bp === "invalido") campos.comissao = "Use um número entre 0 e 100.";
  if (Object.keys(campos).length > 0 || typeof bp !== "number") {
    return { ok: false, erro: "Confira os campos destacados.", campos };
  }

  try {
    await comUsuario(ctx.usuario.id, (db) => definirRegra(db, ctx.clinica.id, membroId, procedimentoId, bp));
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }

  revalidatePath("/configuracoes/comissoes");
  return { ok: true, mensagem: "Exceção salva." };
}

export async function removerExcecao(id: string): Promise<ResultadoAcao> {
  const { ctx, erro } = await exigirDona();
  if (erro) return erro;
  if (!UUID.test(id)) return { ok: false, erro: "Regra inválida." };

  try {
    await comUsuario(ctx.usuario.id, (db) =>
      db
        .deleteFrom("comissoes")
        .where("clinica_id", "=", ctx.clinica.id)
        .where("id", "=", id)
        .where("procedimento_id", "is not", null)
        .execute(),
    );
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }

  revalidatePath("/configuracoes/comissoes");
  return { ok: true, mensagem: "Exceção removida." };
}
