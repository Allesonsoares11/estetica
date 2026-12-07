"use server";

import { sql } from "kysely";
import { revalidatePath } from "next/cache";
import { mensagemDeErro, type ResultadoAcao } from "@/lib/acoes";
import { exigirPapel, SemPermissaoError } from "@/lib/contexto";
import { hojeSP } from "@/lib/datas";
import { comUsuario } from "@/lib/db";
import { lerDespesa } from "@/lib/financeiro/despesas";
import { mesValido } from "@/lib/financeiro/meses";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function exigirDona() {
  try {
    return { ctx: await exigirPapel(["dona"]) };
  } catch (e) {
    if (e instanceof SemPermissaoError) return { erro: e.message };
    throw e;
  }
}

function revalidar() {
  revalidatePath("/financeiro", "layout");
  revalidatePath("/");
}

export async function salvarDespesa(_prev: ResultadoAcao | null, formData: FormData): Promise<ResultadoAcao> {
  const { ctx, erro } = await exigirDona();
  if (!ctx) return { ok: false, erro: erro! };

  const campos: Record<string, string> = {};
  formData.forEach((v, k) => {
    if (typeof v === "string") campos[k] = v;
  });
  const lido = lerDespesa(campos);
  if (!lido.ok) return lido;

  const id = campos.id?.trim();
  if (id && !UUID.test(id)) return { ok: false, erro: "Despesa não encontrada." };
  try {
    if (id) {
      const alteradas = await comUsuario(ctx.usuario.id, (db) =>
        db
          .updateTable("despesas")
          .set(lido.despesa)
          .where("id", "=", id)
          .where("clinica_id", "=", ctx.clinica.id)
          .returning("id")
          .execute(),
      );
      if (!alteradas.length) return { ok: false, erro: "Despesa não encontrada." };
    } else {
      await comUsuario(ctx.usuario.id, (db) =>
        db
          .insertInto("despesas")
          .values({ ...lido.despesa, clinica_id: ctx.clinica.id })
          .execute(),
      );
    }
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }
  revalidar();
  return { ok: true, mensagem: id ? "Despesa atualizada." : "Despesa lançada." };
}

export async function excluirDespesa(_prev: ResultadoAcao | null, formData: FormData): Promise<ResultadoAcao> {
  const { ctx, erro } = await exigirDona();
  if (!ctx) return { ok: false, erro: erro! };
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) return { ok: false, erro: "Despesa não encontrada." };
  try {
    await comUsuario(ctx.usuario.id, (db) =>
      db.deleteFrom("despesas").where("id", "=", id).where("clinica_id", "=", ctx.clinica.id).execute(),
    );
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }
  revalidar();
  return { ok: true, mensagem: "Despesa excluída." };
}

/** Marca como paga hoje (ou na data enviada) ou desfaz o pagamento (`pagar=nao`). */
export async function alternarPagamento(_prev: ResultadoAcao | null, formData: FormData): Promise<ResultadoAcao> {
  const { ctx, erro } = await exigirDona();
  if (!ctx) return { ok: false, erro: erro! };
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) return { ok: false, erro: "Despesa não encontrada." };
  const pagar = formData.get("pagar") !== "nao";
  const data = String(formData.get("pago_em") ?? "") || hojeSP();
  if (pagar && !/^\d{4}-\d{2}-\d{2}$/.test(data)) return { ok: false, erro: "Data inválida." };

  try {
    await comUsuario(ctx.usuario.id, (db) =>
      db
        .updateTable("despesas")
        .set({ pago_em: pagar ? data : null })
        .where("id", "=", id)
        .where("clinica_id", "=", ctx.clinica.id)
        .execute(),
    );
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }
  revalidar();
  return { ok: true, mensagem: pagar ? "Marcada como paga." : "Pagamento desfeito." };
}

/** Copia as despesas recorrentes do mês anterior para o mês informado, sem duplicar. */
export async function lancarRecorrentes(_prev: ResultadoAcao | null, formData: FormData): Promise<ResultadoAcao> {
  const { ctx, erro } = await exigirDona();
  if (!ctx) return { ok: false, erro: erro! };
  const mes = String(formData.get("mes") ?? "");
  if (!mesValido(mes)) return { ok: false, erro: "Mês inválido." };

  // RPC atômica: índice único (clinica, competência, origem) + ON CONFLICT DO NOTHING —
  // dois cliques ao mesmo tempo não duplicam nada.
  let n: number;
  try {
    const { rows } = await comUsuario(ctx.usuario.id, (db) =>
      sql<{
        n: number;
      }>`select public.lancar_despesas_recorrentes(${ctx.clinica.id}::uuid, ${`${mes}-01`}::date) as n`.execute(db),
    );
    n = Number(rows[0]?.n ?? 0);
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e) };
  }
  revalidar();
  if (n === 0) {
    return {
      ok: true,
      mensagem: "Nada novo para lançar: as recorrentes do mês anterior já estão neste mês (ou não há recorrentes).",
    };
  }
  return { ok: true, mensagem: `${n} ${n === 1 ? "despesa lançada" : "despesas lançadas"}.` };
}
